import React from 'react';
import { FolderOpen, Terminal, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../lib/utils';
import { ViewMode } from '../../shared/types';
import { Button } from '../Button';
import { Switch } from '../ui/switch';

interface DebugPanelContentProps {
  desktopRuntime: boolean;
  appLogDir: string;
  toolingMessage: string | null;
  toolingError: string | null;
  isOpeningDevtools: boolean;
  isOpeningLogDir: boolean;
  onOpenDevtools: () => void;
  onOpenLogDir: () => void;
  viewMode: ViewMode;
  isPacking: boolean;
  simulateSlow: boolean;
  onToggleViewMode: () => void;
  onSetPacking: (value: boolean) => void;
  onSetSimulateSlow: (value: boolean) => void;
  onLoadMockResources: () => void;
  onSetMockFile: () => void;
  onClose?: () => void;
  className?: string;
}

export const DebugPanelContent: React.FC<DebugPanelContentProps> = ({
  desktopRuntime,
  appLogDir,
  toolingMessage,
  toolingError,
  isOpeningDevtools,
  isOpeningLogDir,
  onOpenDevtools,
  onOpenLogDir,
  viewMode,
  isPacking,
  simulateSlow,
  onToggleViewMode,
  onSetPacking,
  onSetSimulateSlow,
  onLoadMockResources,
  onSetMockFile,
  onClose,
  className,
}) => {
  const { t } = useTranslation();

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex items-center justify-between border-b border-zinc-100 pb-2 dark:border-zinc-800">
        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
          {t('debug.title')}
        </h3>
        {onClose ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="h-6 w-6 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="h-3 w-3" />
          </Button>
        ) : null}
      </div>

      <div className="space-y-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.devtools')}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenDevtools}
            className="h-7 gap-1.5 px-2 text-[10px]"
            isLoading={isOpeningDevtools}
            disabled={!desktopRuntime}
          >
            {!isOpeningDevtools && <Terminal className="h-3 w-3" />}
            {t('debug.open')}
          </Button>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.logs')}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={onOpenLogDir}
            className="h-7 gap-1.5 px-2 text-[10px]"
            isLoading={isOpeningLogDir}
            disabled={!desktopRuntime}
          >
            {!isOpeningLogDir && <FolderOpen className="h-3 w-3" />}
            {t('debug.open')}
          </Button>
        </div>

        <div className="space-y-1">
          <p className="text-[10px] text-zinc-400">{t('debug.logPath')}</p>
          <p className="break-all rounded-md bg-white px-2 py-1 font-mono text-[10px] leading-relaxed text-zinc-500 dark:bg-zinc-950 dark:text-zinc-400">
            {desktopRuntime ? appLogDir || t('debug.loading') : t('debug.desktopOnly')}
          </p>
        </div>

        <p className="text-[10px] leading-relaxed text-zinc-400 dark:text-zinc-500">
          {t('debug.debugBuildHint')}
        </p>

        {toolingMessage && !toolingError ? (
          <p className="text-[10px] text-emerald-600 dark:text-emerald-400">{toolingMessage}</p>
        ) : null}
        {toolingError ? (
          <p className="text-[10px] text-amber-600 dark:text-amber-400">{toolingError}</p>
        ) : null}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.viewMode')}</span>
        <Button
          variant="secondary"
          size="sm"
          onClick={onToggleViewMode}
          className="h-7 px-2 text-[10px]"
        >
          {viewMode}
        </Button>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.packingState')}</span>
        <Switch checked={isPacking} onCheckedChange={onSetPacking} />
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.simulateSlow')}</span>
        <Switch checked={simulateSlow} onCheckedChange={onSetSimulateSlow} />
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.mockResources')}</span>
        <Button
          variant="secondary"
          size="sm"
          onClick={onLoadMockResources}
          className="h-7 px-2 text-[10px]"
        >
          {t('debug.load')}
        </Button>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.mockFile')}</span>
        <Button
          variant="secondary"
          size="sm"
          onClick={onSetMockFile}
          className="h-7 px-2 text-[10px]"
        >
          {t('debug.setFile')}
        </Button>
      </div>
    </div>
  );
};
