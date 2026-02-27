import React, { useState, useEffect } from 'react';
import { Layout } from './components/Layout';
import { SettingsPanel } from './components/SettingsPanel';
import { DesktopSettings } from './types';
import { DEFAULT_DESKTOP_SETTINGS } from './constants';
import { StudioView } from './components/StudioView';

const App: React.FC = () => {
  const loadSettings = (): DesktopSettings => {
    try {
      const raw = window.localStorage.getItem('mdship.desktop-settings');
      if (!raw) return DEFAULT_DESKTOP_SETTINGS;
      const parsed = JSON.parse(raw) as Partial<DesktopSettings>;
      return { ...DEFAULT_DESKTOP_SETTINGS, ...parsed };
    } catch {
      return DEFAULT_DESKTOP_SETTINGS;
    }
  };

  // App State
  const [showSettings, setShowSettings] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [desktopSettings, setDesktopSettings] = useState<DesktopSettings>(loadSettings);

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

  // Connect History Event Listener
  useEffect(() => {
      const handleLoadHistory = () => {
          // Mock loading a previous state
          setIsHistoryOpen(false); 
      };
      window.addEventListener('load-history-demo', handleLoadHistory);
      return () => window.removeEventListener('load-history-demo', handleLoadHistory);
  }, []);

  return (
    <Layout 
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
          <StudioView onShip={() => {}} desktopSettings={desktopSettings} />
        </div>
      </div>
    </Layout>
  );
};

export default App;
