import React, { useEffect, useMemo, useState } from 'react';
import { Copy, Minus, Settings, Square, X } from 'lucide-react';
import { getCurrentWindow, type Window as TauriWindow } from '@tauri-apps/api/window';
import { useTranslation } from 'react-i18next';
import { Button } from '../Button';
import { cn } from '../../lib/utils';

interface WindowControlsProps {
  onOpenSettings?: () => void;
  showSettingsButton?: boolean;
  density?: 'default' | 'compact';
  className?: string;
}

export const WindowControls: React.FC<WindowControlsProps> = ({
  onOpenSettings,
  showSettingsButton = true,
  density = 'default',
  className,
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

  const controlButtonClassName = density === 'compact' ? 'h-full w-10' : 'h-full w-12';

  return (
    <div className={cn('flex h-full items-center', className)} data-window-control="true">
      {showSettingsButton ? (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onOpenSettings}
          className={cn(
            controlButtonClassName,
            'rounded-none px-0 text-zinc-500 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-800',
          )}
          title={t('titleBar.settings')}
        >
          <Settings className="w-4 h-4" />
        </Button>
      ) : null}

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => void handleMinimize()}
        className={cn(
          controlButtonClassName,
          'rounded-none px-0 text-zinc-400 hover:bg-zinc-200 dark:text-zinc-500 dark:hover:bg-zinc-800',
        )}
        title={t('titleBar.minimize')}
      >
        <Minus className="w-4 h-4" />
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => void handleToggleMaximize()}
        className={cn(
          controlButtonClassName,
          'rounded-none px-0 text-zinc-400 hover:bg-zinc-200 dark:text-zinc-500 dark:hover:bg-zinc-800',
        )}
        title={isMaximized ? t('titleBar.restore') : t('titleBar.maximize')}
      >
        {isMaximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={() => void handleClose()}
        className={cn(
          controlButtonClassName,
          'rounded-none px-0 text-zinc-400 hover:bg-red-500 hover:text-white dark:text-zinc-500',
        )}
        title={t('titleBar.close')}
      >
        <X className="w-4 h-4" />
      </Button>
    </div>
  );
};
