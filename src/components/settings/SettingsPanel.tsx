import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { AppIcon } from '../AppIcon';
import { Button } from '../Button';
import { useDialog } from '../DialogProvider';
import { WindowControls } from '../layout/WindowControls';
import { Dialog, DialogContent } from '../ui/dialog';
import { ScrollArea } from '../ui/scroll-area';
import { Tabs } from '../ui/tabs';
import { DEFAULT_DESKTOP_SETTINGS } from '../../shared/constants';
import {
  createDesktopConfig,
  getManagedToolRuntimeConfig,
  normalizeDesktopSettings,
} from '../../shared/desktop-settings';
import {
  createDesktopSettingsSearchIndex,
  DesktopSettingsSearchEntry,
  DesktopSettingsTab,
  getSettingsTabSchema,
} from '../../shared/settings-schema';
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
import { RuntimePathSettingKey, SettingsSearchResultItem, SettingsTab } from './types';
import { toManagedToolName } from './runtime-tools';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DesktopSettings;
  onSave: (settings: DesktopSettings) => void | Promise<void>;
  activeWorkspaceDir?: string | null;
  mode?: 'dialog' | 'page';
}

const MANAGED_TOOL_PATH_KEYS: Record<ManagedToolName, keyof DesktopSettings> = {
  mdship: 'mdshipPath',
  pandoc: 'pandocPath',
  typst: 'typstPath',
};

interface ResolvedSettingsSearchEntry extends DesktopSettingsSearchEntry {
  label: string;
  description: string;
  tabLabel: string;
  sectionTitle: string;
  haystack: string;
  labelNormalized: string;
  descriptionNormalized: string;
  tabNormalized: string;
  sectionNormalized: string;
  keyNormalized: string;
  searchTermValues: string[];
}

interface PendingSettingsNavigation {
  tab: DesktopSettingsTab;
  anchorId: string;
}

const normalizeSearchText = (value: string): string =>
  value.trim().toLowerCase().replace(/\s+/g, ' ');

const WINDOW_DRAG_EXCLUSION_SELECTOR = [
  'button',
  'input',
  'textarea',
  'select',
  'a',
  '[role="button"]',
  '[contenteditable="true"]',
  '[data-window-control="true"]',
  '[data-no-window-drag="true"]',
].join(', ');

const createSearchHaystack = (parts: Array<string | undefined>): string =>
  normalizeSearchText(parts.filter(Boolean).join(' '));

