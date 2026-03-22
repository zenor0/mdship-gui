import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../Button';
import { useDialog } from '../DialogProvider';
import { Dialog, DialogContent } from '../ui/dialog';
import { ScrollArea } from '../ui/scroll-area';
import { Tabs } from '../ui/tabs';
import { DEFAULT_DESKTOP_SETTINGS } from '../../shared/constants';
import {
  createDesktopConfig,
  getManagedToolRuntimeConfig,
  normalizeDesktopSettings,
} from '../../shared/desktop-settings';
import { DesktopSettings, ManagedToolName } from '../../shared/types';
import {
  assertRuntimeCommandOk,
  clearResolvedBinaryCache,
  cleanupWorkspaceCache,
  RuntimeCheckDependency,
  RuntimeCheckReport,
  buildErrorAdvice,
  buildManagedToolInstallFailureMessage,
  getWorkspaceCacheSummary,
  getManagedTools,
  installManagedTool,
  getAppLogDir,
  isDesktopRuntime,
  listenManagedToolInstallProgress,
  ManagedToolInstallProgress,
  openMainDevtools,
  pickBibliographyFile,
  pickCliConfigFile,
  pickDirectory,
  pickFile,
  pickTemplateFile,
  revealAppLogDir,
  resolveBinaryPath,
  runCheck as runRuntimeCheck,
  ManagedRuntimeTool,
} from '../../infrastructure/runtime';
import { SettingsSidebar } from './SettingsSidebar';
import { SettingsAboutTab } from './tabs/SettingsAboutTab';
import { SettingsCliTab } from './tabs/SettingsCliTab';
import { SettingsGeneralTab } from './tabs/SettingsGeneralTab';
import { SettingsRuntimeTab } from './tabs/SettingsRuntimeTab';
import { SettingsStorageTab } from './tabs/SettingsStorageTab';
import { RuntimePathSettingKey, SettingsTab } from './types';
import { toManagedToolName } from './runtime-tools';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DesktopSettings;
  onSave: (s: DesktopSettings) => void;
  activeWorkspaceDir?: string | null;
}

