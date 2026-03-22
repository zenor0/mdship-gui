import React, { useEffect, useMemo, useState } from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { HistoryDrawer } from '../components/history/HistoryDrawer';
import { SettingsPanel } from '../components/settings/SettingsPanel';
import { DesktopSettings } from '../shared/types';
import { DEFAULT_DESKTOP_SETTINGS } from '../shared/constants';
import { StudioView } from '../components/studio/StudioView';
import i18n, { resolveLanguagePreference } from '../shared/i18n';
import { useTranslation } from 'react-i18next';
import { useDialog } from '../components/DialogProvider';
import {
  cleanupWorkspaceCache,
  isDesktopRuntime,
  listWorkspaceHistory,
  loadAppSettings,
  saveAppSettings,
  WorkspaceHistoryEntry,
} from '../infrastructure/runtime';
import {
  createDesktopConfig,
  DESKTOP_SETTINGS_STORAGE_KEY,
  normalizeDesktopSettings,
} from '../shared/desktop-settings';

const App: React.FC = () => {
  const { t } = useTranslation();
  const { showConfirm } = useDialog();

  const loadWebSettings = (): DesktopSettings => {
    try {
      const raw = window.localStorage.getItem(DESKTOP_SETTINGS_STORAGE_KEY);
      return raw ? normalizeDesktopSettings(JSON.parse(raw)) : DEFAULT_DESKTOP_SETTINGS;
    } catch {
      return DEFAULT_DESKTOP_SETTINGS;
    }
  };

  const saveWebSettings = (settings: DesktopSettings): void => {
    try {
      window.localStorage.setItem(DESKTOP_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore localStorage persistence failures.
    }
  };

  // App State
  const [showSettings, setShowSettings] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [desktopSettings, setDesktopSettings] = useState<DesktopSettings | null>(() =>
    isDesktopRuntime() ? null : loadWebSettings(),
  );
  const [settingsHydrated, setSettingsHydrated] = useState(() => !isDesktopRuntime());
  const [hasActiveProject, setHasActiveProject] = useState(false);
  const [homeNavigationVersion, setHomeNavigationVersion] = useState(0);
  const [activeWorkspaceDir, setActiveWorkspaceDir] = useState<string | null>(null);
  const [historyEntries, setHistoryEntries] = useState<WorkspaceHistoryEntry[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [historyWorkspacePath, setHistoryWorkspacePath] = useState<string | null>(null);
  const [historyWorkspaceVersion, setHistoryWorkspaceVersion] = useState(0);

  const desktopConfig = useMemo(
    () => (desktopSettings ? createDesktopConfig(desktopSettings) : null),
    [desktopSettings],
  );

  useEffect(() => {
    if (!isDesktopRuntime()) {
      return;
    }

    let active = true;

    void (async () => {
      try {
        const persisted = await loadAppSettings();
        if (!active) {
          return;
        }

        if (persisted) {
          setDesktopSettings(normalizeDesktopSettings(persisted));
        } else {
          setDesktopSettings(DEFAULT_DESKTOP_SETTINGS);
        }
      } catch (error) {
        if (!active) {
          return;
        }
        console.warn('[mdship] failed to load desktop settings from settings.json', error);
        setDesktopSettings(DEFAULT_DESKTOP_SETTINGS);
      } finally {
        if (active) {
          setSettingsHydrated(true);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!desktopConfig) {
      return;
    }

    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');

    if (desktopConfig.general.theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
      root.classList.add(systemTheme);
    } else {
      root.classList.add(desktopConfig.general.theme);
    }
  }, [desktopConfig]);

  useEffect(() => {
    if (!desktopConfig || !settingsHydrated) {
      return;
    }

    if (!isDesktopRuntime()) {
      saveWebSettings(desktopConfig.settings);
      return;
    }

    void saveAppSettings(desktopConfig.settings).catch((error) => {
      console.error('[mdship] failed to save desktop settings to settings.json', error);
    });
  }, [desktopConfig, settingsHydrated]);

  useEffect(() => {
    if (!desktopConfig || !settingsHydrated || !isDesktopRuntime()) {
      return;
    }

    void cleanupWorkspaceCache({
      keepHistory: desktopConfig.storage.keepHistory,
      maxEntries: desktopConfig.storage.keepHistory
        ? desktopConfig.storage.historyRetentionCount
        : 0,
      maxTotalBytes: desktopConfig.storage.keepHistory
        ? desktopConfig.storage.workspaceCacheLimitBytes
        : 0,
      preservePaths: activeWorkspaceDir ? [activeWorkspaceDir] : [],
    }).catch((error) => {
      console.warn('[mdship] failed to apply workspace cache policy', error);
    });
  }, [activeWorkspaceDir, desktopConfig, settingsHydrated]);

  useEffect(() => {
    if (!desktopConfig) {
      return;
    }

    const preferredLanguage = resolveLanguagePreference(desktopConfig.general.language);
    void i18n
      .changeLanguage(preferredLanguage)
      .then(() => {
        window.document.documentElement.lang = i18n.resolvedLanguage || 'en';
      })
      .catch(() => {
        window.document.documentElement.lang = 'en';
      });
  }, [desktopConfig]);

  useEffect(() => {
    if (!isDesktopRuntime() || !isHistoryOpen || !desktopConfig || !settingsHydrated) {
      return;
    }

    let active = true;
    setIsHistoryLoading(true);

    void (async () => {
      try {
        await cleanupWorkspaceCache({
          keepHistory: desktopConfig.storage.keepHistory,
          maxEntries: desktopConfig.storage.keepHistory
            ? desktopConfig.storage.historyRetentionCount
            : 0,
          maxTotalBytes: desktopConfig.storage.keepHistory
            ? desktopConfig.storage.workspaceCacheLimitBytes
            : 0,
          preservePaths: activeWorkspaceDir ? [activeWorkspaceDir] : [],
        });
        const entries = await listWorkspaceHistory();
        if (active) {
          setHistoryEntries(entries);
        }
      } catch (error) {
        if (active) {
          console.warn('[mdship] failed to refresh workspace history', error);
          setHistoryEntries([]);
        }
      } finally {
        if (active) {
          setIsHistoryLoading(false);
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [activeWorkspaceDir, desktopConfig, isHistoryOpen, settingsHydrated]);

  if (!desktopSettings || !desktopConfig) {
    return null;
  }

  const handleSelectHistory = async (entry: WorkspaceHistoryEntry) => {
    if (hasActiveProject && activeWorkspaceDir !== entry.path) {
      const confirmed = await showConfirm({
        title: t('titleBar.returnHomeTitle'),
        message: t('titleBar.returnHomeMessage'),
        confirmText: t('titleBar.returnHomeConfirm'),
        cancelText: t('common.cancel'),
      });
      if (!confirmed) {
        return;
      }
    }

    setShowSettings(false);
    setIsHistoryOpen(false);
    setHistoryWorkspacePath(entry.path);
    setHistoryWorkspaceVersion((value) => value + 1);
  };

  const handleNavigateHome = async () => {
    if (hasActiveProject) {
      const confirmed = await showConfirm({
        title: t('titleBar.returnHomeTitle'),
        message: t('titleBar.returnHomeMessage'),
        confirmText: t('titleBar.returnHomeConfirm'),
        cancelText: t('common.cancel'),
      });
      if (!confirmed) {
        return;
      }
    }

    setShowSettings(false);
    setIsHistoryOpen(false);
    setHomeNavigationVersion((value) => value + 1);
  };

  return (
    <AppLayout
      onNavigateHome={() => {
        void handleNavigateHome();
      }}
      onOpenSettings={() => setShowSettings(true)}
      isHistoryOpen={isHistoryOpen}
      onToggleHistory={() => setIsHistoryOpen((prev) => !prev)}
      renderContentOverlay={(container) => (
        <HistoryDrawer
          container={container}
          open={isHistoryOpen}
          onOpenChange={setIsHistoryOpen}
          historyEntries={historyEntries}
          isHistoryLoading={isHistoryLoading}
          activeWorkspaceDir={activeWorkspaceDir}
          onSelectHistory={(entry) => {
            void handleSelectHistory(entry);
          }}
        />
      )}
    >
      <SettingsPanel
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        settings={desktopConfig.settings}
        onSave={(nextSettings) => setDesktopSettings(normalizeDesktopSettings(nextSettings))}
        activeWorkspaceDir={activeWorkspaceDir}
      />

      <div className="flex flex-col h-full">
        <div className="flex-1 overflow-hidden">
          <StudioView
            desktopConfig={desktopConfig}
            homeNavigationVersion={homeNavigationVersion}
            onProjectActivityChange={setHasActiveProject}
            onWorkspaceDirChange={setActiveWorkspaceDir}
            historyWorkspacePath={historyWorkspacePath}
            historyWorkspaceVersion={historyWorkspaceVersion}
          />
        </div>
      </div>
    </AppLayout>
  );
};

export default App;
