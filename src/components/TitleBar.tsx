import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Square, X, Settings, Package, History, Copy } from 'lucide-react';
import { getCurrentWindow, type Window as TauriWindow } from '@tauri-apps/api/window';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';

interface TitleBarProps {
  onNavigateHome: () => void;
  onOpenSettings: () => void;
  onToggleHistory: () => void;
  isHistoryOpen: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({
  onNavigateHome,
  onOpenSettings,
  onToggleHistory,
  isHistoryOpen,
}) => {
  const { t } = useTranslation();
  const tauriWindow = useMemo<TauriWindow | null>(() => {
    try {
      return getCurrentWindow();
    } catch {
      return null;
    }
  }, []);
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!tauriWindow) {
      return;
    }

    let mounted = true;
    let unlisten: (() => void) | undefined;

    const syncMaximizeState = async () => {
      const maximized = await tauriWindow.isMaximized();
      if (mounted) {
        setIsMaximized(maximized);
      }
    };

    void syncMaximizeState();

    tauriWindow
      .onResized(async () => {
        await syncMaximizeState();
      })
      .then((dispose) => {
        unlisten = dispose;
      })
      .catch(() => {
        // noop for unsupported runtimes
      });

    return () => {
      mounted = false;
      if (unlisten) {
        unlisten();
      }
    };
  }, [tauriWindow]);

  const handleMinimize = async () => {
    if (!tauriWindow) return;
    try {
      await tauriWindow.minimize();
    } catch {
      // noop when running in browser
    }
  };

  const handleToggleMaximize = async () => {
    if (!tauriWindow) return;

    try {
      if (await tauriWindow.isMaximized()) {
        await tauriWindow.unmaximize();
        setIsMaximized(false);
        return;
      }

      await tauriWindow.maximize();
      setIsMaximized(true);
    } catch {
      // noop when running in browser
    }
  };

  const handleClose = async () => {
    if (!tauriWindow) return;
    try {
      await tauriWindow.close();
    } catch {
      // noop when running in browser
    }
  };

  const handleStartDragging = async (event: React.MouseEvent<HTMLDivElement>) => {
    if (!tauriWindow || event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('[data-window-control="true"]')) {
      return;
    }
    try {
      await tauriWindow.startDragging();
    } catch {
      // noop when running in browser
    }
  };

  return (
    <div
      className="h-8 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex items-center select-none transition-colors duration-200"
      onMouseDown={(event) => {
        void handleStartDragging(event);
      }}
    >
      {/* Left: Branding & Controls */}
      <div className="px-4 flex items-center gap-4 h-full" data-window-control="true">
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100 rounded-md px-1.5 h-6 -ml-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
          title={t('titleBar.home')}
        >
          <div className="w-5 h-5 bg-zinc-900 dark:bg-zinc-100 text-zinc-50 dark:text-zinc-900 rounded flex items-center justify-center">
            <Package className="w-3 h-3" />
          </div>
          <span className="text-xs font-bold tracking-tight">{t('common.appName')}</span>
        </button>

        <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 mx-1"></div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onToggleHistory}
          className={`
            h-6 rounded px-2 text-xs font-medium transition-all
            ${
              isHistoryOpen
                ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }
          `}
        >
          <History className="w-3.5 h-3.5" />
          {t('titleBar.history')}
        </Button>
      </div>

      <div className="flex-1 h-full" />

      {/* Right: Window Controls */}
      <div className="flex items-center h-full" data-window-control="true">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenSettings}
          className="h-full w-12 rounded-none px-0 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400"
          title={t('titleBar.settings')}
        >
          <Settings className="w-4 h-4" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void handleMinimize()}
          className="h-full w-12 rounded-none px-0 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 dark:text-zinc-500"
          title={t('titleBar.minimize')}
        >
          <Minus className="w-4 h-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void handleToggleMaximize()}
          className="h-full w-12 rounded-none px-0 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 dark:text-zinc-500"
          title={isMaximized ? t('titleBar.restore') : t('titleBar.maximize')}
        >
          {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => void handleClose()}
          className="h-full w-12 rounded-none px-0 hover:bg-red-500 hover:text-white text-zinc-400 dark:text-zinc-500"
          title={t('titleBar.close')}
        >
          <X className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};
