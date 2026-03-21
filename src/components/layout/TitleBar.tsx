import React from 'react';
import { History, Package } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../Button';
import { cn } from '../../lib/utils';
import { WindowControls } from './WindowControls';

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

  const handleStartDragging = async (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;

    if (target.closest('[data-window-control="true"]')) {
      return;
    }

    try {
      const { getCurrentWindow } = await import('@tauri-apps/api/window');
      await getCurrentWindow().startDragging();
    } catch {
      // noop when running in browser
    }
  };

  return (
    <div
      className="flex h-8 items-center border-b border-zinc-200 bg-zinc-50 select-none transition-colors duration-200 dark:border-zinc-800 dark:bg-zinc-950"
      onMouseDown={(event) => {
        void handleStartDragging(event);
      }}
    >
      <div className="flex h-full items-center gap-4 px-4" data-window-control="true">
        <button
          type="button"
          onClick={onNavigateHome}
          className="flex h-6 items-center gap-2 rounded-md px-1.5 -ml-1.5 text-zinc-900 transition-colors hover:bg-zinc-100 dark:text-zinc-100 dark:hover:bg-zinc-800"
          title={t('titleBar.home')}
        >
          <div className="flex size-5 items-center justify-center rounded bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900">
            <Package className="size-3" />
          </div>
          <span className="text-xs font-bold tracking-tight">{t('common.appName')}</span>
        </button>

        <div className="mx-1 h-4 w-px bg-zinc-200 dark:bg-zinc-800" />

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onToggleHistory}
          className={cn(
            'h-6 rounded px-2 text-xs font-medium transition-all',
            isHistoryOpen
              ? 'bg-zinc-200 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
              : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-200',
          )}
        >
          <History className="size-3.5" />
          {t('titleBar.history')}
        </Button>
      </div>

      <div className="flex-1 h-full" />

      <WindowControls onOpenSettings={onOpenSettings} />
    </div>
  );
};
