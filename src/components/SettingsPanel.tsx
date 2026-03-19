import React, { useEffect, useRef, useState } from 'react';
import { DesktopSettings, ManagedToolInstallLocation, ManagedToolName } from '../shared/types';
import { Button } from './Button';
import {
  X,
  Monitor,
  HardDrive,
  Cpu,
  Palette,
  Globe,
  FolderOpen,
  RefreshCcw,
  Info,
  Github,
  ExternalLink,
  Trash2,
  RotateCcw,
  Sun,
  Moon,
  Laptop,
  Terminal,
} from 'lucide-react';
import { DEFAULT_DESKTOP_SETTINGS } from '../shared/constants';
import { useDialog } from './DialogProvider';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent } from './ui/dialog';
import { Tabs, TabsList, TabsTrigger } from './ui/tabs';
import { Switch } from './ui/switch';
import { Input } from './ui/input';
import { Slider } from './ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';
import {
  assertRuntimeCommandOk,
  clearResolvedBinaryCache,
  cleanupWorkspaceCache,
  RuntimeCheckDependency,
  RuntimeCheckReport,
  buildErrorAdvice,
  buildManagedToolInstallFailureMessage,
  formatManagedToolInstallProgressLine,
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
} from '../infrastructure/runtime';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DesktopSettings;
  onSave: (s: DesktopSettings) => void;
  activeWorkspaceDir?: string | null;
}

type SettingsTab = 'general' | 'storage' | 'runtime' | 'cli' | 'about';

const MANAGED_TOOL_PATH_KEYS: Record<ManagedToolName, keyof DesktopSettings> = {
  mdship: 'mdshipPath',
  pandoc: 'pandocPath',
  typst: 'typstPath',
};

type RuntimePathSettingKey =
  | 'mdshipPath'
  | 'latexPath'
  | 'typstPath'
  | 'pandocPath'
  | 'mermaidPath';

const toManagedToolName = (value: string): ManagedToolName | null => {
  const normalized = value.trim().toLowerCase();
  if (normalized === 'mdship') return 'mdship';
  if (normalized === 'pandoc') return 'pandoc';
  if (normalized === 'typst') return 'typst';
  return null;
};

