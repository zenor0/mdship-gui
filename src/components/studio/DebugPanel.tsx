import React, { useEffect, useState } from 'react';
import { FolderOpen, Settings2, Terminal, X } from 'lucide-react';
import { ViewMode } from '../../shared/types';
import { useTranslation } from 'react-i18next';
import { Button } from '../Button';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Switch } from '../ui/switch';
import {
  getAppLogDir,
  isDesktopRuntime,
  openMainDevtools,
  revealAppLogDir,
} from '../../infrastructure/runtime';

interface DebugPanelProps {
  isDebugOpen: boolean;
  setIsDebugOpen: (open: boolean) => void;
  viewMode: ViewMode;
  setViewMode: React.Dispatch<React.SetStateAction<ViewMode>>;
  isPacking: boolean;
  setIsPacking: React.Dispatch<React.SetStateAction<boolean>>;
  simulateSlow: boolean;
  setSimulateSlow: React.Dispatch<React.SetStateAction<boolean>>;
  setResources: (resources: any[]) => void;
  setMainFile: (file: File | null) => void;
}

export const DebugPanel: React.FC<DebugPanelProps> = ({
  isDebugOpen,
  setIsDebugOpen,
  viewMode,
  setViewMode,
  isPacking,
  setIsPacking,
  simulateSlow,
  setSimulateSlow,
  setResources,
  setMainFile,
}) => {
  const { t } = useTranslation();
  const desktopRuntime = isDesktopRuntime();
  const [appLogDir, setAppLogDir] = useState('');
  const [toolingMessage, setToolingMessage] = useState<string | null>(null);
  const [toolingError, setToolingError] = useState<string | null>(null);
  const [isOpeningDevtools, setIsOpeningDevtools] = useState(false);
  const [isOpeningLogDir, setIsOpeningLogDir] = useState(false);

  useEffect(() => {
    if (!desktopRuntime || !isDebugOpen) return;

    let active = true;
    void getAppLogDir()
      .then((path) => {
        if (!active) return;
        setAppLogDir(path);
      })
      .catch((error) => {
        if (!active) return;
        const message = error instanceof Error ? error.message : String(error);
        setToolingError(message || t('debug.logPathLoadFailed'));
      });

    return () => {
      active = false;
    };
  }, [desktopRuntime, isDebugOpen, t]);

  const handleOpenDevtools = async () => {
    setIsOpeningDevtools(true);
    setToolingMessage(null);
    setToolingError(null);

    try {
      await openMainDevtools();
      setToolingMessage(t('debug.devtoolsOpened'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setToolingError(message || t('debug.devtoolsUnavailable'));
    } finally {
      setIsOpeningDevtools(false);
    }
  };

  const handleOpenLogDir = async () => {
    setIsOpeningLogDir(true);
    setToolingMessage(null);
    setToolingError(null);

    try {
      const path = await revealAppLogDir();
      setAppLogDir(path);
      setToolingMessage(t('debug.logsOpened'));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setToolingError(message || t('debug.logPathLoadFailed'));
    } finally {
      setIsOpeningLogDir(false);
    }
  };

  return (
    <Popover open={isDebugOpen} onOpenChange={setIsDebugOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="icon"
          className="fixed bottom-4 right-4 z-50 rounded-full shadow-lg"
          title={t('debug.openPanel')}
        >
          <Settings2 className="w-4 h-4" />
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" side="top" sideOffset={12} className="w-72 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
            {t('debug.title')}
          </h3>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsDebugOpen(false)}
            className="h-6 w-6 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="w-3 h-3" />
          </Button>
        </div>

        <div className="space-y-3">
          <div className="space-y-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-600 dark:text-zinc-400">
                {t('debug.devtools')}
              </span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleOpenDevtools()}
                className="h-7 gap-1.5 px-2 text-[10px]"
                isLoading={isOpeningDevtools}
                disabled={!desktopRuntime}
              >
                {!isOpeningDevtools && <Terminal className="w-3 h-3" />}
                {t('debug.open')}
              </Button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.logs')}</span>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void handleOpenLogDir()}
                className="h-7 gap-1.5 px-2 text-[10px]"
                isLoading={isOpeningLogDir}
                disabled={!desktopRuntime}
              >
                {!isOpeningLogDir && <FolderOpen className="w-3 h-3" />}
                {t('debug.open')}
              </Button>
            </div>

            <div className="space-y-1">
              <p className="text-[10px] text-zinc-400">{t('debug.logPath')}</p>
              <p className="rounded-md bg-white px-2 py-1 font-mono text-[10px] leading-relaxed text-zinc-500 break-all dark:bg-zinc-950 dark:text-zinc-400">
                {desktopRuntime ? appLogDir || t('debug.loading') : t('debug.desktopOnly')}
              </p>
            </div>

            <p className="text-[10px] leading-relaxed text-zinc-400 dark:text-zinc-500">
              {t('debug.debugBuildHint')}
            </p>

            {toolingMessage && !toolingError && (
              <p className="text-[10px] text-emerald-600 dark:text-emerald-400">{toolingMessage}</p>
            )}
            {toolingError && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400">{toolingError}</p>
            )}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.viewMode')}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setViewMode((prev) => (prev === 'edit' ? 'preview' : 'edit'))}
              className="h-7 px-2 text-[10px]"
            >
              {viewMode}
            </Button>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              {t('debug.packingState')}
            </span>
            <Switch checked={isPacking} onCheckedChange={(checked) => setIsPacking(checked)} />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              {t('debug.simulateSlow')}
            </span>
            <Switch
              checked={simulateSlow}
              onCheckedChange={(checked) => setSimulateSlow(checked)}
            />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">
              {t('debug.mockResources')}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setResources([
                  {
                    path: 'images/logo.png',
                    isMissing: true,
                    ignored: false,
                    lineIndex: 0,
                    matchText: '![logo](images/logo.png)',
                  },
                  {
                    path: 'styles/main.css',
                    isMissing: false,
                    ignored: false,
                    lineIndex: 5,
                    matchText: '<link href="styles/main.css">',
                  },
                ]);
              }}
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
              onClick={() => {
                const file = new File(['# Hello World'], 'README.md', { type: 'text/markdown' });
                setMainFile(file);
              }}
              className="h-7 px-2 text-[10px]"
            >
              {t('debug.setFile')}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};
