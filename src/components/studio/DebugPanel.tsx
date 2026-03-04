import React from 'react';
import { Settings2, X } from 'lucide-react';
import { ViewMode } from '../../shared/types';
import { useTranslation } from 'react-i18next';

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

  if (!isDebugOpen) {
    return (
      <button 
        onClick={() => setIsDebugOpen(true)}
        className="fixed bottom-4 right-4 z-50 bg-zinc-900 text-white p-2 rounded-full shadow-lg hover:bg-zinc-800 transition-colors"
        title={t('debug.openPanel')}
      >
        <Settings2 className="w-4 h-4" />
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-lg shadow-xl p-4 w-64 space-y-4">
      <div className="flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800 pb-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">{t('debug.title')}</h3>
        <button onClick={() => setIsDebugOpen(false)} className="text-zinc-400 hover:text-zinc-600">
          <X className="w-3 h-3" />
        </button>
      </div>
      
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.viewMode')}</span>
          <button 
            onClick={() => setViewMode(prev => prev === 'edit' ? 'preview' : 'edit')}
            className="text-[10px] bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700"
          >
            {viewMode}
          </button>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.packingState')}</span>
          <button 
            onClick={() => setIsPacking(prev => !prev)}
            className={`text-[10px] px-2 py-1 rounded ${isPacking ? 'bg-indigo-100 text-indigo-600' : 'bg-zinc-100 text-zinc-600'}`}
          >
            {isPacking ? t('debug.on') : t('debug.off')}
          </button>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.simulateSlow')}</span>
          <button 
            onClick={() => setSimulateSlow(prev => !prev)}
            className={`text-[10px] px-2 py-1 rounded ${simulateSlow ? 'bg-amber-100 text-amber-600' : 'bg-zinc-100 text-zinc-600'}`}
          >
            {simulateSlow ? t('debug.on') : t('debug.off')}
          </button>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.mockResources')}</span>
          <button 
            onClick={() => {
              setResources([
                { path: 'images/logo.png', isMissing: true, ignored: false, lineIndex: 0, matchText: '![logo](images/logo.png)' },
                { path: 'styles/main.css', isMissing: false, ignored: false, lineIndex: 5, matchText: '<link href="styles/main.css">' }
              ]);
            }}
            className="text-[10px] bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700"
          >
            {t('debug.load')}
          </button>
        </div>
        
         <div className="flex items-center justify-between">
          <span className="text-xs text-zinc-600 dark:text-zinc-400">{t('debug.mockFile')}</span>
          <button 
            onClick={() => {
              const file = new File(["# Hello World"], "README.md", { type: "text/markdown" });
              setMainFile(file);
            }}
            className="text-[10px] bg-zinc-100 dark:bg-zinc-800 px-2 py-1 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700"
          >
            {t('debug.setFile')}
          </button>
        </div>
      </div>
    </div>
  );
};
