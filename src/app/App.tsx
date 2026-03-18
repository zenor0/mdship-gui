import React, { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { SettingsPanel } from '../components/SettingsPanel';
import { DesktopSettings } from '../shared/types';
import { DEFAULT_DESKTOP_SETTINGS } from '../shared/constants';
import { StudioView } from '../components/StudioView';
import i18n, { resolveLanguagePreference } from '../shared/i18n';
import { useTranslation } from 'react-i18next';
import { useDialog } from '../components/DialogProvider';
import { isDesktopRuntime, loadAppSettings, saveAppSettings } from '../infrastructure/runtime';
import {
  DESKTOP_SETTINGS_STORAGE_KEY,
  normalizeDesktopSettings,
  parseDesktopSettingsJson,
} from '../shared/desktop-settings';

const App: React.FC = () => {
  const { t } = useTranslation();
  const { showConfirm } = useDialog();

  const readLegacySettings = (): DesktopSettings | null => {
    try {
      return parseDesktopSettingsJson(window.localStorage.getItem(DESKTOP_SETTINGS_STORAGE_KEY));
    } catch {
      return null;
    }
  };

  const persistLegacySettings = (settings: DesktopSettings): void => {
    try {
      window.localStorage.setItem(DESKTOP_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore localStorage persistence failures.
    }
  };

  const clearLegacySettings = (): void => {
    try {
      window.localStorage.removeItem(DESKTOP_SETTINGS_STORAGE_KEY);
    } catch {
      // Ignore localStorage cleanup failures.
    }
  };

  // App State
  const [showSettings, setShowSettings] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [desktopSettings, setDesktopSettings] = useState<DesktopSettings | null>(() =>
    isDesktopRuntime() ? null : readLegacySettings() || DEFAULT_DESKTOP_SETTINGS,
  );
  const [settingsHydrated, setSettingsHydrated] = useState(() => !isDesktopRuntime());
  const [hasActiveProject, setHasActiveProject] = useState(false);
  const [homeNavigationVersion, setHomeNavigationVersion] = useState(0);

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
          setSettingsHydrated(true);
          return;
        }

        const legacySettings = readLegacySettings() || DEFAULT_DESKTOP_SETTINGS;
        setDesktopSettings(legacySettings);
        try {
          await saveAppSettings(legacySettings);
          clearLegacySettings();
        } catch (error) {
          console.warn('[mdship] failed to migrate desktop settings to settings.json', error);
          persistLegacySettings(legacySettings);
        }
      } catch (error) {
        const fallbackSettings = readLegacySettings() || DEFAULT_DESKTOP_SETTINGS;
        if (!active) {
          return;
        }
        console.warn('[mdship] failed to load desktop settings from settings.json', error);
        setDesktopSettings(fallbackSettings);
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
    if (!desktopSettings) {
      return;
    }

    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');

    if (desktopSettings.theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
      root.classList.add(systemTheme);
    } else {
      root.classList.add(desktopSettings.theme);
    }
  }, [desktopSettings?.theme]);

  useEffect(() => {
    if (!desktopSettings || !settingsHydrated) {
      return;
    }

    if (!isDesktopRuntime()) {
      persistLegacySettings(desktopSettings);
      return;
    }

    void saveAppSettings(desktopSettings)
      .then(() => {
        clearLegacySettings();
      })
      .catch((error) => {
        console.error('[mdship] failed to save desktop settings to settings.json', error);
        persistLegacySettings(desktopSettings);
      });
  }, [desktopSettings, settingsHydrated]);

  useEffect(() => {
    if (!desktopSettings) {
      return;
    }

    const preferredLanguage = resolveLanguagePreference(desktopSettings.language);
    void i18n
      .changeLanguage(preferredLanguage)
      .then(() => {
        window.document.documentElement.lang = i18n.resolvedLanguage || 'en';
      })
      .catch(() => {
        window.document.documentElement.lang = 'en';
      });
  }, [desktopSettings?.language]);

  // Connect History Event Listener
  useEffect(() => {
    const handleLoadHistory = () => {
      // Mock loading a previous state
      setIsHistoryOpen(false);
    };
    window.addEventListener('load-history-demo', handleLoadHistory);
    return () => window.removeEventListener('load-history-demo', handleLoadHistory);
  }, []);

  if (!desktopSettings) {
    return null;
  }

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
    <Layout
      onNavigateHome={() => {
        void handleNavigateHome();
      }}
      onOpenSettings={() => setShowSettings(true)}
      isHistoryOpen={isHistoryOpen}
      onToggleHistory={() => setIsHistoryOpen((prev) => !prev)}
    >
      <SettingsPanel
        isOpen={showSettings}
        onClose={() => setShowSettings(false)}
        settings={desktopSettings}
        onSave={setDesktopSettings}
      />

      <div className="flex flex-col h-full">
        <div className="flex-1 overflow-hidden">
          <StudioView
            onShip={() => {}}
            desktopSettings={desktopSettings}
            homeNavigationVersion={homeNavigationVersion}
            onProjectActivityChange={setHasActiveProject}
          />
        </div>
      </div>
    </Layout>
  );
};

export default App;