const getSearchScore = (entry: ResolvedSettingsSearchEntry, query: string): number => {
  if (!query) {
    return 0;
  }

  const queryTerms = query.split(' ').filter(Boolean);
  if (!queryTerms.every((term) => entry.haystack.includes(term))) {
    return 0;
  }

  let score = 0;

  if (entry.labelNormalized === query) {
    score += 1200;
  } else if (entry.labelNormalized.startsWith(query)) {
    score += 900;
  } else if (entry.labelNormalized.includes(query)) {
    score += 700;
  }

  if (entry.keyNormalized === query) {
    score += 650;
  } else if (entry.keyNormalized.startsWith(query)) {
    score += 420;
  } else if (entry.keyNormalized.includes(query)) {
    score += 260;
  }

  if (entry.sectionNormalized.includes(query)) {
    score += 180;
  }

  if (entry.tabNormalized.includes(query)) {
    score += 140;
  }

  if (entry.descriptionNormalized.includes(query)) {
    score += 90;
  }

  for (const term of entry.searchTermValues) {
    if (term === query) {
      score += 260;
    } else if (term.startsWith(query)) {
      score += 160;
    } else if (term.includes(query)) {
      score += 80;
    }
  }

  return score;
};

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  settings,
  onSave,
  activeWorkspaceDir = null,
  mode = 'dialog',
}) => {
  const { t, i18n } = useTranslation();
  const { showAlert, showConfirm } = useDialog();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [localSettings, setLocalSettings] = useState<DesktopSettings>(settings);
  const [searchQuery, setSearchQuery] = useState('');
  const [highlightedSettingKey, setHighlightedSettingKey] = useState<keyof DesktopSettings | null>(
    null,
  );
  const [pendingNavigation, setPendingNavigation] = useState<PendingSettingsNavigation | null>(
    null,
  );
  const [isScanning, setIsScanning] = useState<string | null>(null);
  const [isScanningAll, setIsScanningAll] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [isOpeningDevtools, setIsOpeningDevtools] = useState(false);
  const [isOpeningLogDir, setIsOpeningLogDir] = useState(false);
  const [isPersistingSettings, setIsPersistingSettings] = useState(false);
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
  const navigationTimeoutRef = useRef<number | null>(null);
  const highlightTimeoutRef = useRef<number | null>(null);
  const hasPageInteractionRef = useRef(false);
  const localConfig = useMemo(() => createDesktopConfig(localSettings), [localSettings]);
  const normalizedCurrentSettings = useMemo(() => normalizeDesktopSettings(settings), [settings]);
  const normalizedLocalSettings = useMemo(
    () => normalizeDesktopSettings(localSettings),
    [localSettings],
  );
  const hasPendingChanges = useMemo(
    () =>
      (Object.keys(normalizedLocalSettings) as Array<keyof DesktopSettings>).some(
        (key) => normalizedLocalSettings[key] !== normalizedCurrentSettings[key],
      ),
    [normalizedCurrentSettings, normalizedLocalSettings],
  );
  const isVisible = mode === 'page' ? true : isOpen;
  const resolvedSearchEntries = useMemo<ResolvedSettingsSearchEntry[]>(
    () =>
      createDesktopSettingsSearchIndex().map((entry) => {
        const label = t(entry.labelKey);
        const description = entry.descriptionKey ? t(entry.descriptionKey) : '';
        const tabLabel = t(entry.tabLabelKey);
        const sectionTitle = entry.sectionTitleKey ? t(entry.sectionTitleKey) : '';
        const searchTermValues = entry.searchTerms
          .map((term) => normalizeSearchText(term))
          .filter(Boolean);

        return {
          ...entry,
          label,
          description,
          tabLabel,
          sectionTitle,
          labelNormalized: normalizeSearchText(label),
          descriptionNormalized: normalizeSearchText(description),
          tabNormalized: normalizeSearchText(tabLabel),
          sectionNormalized: normalizeSearchText(sectionTitle),
          keyNormalized: normalizeSearchText(String(entry.key)),
          searchTermValues,
          haystack: createSearchHaystack([
            label,
            description,
            tabLabel,
            sectionTitle,
            String(entry.key),
            ...entry.searchTerms,
          ]),
        };
      }),
    [i18n.language, t],
  );
  const normalizedSearchQuery = useMemo(() => normalizeSearchText(searchQuery), [searchQuery]);
  const searchResults = useMemo(
    () =>
      normalizedSearchQuery
        ? resolvedSearchEntries
            .map((entry) => ({
              entry,
              score: getSearchScore(entry, normalizedSearchQuery),
            }))
            .filter((item) => item.score > 0)
            .sort(
              (left, right) =>
                right.score - left.score || left.entry.label.localeCompare(right.entry.label),
            )
            .slice(0, 8)
            .map((item) => item.entry)
        : [],
    [normalizedSearchQuery, resolvedSearchEntries],
  );
  const sidebarSearchResults = useMemo<SettingsSearchResultItem[]>(
    () =>
      searchResults.map((entry) => ({
        key: entry.key,
        label: entry.label,
        description: entry.description,
        sectionTitle: entry.sectionTitle,
      })),
    [searchResults],
  );
  const isSearchOpen = normalizedSearchQuery.length > 0;

  useEffect(() => {
    if (mode === 'page') {
      if (!isVisible || hasPageInteractionRef.current) {
        return;
      }
      setLocalSettings(settings);
      return;
    }

    if (!isVisible) {
      return;
    }

    hasPageInteractionRef.current = false;
    setLocalSettings(settings);
    setActiveTab('general');
    setSearchQuery('');
    setHighlightedSettingKey(null);
    setPendingNavigation(null);
  }, [isVisible, mode, settings]);

  useEffect(() => {
    if (!isVisible || !isDesktopRuntime()) {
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
  }, [activeTab, isVisible]);

  useEffect(() => {
    if (!isVisible) return;
    void refreshManagedTools(localConfig.settings);
  }, [
    isVisible,
    localConfig.runtime.toolInstallLocation,
    localConfig.runtime.toolInstallCustomRoot,
  ]);

  useEffect(() => {
    installProgressRef.current = installProgressByTool;
  }, [installProgressByTool]);

  useEffect(
    () => () => {
      if (navigationTimeoutRef.current !== null) {
        window.clearTimeout(navigationTimeoutRef.current);
      }
      if (highlightTimeoutRef.current !== null) {
        window.clearTimeout(highlightTimeoutRef.current);
      }
    },
    [],
  );

  useEffect(() => {
    if (!isVisible || !isDesktopRuntime()) {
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
  }, [isVisible]);

  useEffect(() => {
    if (!pendingNavigation || activeTab !== pendingNavigation.tab) {
      return;
    }

    let attempts = 0;

    const scrollToTarget = () => {
      const element = document.getElementById(pendingNavigation.anchorId);
      if (element) {
        element.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
        setPendingNavigation(null);
        return;
      }

      if (attempts >= 5) {
        setPendingNavigation(null);
        return;
      }

      attempts += 1;
      navigationTimeoutRef.current = window.setTimeout(scrollToTarget, 80);
    };

    navigationTimeoutRef.current = window.setTimeout(scrollToTarget, 80);

    return () => {
      if (navigationTimeoutRef.current !== null) {
        window.clearTimeout(navigationTimeoutRef.current);
      }
    };
  }, [activeTab, pendingNavigation]);

  useEffect(() => {
    if (!highlightedSettingKey) {
      return;
    }

    if (highlightTimeoutRef.current !== null) {
      window.clearTimeout(highlightTimeoutRef.current);
    }

    highlightTimeoutRef.current = window.setTimeout(() => {
      setHighlightedSettingKey(null);
    }, 900);

    return () => {
      if (highlightTimeoutRef.current !== null) {
        window.clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, [highlightedSettingKey]);

  if (!isVisible) return null;

  const cacheUsedMB = Number((cacheSummary.totalBytes / 1024 / 1024).toFixed(1));
  const cacheLimitMB = localConfig.storage.storageLimitGB * 1024;
  const cachePercent = cacheLimitMB > 0 ? Math.min((cacheUsedMB / cacheLimitMB) * 100, 100) : 0;

  const markPageInteracted = () => {
    if (mode === 'page') {
      hasPageInteractionRef.current = true;
    }
  };

  const handleWindowDragMouseDown: React.MouseEventHandler<HTMLElement> = (event) => {
    if (mode !== 'page' || event.button !== 0 || !isDesktopRuntime()) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (target?.closest(WINDOW_DRAG_EXCLUSION_SELECTOR)) {
      return;
    }

    void import('@tauri-apps/api/window')
      .then(({ getCurrentWindow }) => getCurrentWindow().startDragging())
      .catch(() => {
        // noop when running outside Tauri
      });
  };

  const handleChange = (key: keyof DesktopSettings, value: unknown) => {
    markPageInteracted();
    if (key === 'mdshipPath' || key === 'toolInstallLocation' || key === 'toolInstallCustomRoot') {
      clearResolvedBinaryCache();
    }
    setLocalSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectSearchResult = (entry: ResolvedSettingsSearchEntry) => {
    markPageInteracted();
    setActiveTab(entry.tab);
    setHighlightedSettingKey(entry.key);
    setPendingNavigation({
      tab: entry.tab,
      anchorId: entry.anchorId,
    });
    setSearchQuery('');
  };

  const handleSelectSearchResultByKey = (key: keyof DesktopSettings) => {
    const entry = resolvedSearchEntries.find((item) => item.key === key);
    if (!entry) {
      return;
    }
    handleSelectSearchResult(entry);
  };

  const handleSearchKeyDown: React.KeyboardEventHandler<HTMLInputElement> = (event) => {
    if (event.key === 'Enter' && searchResults[0]) {
      markPageInteracted();
      event.preventDefault();
      handleSelectSearchResult(searchResults[0]);
      return;
    }

    if (event.key === 'Escape' && searchQuery) {
      markPageInteracted();
      event.preventDefault();
      setSearchQuery('');
    }
  };

  const validateBeforePersist = async (): Promise<boolean> => {
    if (
      localConfig.runtime.toolInstallLocation === 'custom' &&
      !localConfig.runtime.toolInstallCustomRoot
    ) {
      await showAlert({
        title: t('settings.runtime.installRootPickFailedTitle'),
        message: t('settings.runtime.customInstallRootRequired'),
      });
      return false;
    }

    return true;
  };

  const persistSettings = async (): Promise<boolean> => {
    const isValid = await validateBeforePersist();
    if (!isValid) {
      return false;
    }

    setIsPersistingSettings(true);
    try {
      await onSave(normalizedLocalSettings);
      setLocalSettings(normalizedLocalSettings);
      return true;
    } finally {
      setIsPersistingSettings(false);
    }
  };

  const handleApply = async () => {
    await persistSettings();
  };

  const handleConfirm = async () => {
    if (hasPendingChanges) {
      const persisted = await persistSettings();
      if (!persisted) {
        return;
      }
    }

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
    markPageInteracted();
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
      markPageInteracted();
      setLocalSettings(DEFAULT_DESKTOP_SETTINGS);
    }
  };

  const applyDependencyPaths = (dependencies: RuntimeCheckDependency[]) => {
    markPageInteracted();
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
      markPageInteracted();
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
    general: t(getSettingsTabSchema('general').labelKey),
    storage: t(getSettingsTabSchema('storage').labelKey),
    runtime: t(getSettingsTabSchema('runtime').labelKey),
    cli: t(getSettingsTabSchema('cli').labelKey),
    about: t(getSettingsTabSchema('about').labelKey),
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'general':
        return (
          <SettingsGeneralTab
            settings={localSettings}
            highlightedSettingKey={highlightedSettingKey}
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
            highlightedSettingKey={highlightedSettingKey}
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
            highlightedSettingKey={highlightedSettingKey}
            managedTools={managedTools}
            isScanning={isScanning}
            isScanningAll={isScanningAll}
            isRefreshingManagedTools={isRefreshingManagedTools}
            installingToolNames={installingToolNames}
            installProgressByTool={installProgressByTool}
            onChange={handleChange}
            onScanAll={handleScanAll}
            onRefreshManagedTools={refreshManagedTools}
            onInstallManagedToolsFlow={installManagedToolsFlow}
            onPickRuntimePath={handlePickRuntimePath}
            onScanPath={handleScanPath}
            onPickToolInstallRoot={handlePickToolInstallRoot}
          />
        );

      case 'cli':
        return (
          <SettingsCliTab
            settings={localSettings}
            highlightedSettingKey={highlightedSettingKey}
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

  const panelContent = (
    <Tabs
      value={activeTab}
      onValueChange={(value) => {
        markPageInteracted();
        setActiveTab(value as SettingsTab);
      }}
      className="flex h-full w-full"
    >
      <SettingsSidebar
        searchQuery={searchQuery}
        onSearchQueryChange={(value) => {
          markPageInteracted();
          setSearchQuery(value);
        }}
        onSearchKeyDown={handleSearchKeyDown}
        isSearchOpen={isSearchOpen}
        searchResults={sidebarSearchResults}
        onSelectSearchResult={handleSelectSearchResultByKey}
        onHeaderMouseDown={mode === 'page' ? handleWindowDragMouseDown : undefined}
      />

      <div className="flex min-w-0 flex-1 flex-col bg-white dark:bg-zinc-900">
        <div
          className="border-b border-zinc-100 px-6 py-5 dark:border-zinc-800"
          onMouseDown={mode === 'page' ? handleWindowDragMouseDown : undefined}
        >
          <div className="flex items-start justify-between gap-4">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100">
              {tabLabelMap[activeTab]}
            </h2>
            {mode === 'dialog' ? (
              <Button
                variant="ghost"
                size="icon"
                onClick={onClose}
                className="text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                data-window-control="true"
              >
                <X className="w-5 h-5" />
              </Button>
            ) : null}
          </div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-8">{renderTabContent()}</div>
        </ScrollArea>

        <div
          className="flex items-center justify-between gap-3 border-t border-zinc-100 bg-zinc-50 px-6 py-4 dark:border-zinc-800 dark:bg-zinc-950"
          onMouseDown={mode === 'page' ? handleWindowDragMouseDown : undefined}
        >
          <div className="min-w-0 flex-1" />
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={onClose}
              className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              data-window-control="true"
            >
              {t('common.cancel')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => void handleApply()}
              disabled={!hasPendingChanges}
              isLoading={isPersistingSettings}
              data-window-control="true"
            >
              {t('settings.footer.apply')}
            </Button>
            <Button
              onClick={() => void handleConfirm()}
              isLoading={isPersistingSettings}
              data-window-control="true"
            >
              {t('common.confirm')}
            </Button>
          </div>
        </div>
      </div>
    </Tabs>
  );

  if (mode === 'page') {
    return (
      <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-zinc-100 dark:bg-zinc-900">
        <div
          className="flex h-11 items-center border-b border-zinc-200 bg-zinc-50 px-3.5 select-none dark:border-zinc-800 dark:bg-zinc-950"
          onMouseDown={handleWindowDragMouseDown}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <AppIcon className="size-6 rounded-md" />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                {t('common.appName')} {t('settings.title')}
              </div>
            </div>
          </div>
          <div className="flex-1" />
          <WindowControls showSettingsButton={false} density="compact" />
        </div>

        <div className="flex min-h-0 flex-1 overflow-hidden">{panelContent}</div>
      </div>
    );
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        hideClose
        className={cn(
          'h-[650px] w-full max-w-4xl overflow-hidden border-zinc-200 bg-white p-0 dark:border-zinc-800 dark:bg-zinc-900',
        )}
      >
        {panelContent}
      </DialogContent>
    </Dialog>
  );
};