const getProgressPercent = (progress?: ManagedToolInstallProgress | null): number | null => {
  if (
    !progress ||
    progress.phase !== 'downloading' ||
    typeof progress.downloadedBytes !== 'number' ||
    typeof progress.totalBytes !== 'number' ||
    progress.totalBytes <= 0
  ) {
    return null;
  }

  return Math.max(0, Math.min(100, (progress.downloadedBytes / progress.totalBytes) * 100));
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
    void refreshManagedTools(settings);
  }, [isOpen, settings.toolInstallLocation, settings.toolInstallCustomRoot]);

  useEffect(() => {
    if (!isOpen) return;
    void refreshManagedTools(localSettings);
  }, [isOpen, localSettings.toolInstallLocation, localSettings.toolInstallCustomRoot]);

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
  const cacheLimitMB = localSettings.storageLimitGB * 1024;
  const cachePercent = cacheLimitMB > 0 ? Math.min((cacheUsedMB / cacheLimitMB) * 100, 100) : 0;

  const handleChange = (key: keyof DesktopSettings, value: any) => {
    if (key === 'mdshipPath' || key === 'toolInstallLocation' || key === 'toolInstallCustomRoot') {
      clearResolvedBinaryCache();
    }
    setLocalSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSave = async () => {
    if (
      localSettings.toolInstallLocation === 'custom' &&
      !localSettings.toolInstallCustomRoot.trim()
    ) {
      await showAlert({
        title: t('settings.runtime.installRootPickFailedTitle'),
        message: t('settings.runtime.customInstallRootRequired'),
      });
      return;
    }

    onSave(localSettings);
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
    > = localSettings,
  ) => {
    if (!isDesktopRuntime()) {
      setManagedTools([]);
      return;
    }

    if (
      nextSettings.toolInstallLocation === 'custom' &&
      !nextSettings.toolInstallCustomRoot.trim()
    ) {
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
          settings: localSettings,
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
      settings: localSettings,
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
        const configuredPath = localSettings.mdshipPath.trim();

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
          localSettings.enableRuntimeCommandLogs,
          {
            installLocation: localSettings.toolInstallLocation,
            customRoot: localSettings.toolInstallCustomRoot.trim() || undefined,
          },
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
          mdshipPath: localSettings.mdshipPath,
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
              localSettings.enableRuntimeCommandLogs,
              {
                installLocation: localSettings.toolInstallLocation,
                customRoot: localSettings.toolInstallCustomRoot.trim() || undefined,
              },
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
        mdshipPath: localSettings.mdshipPath,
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
        mdshipPath: localSettings.mdshipPath,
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
        mdshipPath: localSettings.mdshipPath,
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
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div>
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-4 flex items-center gap-2">
                <Palette className="w-5 h-5" /> {t('settings.general.appearance')}
              </h3>
              <div className="grid grid-cols-3 gap-4">
                {[
                  { id: 'light', label: t('settings.general.themes.light'), icon: Sun },
                  { id: 'dark', label: t('settings.general.themes.dark'), icon: Moon },
                  { id: 'system', label: t('settings.general.themes.system'), icon: Laptop },
                ].map((item) => {
                  const isSelected = localSettings.theme === item.id;
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => handleChange('theme', item.id)}
                      className={`
                            flex flex-col items-center justify-center gap-3 py-4 rounded-xl border-2 transition-all
                            ${
                              isSelected
                                ? 'border-zinc-900 bg-zinc-50 dark:border-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                            }
                            `}
                    >
                      <Icon className={`w-6 h-6 ${isSelected ? 'fill-current' : ''}`} />
                      <span className="text-sm font-medium">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800">
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-4 flex items-center gap-2">
                <Globe className="w-5 h-5" /> {t('settings.general.language')}
              </h3>
              <Select
                value={localSettings.language}
                onValueChange={(value) => handleChange('language', value)}
              >
                <SelectTrigger className="w-full h-10">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="system">
                    {t('settings.general.languageOptions.system')}
                  </SelectItem>
                  <SelectItem value="en">{t('settings.general.languageOptions.en')}</SelectItem>
                  <SelectItem value="zh">{t('settings.general.languageOptions.zh')}</SelectItem>
                  <SelectItem value="ja">{t('settings.general.languageOptions.ja')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800">
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-2">
                {t('settings.general.developerOptions')}
              </h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
                {t('settings.general.developerDescription')}
              </p>
              <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {t('settings.general.debugPanel')}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t('settings.general.debugPanelDescription')}
                  </p>
                </div>
                <Switch
                  checked={localSettings.enableDebugPanel}
                  onCheckedChange={(checked) => handleChange('enableDebugPanel', checked)}
                />
              </div>
              <div className="mt-3 flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {t('settings.general.runtimeCommandLogs')}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t('settings.general.runtimeCommandLogsDescription')}
                  </p>
                </div>
                <Switch
                  checked={localSettings.enableRuntimeCommandLogs}
                  onCheckedChange={(checked) => handleChange('enableRuntimeCommandLogs', checked)}
                />
              </div>
              <div className="mt-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-4">
                <div className="mb-4">
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {t('settings.general.debugTools')}
                  </p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t('settings.general.debugToolsDescription')}
                  </p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleOpenDevtools()}
                    disabled={isOpeningDevtools}
                    className="min-w-[12rem] justify-center"
                  >
                    <Terminal className="w-4 h-4 mr-2" />
                    {isOpeningDevtools
                      ? t('settings.general.openingDevtools')
                      : t('settings.general.openDevtools')}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleOpenLogDir()}
                    disabled={isOpeningLogDir}
                    className="min-w-[12rem] justify-center"
                  >
                    <FolderOpen className="w-4 h-4 mr-2" />
                    {isOpeningLogDir
                      ? t('settings.general.openingLogFolder')
                      : t('settings.general.openLogFolder')}
                  </Button>
                </div>
              </div>
            </div>

            <div className="pt-8 border-t border-zinc-100 dark:border-zinc-800">
              <div className="bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 rounded-xl p-6">
                <h4 className="text-sm font-semibold text-red-700 dark:text-red-400 mb-1">
                  {t('settings.general.dangerZone')}
                </h4>
                <p className="text-xs text-red-600/70 dark:text-red-400/70 mb-4">
                  {t('settings.general.dangerZoneDescription')}
                </p>
                <Button
                  variant="destructive"
                  onClick={handleRestoreDefaults}
                  className="w-full justify-center"
                >
                  <RotateCcw className="w-4 h-4 mr-2" /> {t('settings.general.restoreDefaults')}
                </Button>
              </div>
            </div>
          </div>
        );

      case 'storage':
        return (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div>
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-1">
                {t('settings.storage.workspaceTitle')}
              </h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
                {t('settings.storage.workspaceDescription')}
              </p>

              <div className="flex gap-2">
                <Input
                  type="text"
                  value={localSettings.workspacePath}
                  onChange={(e) => handleChange('workspacePath', e.target.value)}
                  className="flex-1 font-mono text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-zinc-800"
                />
                <Button
                  variant="secondary"
                  size="sm"
                  className="shrink-0"
                  onClick={() => void handlePickWorkspaceRoot()}
                >
                  <FolderOpen className="w-4 h-4 mr-2" /> {t('settings.actions.browse')}
                </Button>
              </div>
            </div>

            <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800 space-y-6">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                    {t('settings.storage.historyRetention')}
                  </h4>
                  <Switch
                    checked={localSettings.keepHistory}
                    onCheckedChange={(checked) => handleChange('keepHistory', checked)}
                  />
                </div>
                <Select
                  disabled={!localSettings.keepHistory}
                  value={String(localSettings.historyRetentionCount)}
                  onValueChange={(value) =>
                    handleChange('historyRetentionCount', parseInt(value, 10))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="5">{t('settings.storage.historyOptions.last5')}</SelectItem>
                    <SelectItem value="10">
                      {t('settings.storage.historyOptions.last10')}
                    </SelectItem>
                    <SelectItem value="20">
                      {t('settings.storage.historyOptions.last20')}
                    </SelectItem>
                    <SelectItem value="50">
                      {t('settings.storage.historyOptions.last50')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-4">
                <div className="flex justify-between items-end">
                  <div>
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {t('settings.storage.storageLimit')}
                    </span>
                    <p className="text-xs text-zinc-500">
                      {t('settings.storage.storageLimitDescription')}
                    </p>
                  </div>
                  <span className="text-sm font-mono font-bold text-zinc-900 dark:text-zinc-100">
                    {localSettings.storageLimitGB} GB
                  </span>
                </div>
                <Slider
                  min={1}
                  max={20}
                  step={1}
                  value={[localSettings.storageLimitGB]}
                  onValueChange={(value) => handleChange('storageLimitGB', value[0] ?? 1)}
                />

                <div className="bg-zinc-50 dark:bg-zinc-800/50 p-4 rounded-lg border border-zinc-100 dark:border-zinc-800">
                  <div className="flex justify-between text-xs mb-2">
                    <span className="text-zinc-500">{t('settings.storage.currentUsage')}</span>
                    <span className="text-zinc-700 dark:text-zinc-300 font-mono">
                      {cacheUsedMB} MB / {cacheLimitMB} MB
                    </span>
                  </div>
                  <div className="mb-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                    {t('settings.storage.cachedWorkspaceCount', {
                      count: cacheSummary.workspaceCount,
                    })}
                  </div>
                  <div className="h-2 w-full bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden mb-4">
                    <div
                      className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-500"
                      style={{ width: `${cachePercent}%` }}
                    ></div>
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => void handleClearCache()}
                    isLoading={isClearingCache}
                    className="w-full bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-900/50 dark:hover:bg-red-900/40"
                  >
                    <Trash2 className="w-3 h-3 mr-2" />
                    {t('settings.storage.clearCache')}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );

      case 'runtime':
        const PathConfig = ({
          label,
          valueKey,
        }: {
          label: string;
          valueKey: RuntimePathSettingKey;
        }) => (
          <div className="space-y-2">
            <div className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
              {label}
            </div>
            <div className="flex gap-2">
              <Input
                type="text"
                value={localSettings[valueKey] as string}
                onChange={(e) => handleChange(valueKey, e.target.value)}
                className="flex-1 font-mono bg-zinc-50 dark:bg-zinc-800"
              />
              <Button
                variant="secondary"
                size="sm"
                className="px-3"
                title={t('settings.actions.browse')}
                onClick={() => void handlePickRuntimePath(valueKey)}
              >
                <FolderOpen className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="px-3"
                title={t('settings.actions.autoDetect')}
                onClick={() => handleScanPath(valueKey)}
                isLoading={isScanning === valueKey}
              >
                <RefreshCcw className="w-4 h-4" />
              </Button>
            </div>
          </div>
        );

        const managedToolByName = new Map<string, ManagedRuntimeTool>(
          managedTools.map((item) => [item.name, item]),
        );
        const orderedManagedTools: ManagedRuntimeTool[] = (
          ['mdship', 'pandoc', 'typst'] as ManagedToolName[]
        ).map<ManagedRuntimeTool>(
          (name) =>
            managedToolByName.get(name) || {
              name,
              label: getManagedToolLabel(name),
              installed: false,
              version: null,
              binaryPath: null,
              installDir: null,
              managedRoot: null,
              installLocation: null,
              source: 'managed',
              repo:
                name === 'mdship'
                  ? 'zenor0/mdship'
                  : name === 'pandoc'
                    ? 'jgm/pandoc'
                    : 'typst/typst',
            },
        );

        return (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
                {t('settings.runtime.environment')}
              </h3>
              <Button size="sm" onClick={handleScanAll} isLoading={isScanningAll}>
                <RefreshCcw className="w-3 h-3 mr-2" /> {t('settings.runtime.autoDetectAll')}
              </Button>
            </div>

            <div className="space-y-4 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="space-y-2">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                  {t('settings.runtime.installLocation')}
                </label>
                <Select
                  value={localSettings.toolInstallLocation}
                  onValueChange={(value) =>
                    handleChange('toolInstallLocation', value as ManagedToolInstallLocation)
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="appData">
                      {t('settings.runtime.installLocations.appData')}
                    </SelectItem>
                    <SelectItem value="userHome">
                      {t('settings.runtime.installLocations.userHome')}
                    </SelectItem>
                    <SelectItem value="custom">
                      {t('settings.runtime.installLocations.custom')}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('settings.runtime.installLocationHint')}
                </p>
              </div>

              {localSettings.toolInstallLocation === 'custom' && (
                <div className="space-y-2">
                  <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                    {t('settings.runtime.customInstallRoot')}
                  </label>
                  <div className="flex gap-2">
                    <Input
                      type="text"
                      value={localSettings.toolInstallCustomRoot}
                      onChange={(event) =>
                        handleChange('toolInstallCustomRoot', event.target.value)
                      }
                      placeholder={t('settings.runtime.customInstallRootPlaceholder')}
                      className="flex-1 font-mono bg-zinc-50 dark:bg-zinc-800"
                    />
                    <Button
                      variant="secondary"
                      size="sm"
                      className="px-3"
                      title={t('settings.actions.browse')}
                      onClick={() => void handlePickToolInstallRoot()}
                    >
                      <FolderOpen className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {t('settings.runtime.managedToolsTitle')}
                  </h4>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {t('settings.runtime.managedToolsDescription')}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void refreshManagedTools()}
                  isLoading={isRefreshingManagedTools}
                >
                  <RefreshCcw className="w-3 h-3 mr-2" />
                  {t('settings.runtime.refreshManagedTools')}
                </Button>
              </div>

              <div className="space-y-3">
                {orderedManagedTools.map((tool) => {
                  const toolName = toManagedToolName(tool.name) || 'mdship';
                  const isInstalling = installingToolNames.includes(tool.name);
                  const progress = installProgressByTool[tool.name];
                  const progressPercent = getProgressPercent(progress);
                  return (
                    <div
                      key={tool.name}
                      className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-950/60 px-4 py-3"
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                              {getManagedToolLabel(toolName)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                                tool.installed
                                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                  : 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                              }`}
                            >
                              {tool.installed
                                ? t('settings.runtime.managedStatusInstalled')
                                : t('settings.runtime.managedStatusMissing')}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-500 dark:text-zinc-400">
                            {tool.repo}
                          </div>
                          {tool.version && (
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">
                              {t('settings.runtime.managedVersionLabel')}: {tool.version}
                            </div>
                          )}
                          {tool.binaryPath && (
                            <div className="break-all font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                              {tool.binaryPath}
                            </div>
                          )}
                          {progress && (
                            <div className="pt-1">
                              <div
                                className={`text-[11px] ${
                                  progress.status === 'failed'
                                    ? 'text-red-600 dark:text-red-400'
                                    : progress.status === 'completed'
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-zinc-500 dark:text-zinc-400'
                                }`}
                              >
                                {formatManagedToolInstallProgressLine(t, progress)}
                              </div>
                              {progress.error && (
                                <div className="mt-1 line-clamp-2 text-[11px] text-red-600 dark:text-red-400">
                                  {progress.error}
                                </div>
                              )}
                              {progressPercent !== null && (
                                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                                  <div
                                    className="h-full rounded-full bg-zinc-900 transition-[width] duration-200 dark:bg-zinc-100"
                                    style={{ width: `${progressPercent}%` }}
                                  />
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        <Button
                          variant={tool.installed ? 'outline' : 'primary'}
                          size="sm"
                          isLoading={isInstalling}
                          onClick={() => void installManagedToolsFlow([toolName])}
                        >
                          {tool.installed
                            ? t('settings.runtime.reinstallManagedTool')
                            : t('settings.runtime.installManagedTool')}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-4">
              <PathConfig label={t('settings.runtime.mdship')} valueKey="mdshipPath" />
              <div className="h-px bg-zinc-100 dark:bg-zinc-800 my-4"></div>
              <PathConfig label={t('settings.runtime.latex')} valueKey="latexPath" />
              <PathConfig label={t('settings.runtime.typst')} valueKey="typstPath" />
              <PathConfig label={t('settings.runtime.pandoc')} valueKey="pandocPath" />
              <PathConfig label={t('settings.runtime.mermaid')} valueKey="mermaidPath" />
            </div>
          </div>
        );

      case 'cli':
        return (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
            <div className="space-y-4">
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
                {t('settings.cli.globalOptionsTitle')}
              </h3>

              <div className="space-y-2">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                  {t('settings.cli.configPath')}
                </label>
                <div className="flex gap-2">
                  <Input
                    type="text"
                    placeholder={t('settings.cli.configPathPlaceholder')}
                    value={localSettings.cliConfigPath}
                    onChange={(e) => handleChange('cliConfigPath', e.target.value)}
                    className="flex-1 font-mono bg-zinc-50 dark:bg-zinc-800"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    className="px-3"
                    title={t('settings.actions.browse')}
                    onClick={() => void handlePickCliConfigPath()}
                  >
                    <FolderOpen className="w-4 h-4" />
                  </Button>
                </div>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('settings.cli.configPathHint')}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                    {t('settings.cli.logLevel')}
                  </label>
                  <Select
                    value={localSettings.cliLogLevel}
                    onValueChange={(value) => handleChange('cliLogLevel', value)}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="debug">{t('settings.cli.logLevels.debug')}</SelectItem>
                      <SelectItem value="info">{t('settings.cli.logLevels.info')}</SelectItem>
                      <SelectItem value="warn">{t('settings.cli.logLevels.warn')}</SelectItem>
                      <SelectItem value="error">{t('settings.cli.logLevels.error')}</SelectItem>
                      <SelectItem value="silent">{t('settings.cli.logLevels.silent')}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                    {t('settings.cli.debugMode')}
                  </label>
                  <div className="flex items-center justify-between rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2">
                    <span className="text-xs text-zinc-600 dark:text-zinc-300">
                      {t('settings.cli.debugModeHint')}
                    </span>
                    <Switch
                      checked={localSettings.cliDebugMode}
                      onCheckedChange={(checked) => handleChange('cliDebugMode', checked)}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="h-px bg-zinc-100 dark:bg-zinc-800"></div>

            <div className="space-y-4">
              <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                {t('settings.cli.packOptionsTitle')}
              </h3>

              <div className="space-y-2">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                  {t('settings.cli.packParentDepth')}
                </label>
                <Input
                  type="number"
                  min={0}
                  max={10}
                  value={localSettings.cliPackParentDepth}
                  onChange={(e) =>
                    handleChange(
                      'cliPackParentDepth',
                      Math.max(0, Math.min(10, Number(e.target.value) || 0)),
                    )
                  }
                  className="w-full bg-zinc-50 dark:bg-zinc-800"
                />
              </div>

              <div className="flex items-center justify-between rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2">
                <span className="text-sm text-zinc-700 dark:text-zinc-200">
                  {t('settings.cli.packStrict')}
                </span>
                <Switch
                  checked={localSettings.cliPackStrict}
                  onCheckedChange={(checked) => handleChange('cliPackStrict', checked)}
                />
              </div>

              <div className="flex items-center justify-between rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2">
                <span className="text-sm text-zinc-700 dark:text-zinc-200">
                  {t('settings.cli.packAllowMissing')}
                </span>
                <Switch
                  checked={localSettings.cliPackAllowMissing}
                  onCheckedChange={(checked) => handleChange('cliPackAllowMissing', checked)}
                />
              </div>
            </div>

            <div className="h-px bg-zinc-100 dark:bg-zinc-800"></div>

            <div className="space-y-4">
              <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                {t('settings.cli.convertOptionsTitle')}
              </h3>

              <div className="space-y-2">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                  {t('settings.cli.convertPipeline')}
                </label>
                <Input
                  type="text"
                  value={localSettings.cliConvertPipeline}
                  onChange={(e) => handleChange('cliConvertPipeline', e.target.value)}
                  className="w-full font-mono bg-zinc-50 dark:bg-zinc-800"
                />
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('settings.cli.convertPipelineHint')}
                </p>
              </div>

              <div className="flex items-center justify-between rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 px-3 py-2">
                <span className="text-sm text-zinc-700 dark:text-zinc-200">
                  {t('settings.cli.keepTypstIntermediate')}
                </span>
                <Switch
                  checked={localSettings.cliKeepIntermediateTypst}
                  onCheckedChange={(checked) => handleChange('cliKeepIntermediateTypst', checked)}
                />
              </div>
            </div>

            <div className="h-px bg-zinc-100 dark:bg-zinc-800"></div>

            <div className="space-y-4">
              <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
                {t('settings.cli.title')}
              </h3>
              <div className="space-y-2">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                  {t('settings.cli.defaultBibliography')}
                </label>
                <div className="flex gap-2">
                  <Input
                    type="text"
                    placeholder={t('settings.cli.defaultBibliographyPlaceholder')}
                    value={localSettings.defaultBibliographyPath}
                    onChange={(e) => handleChange('defaultBibliographyPath', e.target.value)}
                    className="flex-1 font-mono bg-zinc-50 dark:bg-zinc-800"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    className="px-3"
                    title={t('settings.actions.browse')}
                    onClick={() => void handlePickDefaultBibliography()}
                  >
                    <FolderOpen className="w-4 h-4" />
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">
                  {t('settings.cli.defaultTemplate')}
                </label>
                <div className="flex gap-2">
                  <Input
                    type="text"
                    placeholder={t('settings.cli.defaultTemplatePlaceholder')}
                    value={localSettings.defaultTemplatePath}
                    onChange={(e) => handleChange('defaultTemplatePath', e.target.value)}
                    className="flex-1 font-mono bg-zinc-50 dark:bg-zinc-800"
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    className="px-3"
                    title={t('settings.actions.browse')}
                    onClick={() => void handlePickDefaultTemplate()}
                  >
                    <FolderOpen className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          </div>
        );

      case 'about':
        return (
          <div className="flex flex-col items-center justify-center text-center space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 h-full">
            <div className="w-20 h-20 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-2xl flex items-center justify-center shadow-2xl mb-2">
              <span className="text-3xl font-bold tracking-tighter">MD</span>
            </div>
            <div>
              <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
                {t('settings.about.product')}
              </h2>
              <p className="text-sm text-zinc-500 dark:text-zinc-400">
                {t('settings.about.version')}
              </p>
            </div>

            <div className="flex gap-4">
              <Button variant="outline" size="sm">
                {t('settings.about.checkUpdates')}
              </Button>
              <Button variant="secondary" size="sm">
                <Github className="w-4 h-4 mr-2" /> {t('settings.about.github')}
              </Button>
            </div>

            <div className="w-full border-t border-zinc-100 dark:border-zinc-800 my-6"></div>

            <div className="text-xs text-zinc-400 dark:text-zinc-500 space-y-2">
              <p>{t('settings.about.designedFor')}</p>
              <p>{t('settings.about.copyright')}</p>
              <a
                href="#"
                className="flex items-center justify-center gap-1 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
              >
                {t('settings.about.license')} <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        );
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
          <div className="w-64 bg-zinc-50 dark:bg-zinc-950/50 border-r border-zinc-200 dark:border-zinc-800 flex flex-col">
            <div className="p-6 pb-2">
              <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                {t('settings.title')}
              </h2>
            </div>

            <nav className="flex-1 px-3 py-4 flex flex-col h-full overflow-hidden">
              <TabsList
                orientation="vertical"
                className="h-auto w-full flex flex-col items-stretch gap-1 bg-transparent p-0"
              >
                <TabsTrigger value="general" className="justify-start gap-3 px-3 py-2.5">
                  <Monitor className="w-4 h-4" /> {t('settings.tabs.general')}
                </TabsTrigger>
                <TabsTrigger value="storage" className="justify-start gap-3 px-3 py-2.5">
                  <HardDrive className="w-4 h-4" /> {t('settings.tabs.storage')}
                </TabsTrigger>
                <TabsTrigger value="runtime" className="justify-start gap-3 px-3 py-2.5">
                  <Cpu className="w-4 h-4" /> {t('settings.tabs.runtime')}
                </TabsTrigger>
                <TabsTrigger value="cli" className="justify-start gap-3 px-3 py-2.5">
                  <Terminal className="w-4 h-4" /> {t('settings.tabs.cli')}
                </TabsTrigger>
              </TabsList>

              <div className="flex-1" />

              <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 mt-2">
                <TabsList
                  orientation="vertical"
                  className="h-auto w-full flex flex-col items-stretch bg-transparent p-0"
                >
                  <TabsTrigger value="about" className="justify-start gap-3 px-3 py-2.5">
                    <Info className="w-4 h-4" /> {t('settings.tabs.about')}
                  </TabsTrigger>
                </TabsList>
              </div>
            </nav>
          </div>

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

            <div className="flex-1 overflow-y-auto p-8">{renderTabContent()}</div>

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