const MANAGED_TOOL_PATH_KEYS: Record<ManagedToolName, keyof DesktopSettings> = {
  mdship: 'mdshipPath',
  pandoc: 'pandocPath',
  typst: 'typstPath',
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
  activeWorkspaceDir = null,
}) => {
  const { t } = useTranslation();
  const { showAlert, showConfirm } = useDialog();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [localSettings, setLocalSettings] = useState<DesktopSettings>(settings);
  const [isScanning, setIsScanning] = useState<string | null>(null);
  const [isScanningAll, setIsScanningAll] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [isOpeningDevtools, setIsOpeningDevtools] = useState(false);
  const [isOpeningLogDir, setIsOpeningLogDir] = useState(false);
  const [cacheSummary, setCacheSummary] = useState({
    workspaceCount: 0,
    totalBytes: 0,
  });
  const [managedTools, setManagedTools] = useState<ManagedRuntimeTool[]>([]);
  const [isRefreshingManagedTools, setIsRefreshingManagedTools] = useState(false);
  const [installingToolNames, setInstallingToolNames] = useState<string[]>([]);
  const [installProgressByTool, setInstallProgressByTool] = useState<
    Record<string, ManagedToolInstallProgress>
  >({});
  const installProgressRef = useRef<Record<string, ManagedToolInstallProgress>>({});
  const localConfig = useMemo(() => createDesktopConfig(localSettings), [localSettings]);

  useEffect(() => {
    if (!isOpen) return;
    setLocalSettings(settings);
    setActiveTab('general');
  }, [isOpen, settings]);

  useEffect(() => {
    if (!isOpen || !isDesktopRuntime()) {
      setCacheSummary({
        workspaceCount: 0,
        totalBytes: 0,
      });
      return;
    }

    let active = true;

    void getWorkspaceCacheSummary()
      .then((summary) => {
        if (!active) {
          return;
        }
        setCacheSummary(summary);
      })
      .catch(() => {
        if (!active) {
          return;
        }
        setCacheSummary({
          workspaceCount: 0,
          totalBytes: 0,
        });
      });

    return () => {
      active = false;
    };
  }, [activeTab, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    void refreshManagedTools(localConfig.settings);
  }, [isOpen, localConfig.runtime.toolInstallLocation, localConfig.runtime.toolInstallCustomRoot]);

  useEffect(() => {
    installProgressRef.current = installProgressByTool;
  }, [installProgressByTool]);

  useEffect(() => {
    if (!isOpen || !isDesktopRuntime()) {
      return;
    }

    let active = true;
    let unlisten: (() => void) | undefined;

    void listenManagedToolInstallProgress((progress) => {
      if (!active) {
        return;
      }
      setInstallProgressByTool((previous) => ({
        ...previous,
        [progress.name]: progress,
      }));
    }).then((dispose) => {
      unlisten = dispose;
    });

    return () => {
      active = false;
      if (unlisten) {
        unlisten();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const cacheUsedMB = Number((cacheSummary.totalBytes / 1024 / 1024).toFixed(1));
  const cacheLimitMB = localConfig.storage.storageLimitGB * 1024;
  const cachePercent = cacheLimitMB > 0 ? Math.min((cacheUsedMB / cacheLimitMB) * 100, 100) : 0;

  const handleChange = (key: keyof DesktopSettings, value: unknown) => {
    if (key === 'mdshipPath' || key === 'toolInstallLocation' || key === 'toolInstallCustomRoot') {
      clearResolvedBinaryCache();
    }
    setLocalSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (
      localConfig.runtime.toolInstallLocation === 'custom' &&
      !localConfig.runtime.toolInstallCustomRoot
    ) {
      await showAlert({
        title: t('settings.runtime.installRootPickFailedTitle'),
        message: t('settings.runtime.customInstallRootRequired'),
      });
      return;
    }

    onSave(normalizeDesktopSettings(localSettings));
    onClose();
  };

  const getManagedToolLabel = (name: ManagedToolName): string => {
    if (name === 'mdship') return t('settings.runtime.mdship');
    if (name === 'pandoc') return t('settings.runtime.pandoc');
    return t('settings.runtime.typst');
  };

  const refreshManagedTools = async (
    nextSettings: Pick<
      DesktopSettings,
      'toolInstallLocation' | 'toolInstallCustomRoot'
    > = localConfig.settings,
  ) => {
    const managedToolConfig = getManagedToolRuntimeConfig(nextSettings);

    if (!isDesktopRuntime()) {
      setManagedTools([]);
      return;
    }

    if (managedToolConfig.installLocation === 'custom' && !managedToolConfig.customRoot) {
      setManagedTools([]);
      return;
    }

    setIsRefreshingManagedTools(true);
    try {
      const items = await getManagedTools(nextSettings);
      setManagedTools(items);
    } finally {
      setIsRefreshingManagedTools(false);
    }
  };

  const applyManagedToolPath = (tool: ManagedRuntimeTool) => {
    const toolName = toManagedToolName(tool.name);
    if (!toolName || !tool.binaryPath) {
      return;
    }
    const valueKey = MANAGED_TOOL_PATH_KEYS[toolName];
    setLocalSettings((previous) => ({
      ...previous,
      [valueKey]: tool.binaryPath || previous[valueKey],
    }));
  };

  const installManagedToolsFlow = async (toolNames: ManagedToolName[]): Promise<boolean> => {
    const uniqueNames = Array.from(new Set(toolNames));
    if (uniqueNames.length === 0) {
      return false;
    }

    setInstallProgressByTool((previous) => {
      const next = { ...previous };
      for (const name of uniqueNames) {
        delete next[name];
      }
      return next;
    });
    setInstallingToolNames((previous) => Array.from(new Set([...previous, ...uniqueNames])));
    try {
      for (const name of uniqueNames) {
        const installedTool = await installManagedTool({
          settings: localConfig.settings,
          name,
        });
        applyManagedToolPath(installedTool);
      }
      clearResolvedBinaryCache();
      await refreshManagedTools();
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const matchingProgress = uniqueNames
        .map((name) => installProgressRef.current[name])
        .find((item) => item?.status === 'failed');
      await showAlert({
        title: t('settings.runtime.installFailedTitle'),
        message: buildManagedToolInstallFailureMessage({
          t,
          progress: matchingProgress,
          fallbackMessage: message || t('settings.runtime.installFailedMessage'),
        }),
      });
      return false;
    } finally {
      setInstallingToolNames((previous) =>
        previous.filter((item) => !uniqueNames.includes(item as ManagedToolName)),
      );
    }
  };

  const maybeInstallManagedTools = async (
    toolNames: ManagedToolName[],
    message: string,
  ): Promise<boolean> => {
    const uniqueNames = Array.from(new Set(toolNames));
    if (uniqueNames.length === 0) {
      return false;
    }

    const confirmed = await showConfirm({
      title: t('settings.runtime.installPromptTitle'),
      message,
      confirmText: t('settings.runtime.installPromptConfirm'),
      cancelText: t('common.cancel'),
    });

    if (!confirmed) {
      return false;
    }

    return installManagedToolsFlow(uniqueNames);
  };

  const handleRestoreDefaults = async () => {
    const confirmed = await showConfirm({
      title: t('settings.general.restoreTitle'),
      message: t('settings.general.restoreMessage'),
      confirmText: t('settings.general.restoreConfirm'),
      cancelText: t('settings.general.restoreCancel'),
    });
    if (confirmed) {
      setLocalSettings(DEFAULT_DESKTOP_SETTINGS);
    }
  };

  const applyDependencyPaths = (dependencies: RuntimeCheckDependency[]) => {
    setLocalSettings((previous) => {
      const next = { ...previous };
      for (const dependency of dependencies) {
        if (dependency.status !== 'ok' || !dependency.foundPath) continue;
        switch (dependency.name) {
          case 'pandoc':
            next.pandocPath = dependency.foundPath;
            break;
          case 'mmdc':
            next.mermaidPath = dependency.foundPath;
            break;
          case 'typst':
            next.typstPath = dependency.foundPath;
            break;
          default:
            break;
        }
      }
      return next;
    });
  };

  const executeCheck = async (options?: {
    mdshipPath?: string;
    autoResolveBinary?: boolean;
    includeGlobalArgs?: boolean;
  }): Promise<{ report: RuntimeCheckReport | null; resolvedMdshipPath: string }> => {
    if (!isDesktopRuntime()) {
      await showAlert({
        title: t('settings.runtime.runtimeUnavailableTitle'),
        message: t('settings.runtime.runtimeUnavailableMessage'),
      });
      return { report: null, resolvedMdshipPath: '' };
    }

    const { output, data, resolvedMdshipPath } = await runRuntimeCheck({
      settings: localConfig.settings,
      mdshipPath: options?.mdshipPath,
      autoResolveBinary: options?.autoResolveBinary,
      includeGlobalArgs: options?.includeGlobalArgs,
    });

    if (resolvedMdshipPath) {
      setLocalSettings((previous) => ({ ...previous, mdshipPath: resolvedMdshipPath }));
    }

    assertRuntimeCommandOk({
      context: 'check',
      output,
      binaryPath: output.binaryPath || resolvedMdshipPath,
      args: output.args,
      fallbackMessage: 'mdship check failed',
    });

    return { report: data, resolvedMdshipPath };
  };

  const handleScanPath = async (key: keyof DesktopSettings) => {
    setIsScanning(key as string);
    try {
      if (key === 'mdshipPath') {
        const configuredPath = localConfig.runtime.mdshipPath;

        if (configuredPath) {
          try {
            await executeCheck({
              mdshipPath: configuredPath,
              autoResolveBinary: false,
              includeGlobalArgs: false,
            });
            return;
          } catch {
            // fallback to discovery flow below
          }
        }

        const resolvedPath = await resolveBinaryPath(
          configuredPath || undefined,
          localConfig.runtime.enableRuntimeCommandLogs,
          localConfig.runtime.managedToolConfig,
        );
        await executeCheck({
          mdshipPath: resolvedPath,
          autoResolveBinary: false,
          includeGlobalArgs: false,
        });
        setLocalSettings((previous) => ({ ...previous, mdshipPath: resolvedPath }));
        return;
      }

      const { report } = await executeCheck();
      if (!report?.dependencies) return;

      const dependencyMap = new Map(report.dependencies.map((item) => [item.name, item]));
      const dependencyName =
        key === 'pandocPath'
          ? 'pandoc'
          : key === 'mermaidPath'
            ? 'mmdc'
            : key === 'typstPath'
              ? 'typst'
              : null;
      if (!dependencyName) return;

      const dependency = dependencyMap.get(dependencyName);
      if (dependency?.status === 'ok' && dependency.foundPath) {
        setLocalSettings((previous) => ({ ...previous, [key]: dependency.foundPath }));
      } else {
        const managedToolName = toManagedToolName(dependencyName);
        if (managedToolName) {
          const installed = await maybeInstallManagedTools(
            [managedToolName],
            t('settings.runtime.installPromptMessage', {
              names: getManagedToolLabel(managedToolName),
            }),
          );
          if (installed) {
            await executeCheck();
            await refreshManagedTools();
            return;
          }
        }

        const advice = buildErrorAdvice({
          t,
          context: 'scan',
          error: `${dependencyName} not found`,
          mdshipPath: localConfig.runtime.mdshipPath,
        });
        const lines = [
          advice.message,
          '',
          t('settings.runtime.missingListTitle'),
          `${t('settings.runtime.configuredPathLabel')}: ${dependency?.configuredPath || '-'}`,
          `${t('settings.runtime.requiredByLabel')}: ${dependency?.reasons?.join(', ') || '-'}`,
        ];
        await showAlert({
          title: advice.title,
          message: lines.join('\n'),
        });
      }
    } catch (error) {
      const shouldOfferMdshipInstall =
        key === 'mdshipPath' &&
        ((error instanceof Error && /mdship|binary candidate/i.test(error.message)) ||
          (typeof error === 'object' &&
            error !== null &&
            (('runtimeKind' in error &&
              (error as { runtimeKind?: unknown }).runtimeKind === 'binaryMissing') ||
              ('runtimeCode' in error &&
                (error as { runtimeCode?: unknown }).runtimeCode === 'BRIDGE_BINARY_NOT_FOUND'))));

      if (shouldOfferMdshipInstall) {
        const installed = await maybeInstallManagedTools(
          ['mdship'],
          t('settings.runtime.installPromptMessage', {
            names: getManagedToolLabel('mdship'),
          }),
        );
        if (installed) {
          try {
            const resolvedPath = await resolveBinaryPath(
              undefined,
              localConfig.runtime.enableRuntimeCommandLogs,
              localConfig.runtime.managedToolConfig,
            );
            await executeCheck({
              mdshipPath: resolvedPath,
              autoResolveBinary: false,
              includeGlobalArgs: false,
            });
            setLocalSettings((previous) => ({ ...previous, mdshipPath: resolvedPath }));
            await refreshManagedTools();
            return;
          } catch {
            // fall through to standard error advice
          }
        }
      }

      const advice = buildErrorAdvice({
        t,
        context: 'scan',
        error,
        mdshipPath: localConfig.runtime.mdshipPath,
      });
      await showAlert({
        title: advice.title,
        message: advice.message,
      });
    } finally {
      setIsScanning(null);
    }
  };

  const handleScanAll = async () => {
    setIsScanningAll(true);
    try {
      let { report } = await executeCheck();
      if (!report?.dependencies) return;
      applyDependencyPaths(report.dependencies);

      let missing = report.dependencies.filter((item) => item.status !== 'ok');

      const installableMissing = Array.from(
        new Set(
          missing
            .map((item) => toManagedToolName(item.name))
            .filter((item): item is ManagedToolName => Boolean(item)),
        ),
      );

      if (installableMissing.length > 0) {
        const installed = await maybeInstallManagedTools(
          installableMissing,
          t('settings.runtime.installPromptMessage', {
            names: installableMissing.map((item) => getManagedToolLabel(item)).join(', '),
          }),
        );
        if (installed) {
          const rerun = await executeCheck();
          if (rerun.report?.dependencies) {
            report = rerun.report;
            applyDependencyPaths(report.dependencies);
            missing = report.dependencies.filter((item) => item.status !== 'ok');
          }
          await refreshManagedTools();
        }
      }

      if (missing.length === 0) {
        await showAlert({
          title: t('settings.runtime.scanDoneTitle'),
          message: t('settings.runtime.runtimeVerified'),
        });
        return;
      }

      const advice = buildErrorAdvice({
        t,
        context: 'scan',
        error: missing.map((item) => `${item.name} not found`).join('; '),
        mdshipPath: localConfig.runtime.mdshipPath,
      });
      const dependencyLines = missing.map((item) => {
        const reasonText = item.reasons?.join(', ') || '-';
        return `- ${item.name}\n  ${t('settings.runtime.configuredPathLabel')}: ${item.configuredPath || '-'}\n  ${t('settings.runtime.requiredByLabel')}: ${reasonText}`;
      });
      await showAlert({
        title: t('settings.runtime.scanDoneIssuesTitle'),
        message: [
          t('settings.runtime.runtimeMissing'),
          '',
          t('settings.runtime.missingListTitle'),
          dependencyLines.join('\n'),
          '',
          advice.message,
        ].join('\n'),
      });
    } catch (error) {
      const shouldOfferMdshipInstall =
        (error instanceof Error && /mdship|binary candidate/i.test(error.message)) ||
        (typeof error === 'object' &&
          error !== null &&
          (('runtimeKind' in error &&
            (error as { runtimeKind?: unknown }).runtimeKind === 'binaryMissing') ||
            ('runtimeCode' in error &&
              (error as { runtimeCode?: unknown }).runtimeCode === 'BRIDGE_BINARY_NOT_FOUND')));

      const installed = shouldOfferMdshipInstall
        ? await maybeInstallManagedTools(
            ['mdship'],
            t('settings.runtime.installPromptMessage', {
              names: getManagedToolLabel('mdship'),
            }),
          )
        : false;
      if (installed) {
        try {
          const rerun = await executeCheck();
          if (rerun.report?.dependencies) {
            applyDependencyPaths(rerun.report.dependencies);
          }
          await refreshManagedTools();
          return;
        } catch {
          // fall through to standard error advice
        }
      }

      const advice = buildErrorAdvice({
        t,
        context: 'scan',
        error,
        mdshipPath: localConfig.runtime.mdshipPath,
      });
      await showAlert({
        title: advice.title,
        message: advice.message,
      });
    } finally {
      setIsScanningAll(false);
    }
  };

  const handleClearCache = async () => {
    if (!isDesktopRuntime()) {
      setCacheSummary({
        workspaceCount: 0,
        totalBytes: 0,
      });
      return;
    }

    setIsClearingCache(true);
    try {
      const result = await cleanupWorkspaceCache({
        keepHistory: false,
        preservePaths: activeWorkspaceDir ? [activeWorkspaceDir] : [],
      });
      setCacheSummary({
        workspaceCount: result.workspaceCount,
        totalBytes: result.totalBytes,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showAlert({
        title: t('dialog.warning'),
        message: message || t('settings.storage.clearCache'),
      });
    } finally {
      setIsClearingCache(false);
    }
  };

  const handleOpenDevtools = async () => {
    if (!isDesktopRuntime()) {
      await showAlert({
        title: t('settings.general.devtoolsUnavailableTitle'),
        message: t('settings.general.devtoolsUnavailableMessage'),
      });
      return;
    }

    setIsOpeningDevtools(true);
    try {
      await openMainDevtools();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showAlert({
        title: t('settings.general.devtoolsUnavailableTitle'),
        message: message || t('settings.general.devtoolsUnavailableMessage'),
      });
    } finally {
      setIsOpeningDevtools(false);
    }
  };

  const handleOpenLogDir = async () => {
    if (!isDesktopRuntime()) {
      await showAlert({
        title: t('settings.general.logFolderUnavailableTitle'),
        message: t('settings.general.logFolderUnavailableMessage'),
      });
      return;
    }

    setIsOpeningLogDir(true);
    try {
      const logDir = await revealAppLogDir();
      await showAlert({
        title: t('settings.general.logFolderReadyTitle'),
        message: t('settings.general.logFolderReadyMessage', { path: logDir }),
      });
    } catch (error) {
      try {
        const logDir = await getAppLogDir();
        await showAlert({
          title: t('settings.general.logFolderReadyTitle'),
          message: t('settings.general.logFolderReadyMessage', { path: logDir }),
        });
      } catch {
        const message = error instanceof Error ? error.message : String(error);
        await showAlert({
          title: t('settings.general.logFolderUnavailableTitle'),
          message: message || t('settings.general.logFolderUnavailableMessage'),
        });
      }
    } finally {
      setIsOpeningLogDir(false);
    }
  };

  const handlePickToolInstallRoot = async () => {
    try {
      const path = await pickDirectory();
      if (!path) return;
      setLocalSettings((previous) => ({
        ...previous,
        toolInstallLocation: 'custom',
        toolInstallCustomRoot: path,
      }));
      await refreshManagedTools({
        toolInstallLocation: 'custom',
        toolInstallCustomRoot: path,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showAlert({
        title: t('settings.runtime.installRootPickFailedTitle'),
        message: message || t('settings.runtime.installRootPickFailedMessage'),
      });
    }
  };

  const handlePickWorkspaceRoot = async () => {
    if (!isDesktopRuntime()) {
      return;
    }

    try {
      const path = await pickDirectory();
      if (!path) {
        return;
      }
      handleChange('workspacePath', path);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showAlert({
        title: t('settings.runtime.installRootPickFailedTitle'),
        message: message || t('settings.runtime.installRootPickFailedMessage'),
      });
    }
  };

  const handlePickDefaultBibliography = async () => {
    if (!isDesktopRuntime()) {
      return;
    }

    try {
      const path = await pickBibliographyFile();
      if (!path) {
        return;
      }
      handleChange('defaultBibliographyPath', path);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showAlert({
        title: t('dialog.warning'),
        message: message || t('settings.cli.defaultBibliography'),
      });
    }
  };

  const handlePickDefaultTemplate = async () => {
    if (!isDesktopRuntime()) {
      return;
    }

    try {
      const path = await pickTemplateFile();
      if (!path) {
        return;
      }
      handleChange('defaultTemplatePath', path);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showAlert({
        title: t('dialog.warning'),
        message: message || t('settings.cli.defaultTemplate'),
      });
    }
  };

  const handlePickRuntimePath = async (key: RuntimePathSettingKey) => {
    if (!isDesktopRuntime()) {
      return;
    }

    try {
      const path = await pickFile();
      if (!path) {
        return;
      }
      handleChange(key, path);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showAlert({
        title: t('dialog.warning'),
        message: message || String(key),
      });
    }
  };

  const handlePickCliConfigPath = async () => {
    if (!isDesktopRuntime()) {
      return;
    }

    try {
      const path = await pickCliConfigFile();
      if (!path) {
        return;
      }
      handleChange('cliConfigPath', path);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await showAlert({
        title: t('dialog.warning'),
        message: message || t('settings.cli.configPath'),
      });
    }
  };

  const tabLabelMap: Record<SettingsTab, string> = {
    general: t('settings.tabs.general'),
    storage: t('settings.tabs.storage'),
    runtime: t('settings.tabs.runtime'),
    cli: t('settings.tabs.cli'),
    about: t('settings.tabs.about'),
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'general':
        return (
          <SettingsGeneralTab
            settings={localSettings}
            onChange={handleChange}
            isOpeningDevtools={isOpeningDevtools}
            isOpeningLogDir={isOpeningLogDir}
            onOpenDevtools={handleOpenDevtools}
            onOpenLogDir={handleOpenLogDir}
            onRestoreDefaults={handleRestoreDefaults}
          />
        );

      case 'storage':
        return (
          <SettingsStorageTab
            settings={localSettings}
            cacheUsedMB={cacheUsedMB}
            cacheLimitMB={cacheLimitMB}
            cachePercent={cachePercent}
            cacheWorkspaceCount={cacheSummary.workspaceCount}
            isClearingCache={isClearingCache}
            onChange={handleChange}
            onPickWorkspaceRoot={handlePickWorkspaceRoot}
            onClearCache={handleClearCache}
          />
        );

      case 'runtime':
        return (
          <SettingsRuntimeTab
            settings={localSettings}
            managedTools={managedTools}
            isScanning={isScanning}
            isScanningAll={isScanningAll}
            isRefreshingManagedTools={isRefreshingManagedTools}
            installingToolNames={installingToolNames}
            installProgressByTool={installProgressByTool}
            onChange={handleChange}
            onScanAll={handleScanAll}
            onRefreshManagedTools={refreshManagedTools}
            onPickRuntimePath={handlePickRuntimePath}
            onScanPath={handleScanPath}
            onPickToolInstallRoot={handlePickToolInstallRoot}
          />
        );

      case 'cli':
        return (
          <SettingsCliTab
            settings={localSettings}
            onChange={handleChange}
            onPickCliConfigPath={handlePickCliConfigPath}
            onPickDefaultBibliography={handlePickDefaultBibliography}
            onPickDefaultTemplate={handlePickDefaultTemplate}
          />
        );

      case 'about':
        return <SettingsAboutTab />;
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideClose
        className="w-full max-w-4xl h-[650px] p-0 overflow-hidden border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
      >
        <Tabs
          value={activeTab}
          onValueChange={(value) => setActiveTab(value as SettingsTab)}
          className="w-full h-full flex"
        >
          <SettingsSidebar />

          <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-zinc-900">
            <div className="flex items-center justify-between p-6 border-b border-zinc-100 dark:border-zinc-800">
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
                {tabLabelMap[activeTab]}
              </h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            <ScrollArea className="flex-1">
              <div className="p-8">{renderTabContent()}</div>
            </ScrollArea>

            <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border-t border-zinc-100 dark:border-zinc-800 flex justify-end gap-3">
              <Button
                variant="ghost"
                onClick={onClose}
                className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200"
              >
                {t('settings.footer.discard')}
              </Button>
              <Button onClick={handleSave}>{t('settings.footer.applySave')}</Button>
            </div>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
