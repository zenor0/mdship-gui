import React, { useState, useEffect } from 'react';
import { Layout } from '../components/Layout';
import { SettingsPanel } from '../components/SettingsPanel';
import { DesktopSettings, LanguageOption } from '../shared/types';
import { DEFAULT_DESKTOP_SETTINGS } from '../shared/constants';
import { StudioView } from '../components/StudioView';
import i18n, { resolveLanguagePreference } from '../shared/i18n';
import { useTranslation } from 'react-i18next';
import { useDialog } from '../components/DialogProvider';

const normalizeLanguageSetting = (value: unknown): LanguageOption => {
  if (typeof value !== 'string') {
    return DEFAULT_DESKTOP_SETTINGS.language;
  }

  if (value === 'system' || value === 'en' || value === 'zh' || value === 'ja') {
    return value;
  }

  if (value === 'jp') {
    return 'ja';
  }

  return DEFAULT_DESKTOP_SETTINGS.language;
};

const App: React.FC = () => {
  const { t } = useTranslation();
  const { showConfirm } = useDialog();
  const loadSettings = (): DesktopSettings => {
    try {
      const raw = window.localStorage.getItem('mdship.desktop-settings');
      if (!raw) return DEFAULT_DESKTOP_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<DesktopSettings> & { language?: string };
      return {
        ...DEFAULT_DESKTOP_SETTINGS,
        ...parsed,
        language: normalizeLanguageSetting(parsed.language),
      };
    } catch {
      return DEFAULT_DESKTOP_SETTINGS;
    }
  };

  // App State
  const [showSettings, setShowSettings] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [desktopSettings, setDesktopSettings] = useState<DesktopSettings>(loadSettings);
  const [hasActiveProject, setHasActiveProject] = useState(false);
  const [homeNavigationVersion, setHomeNavigationVersion] = useState(0);

  // Theme Logic
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');

    if (desktopSettings.theme === 'system') {
      const systemTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      root.classList.add(systemTheme);
    } else {
      root.classList.add(desktopSettings.theme);
    }
  }, [desktopSettings.theme]);

  useEffect(() => {
    window.localStorage.setItem('mdship.desktop-settings', JSON.stringify(desktopSettings));
  }, [desktopSettings]);

  useEffect(() => {
    const preferredLanguage = resolveLanguagePreference(desktopSettings.language);
    void i18n
      .changeLanguage(preferredLanguage)
      .then(() => {
        window.document.documentElement.lang = i18n.resolvedLanguage || 'en';
      })
      .catch(() => {
        window.document.documentElement.lang = 'en';
      });
  }, [desktopSettings.language]);

  // Connect History Event Listener
  useEffect(() => {
      const handleLoadHistory = () => {
          // Mock loading a previous state
          setIsHistoryOpen(false); 
      };
      window.addEventListener('load-history-demo', handleLoadHistory);
      return () => window.removeEventListener('load-history-demo', handleLoadHistory);
  }, []);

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
      onToggleHistory={() => setIsHistoryOpen(prev => !prev)}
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
