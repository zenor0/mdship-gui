import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { emitTo, listen, type UnlistenFn } from '@tauri-apps/api/event';
import { AppLayout } from '../components/layout/AppLayout';
import { HistoryDrawer } from '../components/history/HistoryDrawer';
import { SettingsPanel } from '../components/settings/SettingsPanel';
import { SettingsWindowApp } from '../components/settings/SettingsWindowApp';
import { DesktopSettings } from '../shared/types';
import { DEFAULT_DESKTOP_SETTINGS } from '../shared/constants';
import { StudioView } from '../components/studio/StudioView';
import i18n, { resolveLanguagePreference } from '../shared/i18n';
import { useTranslation } from 'react-i18next';
import { useDialog } from '../components/DialogProvider';
import {
  isSettingsWindowMode,
  MAIN_WINDOW_LABEL,
  SETTINGS_WINDOW_LABEL,
  SETTINGS_WINDOW_REQUEST_STATE_EVENT,
  SETTINGS_WINDOW_SAVE_EVENT,
  SETTINGS_WINDOW_STATE_EVENT,
  SettingsWindowSnapshot,
} from '../shared/settings-window';
import {
  cleanupWorkspaceCache,
  isDesktopRuntime,
  listWorkspaceHistory,
  loadAppSettings,
  openSettingsWindow,
  registerMainWindowCloseCascade,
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
  const isSettingsWindow = isSettingsWindowMode();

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

  const effectiveDesktopSettings =
    desktopSettings || (isSettingsWindow ? DEFAULT_DESKTOP_SETTINGS : null);
  const desktopConfig = useMemo(
    () => (effectiveDesktopSettings ? createDesktopConfig(effectiveDesktopSettings) : null),
    [effectiveDesktopSettings],
  );

  const emitSettingsWindowState = useCallback(
    async (snapshot: SettingsWindowSnapshot): Promise<void> => {
      try {
        await emitTo(SETTINGS_WINDOW_LABEL, SETTINGS_WINDOW_STATE_EVENT, snapshot);
      } catch {
        // Ignore missing settings window targets.
      }
    },
    [],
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
    if (isSettingsWindow || !isDesktopRuntime()) {
      return;
    }

    let disposed = false;
    let unlisten: (() => void) | null = null;

    void registerMainWindowCloseCascade().then((dispose) => {
      if (disposed) {
        dispose();
        return;
      }

      unlisten = dispose;
    });

    return () => {
      disposed = true;
      if (unlisten) {
        unlisten();
      }
    };
  }, [isSettingsWindow]);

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
    if (isSettingsWindow || !desktopConfig || !settingsHydrated || !isDesktopRuntime()) {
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
  }, [activeWorkspaceDir, desktopConfig, isSettingsWindow, settingsHydrated]);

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
    if (
      isSettingsWindow ||
      !isDesktopRuntime() ||
      !isHistoryOpen ||
      !desktopConfig ||
      !settingsHydrated
    ) {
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
  }, [activeWorkspaceDir, desktopConfig, isHistoryOpen, isSettingsWindow, settingsHydrated]);

  useEffect(() => {
    if (!isDesktopRuntime()) {
      return;
    }

    if (isSettingsWindow) {
      let unlistenState: UnlistenFn | null = null;
      let refreshTimeout: number | null = null;

      const requestState = async () => {
        try {
          await emitTo(MAIN_WINDOW_LABEL, SETTINGS_WINDOW_REQUEST_STATE_EVENT);
        } catch {
          // Ignore when the main window is not ready yet.
        }
      };

      const setup = async () => {
        unlistenState = await listen<SettingsWindowSnapshot>(
          SETTINGS_WINDOW_STATE_EVENT,
          (event) => {
            setDesktopSettings(normalizeDesktopSettings(event.payload.settings));
            setActiveWorkspaceDir(event.payload.activeWorkspaceDir || null);
          },
        );

        await requestState();
        refreshTimeout = window.setTimeout(() => {
          void requestState();
        }, 300);
      };

      void setup();

      return () => {
        if (refreshTimeout !== null) {
          window.clearTimeout(refreshTimeout);
        }
        if (unlistenState) {
          unlistenState();
        }
      };
    }

    let disposed = false;
    const unlistenFns: UnlistenFn[] = [];

    const setup = async () => {
      const listeners = await Promise.all([
        listen(SETTINGS_WINDOW_REQUEST_STATE_EVENT, () => {
          void emitSettingsWindowState({
            settings: normalizeDesktopSettings(desktopSettings || DEFAULT_DESKTOP_SETTINGS),
            activeWorkspaceDir,
          });
        }),
        listen<DesktopSettings>(SETTINGS_WINDOW_SAVE_EVENT, (event) => {
          setDesktopSettings(normalizeDesktopSettings(event.payload));
        }),
      ]);

      if (disposed) {
        for (const unlisten of listeners) {
          unlisten();
        }
        return;
      }

      unlistenFns.push(...listeners);
    };

    void setup();

    return () => {
      disposed = true;
      for (const unlisten of unlistenFns) {
        unlisten();
      }
    };
  }, [activeWorkspaceDir, desktopSettings, emitSettingsWindowState, isSettingsWindow]);

  if (!desktopConfig) {
    return null;
  }

  if (isSettingsWindow) {
    return (
      <SettingsWindowApp
        settings={desktopConfig.settings}
        activeWorkspaceDir={activeWorkspaceDir}
        onSave={async (nextSettings) => {
          const normalizedSettings = normalizeDesktopSettings(nextSettings);
          setDesktopSettings(normalizedSettings);

          try {
            await saveAppSettings(normalizedSettings);
          } catch (error) {
            console.error('[mdship] failed to save desktop settings from settings window', error);
          }

          try {
            await emitTo(MAIN_WINDOW_LABEL, SETTINGS_WINDOW_SAVE_EVENT, normalizedSettings);
          } catch {
            // Ignore when the main window is already gone.
          }
        }}
        onClose={() => {
          void import('@tauri-apps/api/window')
            .then(({ getCurrentWindow }) => getCurrentWindow().close())
            .catch(() => {
              // noop when running outside Tauri
            });
        }}
      />
    );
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
      onOpenSettings={() => {
        if (isDesktopRuntime()) {
          void openSettingsWindow();
          return;
        }

        setShowSettings(true);
      }}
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
