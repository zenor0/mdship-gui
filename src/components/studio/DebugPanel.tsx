import React from 'react';
import { Settings2, X } from 'lucide-react';
import { ViewMode } from '../../shared/types';
import { useTranslation } from 'react-i18next';
import { Button } from '../Button';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { Switch } from '../ui/switch';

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
  setMainFile
}) => {
  const { t } = useTranslation();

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
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">{t('debug.title')}</h3>
          <Button variant="ghost" size="icon" onClick={() => setIsDebugOpen(false)} className="h-6 w-6 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200">
            <X className="w-3 h-3" />
          </Button>
        </div>

        <div className="space-y-3">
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
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.packingState')}</span>
            <Switch checked={isPacking} onCheckedChange={(checked) => setIsPacking(checked)} />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.simulateSlow')}</span>
            <Switch checked={simulateSlow} onCheckedChange={(checked) => setSimulateSlow(checked)} />
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.mockResources')}</span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setResources([
                  { path: 'images/logo.png', isMissing: true, ignored: false, lineIndex: 0, matchText: '![logo](images/logo.png)' },
                  { path: 'styles/main.css', isMissing: false, ignored: false, lineIndex: 5, matchText: '<link href=\"styles/main.css\">' },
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
