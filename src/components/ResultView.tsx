import React, { useState } from 'react';
import { ProjectFile } from '../shared/types';
import { FileExplorer } from './FileExplorer';
import { Previewer } from './Previewer';
import { ResizablePanel } from './ResizablePanel';
import { Button } from './Button';
import { Download, ChevronDown, Archive, FileType, RotateCcw, PackageCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface ResultViewProps {
  files: ProjectFile[];
  onNewProject: () => void;
  isLoading?: boolean;
}

export const ResultView: React.FC<ResultViewProps> = ({ files, onNewProject, isLoading }) => {
  const { t } = useTranslation();
  const [selectedFile, setSelectedFile] = useState<ProjectFile | null>(
    files[0]?.children?.find(f => f.extension === 'pdf') || null
  );
  const [isConvertOpen, setIsConvertOpen] = useState(false);

  // If loading, render skeleton
  if (isLoading) {
    return (
        <div className="flex flex-col h-full bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden animate-pulse">
            <div className="h-14 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900"></div>
            <div className="flex flex-1 overflow-hidden">
                <div className="w-[280px] border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-4 space-y-3">
                     <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-1/2 mb-4"></div>
                     <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-full"></div>
                     <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-3/4"></div>
                     <div className="h-4 bg-zinc-200 dark:bg-zinc-800 rounded w-4/5"></div>
                </div>
                <div className="flex-1 bg-white dark:bg-zinc-900 p-8 flex items-center justify-center">
                    <div className="flex flex-col items-center gap-4">
                        <div className="w-8 h-8 border-2 border-zinc-900 dark:border-zinc-100 border-t-transparent rounded-full animate-spin"></div>
                        <p className="text-zinc-500 font-medium">{t('resultView.buildingPackage')}</p>
                    </div>
                </div>
            </div>
        </div>
    );
  }

  // Calculate stats
  const fileCount = files[0]?.children?.length || 0;
  // Mock size calculation
  const totalSize = "4.2 MB"; 

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden animate-in fade-in zoom-in-95 duration-300">
      
      {/* Result Toolbar */}
      <div className="h-14 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between px-4 bg-zinc-50/50 dark:bg-zinc-900">
        <div className="flex items-center gap-4">
           <div className="flex items-center gap-2 text-green-600 dark:text-green-500">
              <PackageCheck className="w-5 h-5" />
              <span className="font-semibold text-sm">{t('resultView.packageReady')}</span>
           </div>
           <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700"></div>
           <div className="text-xs text-zinc-500 dark:text-zinc-400 flex gap-3">
              <span>{t('resultView.filesCount', { count: fileCount })}</span>
              <span>{totalSize}</span>
           </div>
        </div>

        <div className="flex items-center gap-2">
           {/* Convert Dropdown */}
           <div className="relative">
              <Button 
                variant="outline" 
                size="sm" 
                className="gap-2"
                onClick={() => setIsConvertOpen(!isConvertOpen)}
              >
                <FileType className="w-4 h-4" />
                {t('resultView.convert')}
                <ChevronDown className="w-3 h-3 text-zinc-400" />
              </Button>
              
              {isConvertOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setIsConvertOpen(false)}></div>
                  <div className="absolute top-full right-0 mt-2 w-48 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md shadow-xl z-20 py-1">
                     <div className="px-3 py-2 text-xs font-semibold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider">{t('resultView.exportAs')}</div>
                     <button className="w-full text-left px-4 py-2 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700">{t('resultView.htmlBundle')}</button>
                     <button className="w-full text-left px-4 py-2 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700">{t('resultView.epubEbook')}</button>
                     <button className="w-full text-left px-4 py-2 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700">{t('resultView.docxDocument')}</button>
                     <div className="h-px bg-zinc-100 dark:bg-zinc-700 my-1"></div>
                     <button className="w-full text-left px-4 py-2 text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 flex justify-between">
                        {t('resultView.latexSource')} <span className="text-xs bg-zinc-100 dark:bg-zinc-900 px-1 rounded border border-zinc-200 dark:border-zinc-600">{t('resultView.raw')}</span>
                     </button>
                  </div>
                </>
              )}
           </div>

           <Button variant="primary" size="sm" className="gap-2">
              <Archive className="w-4 h-4" />
              {t('resultView.downloadZip')}
           </Button>

           <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-700 mx-1"></div>

           <Button variant="ghost" size="sm" onClick={onNewProject} title={t('resultView.newProject')}>
              <RotateCcw className="w-4 h-4" />
           </Button>
        </div>
      </div>

      {/* Main Content Split Pane */}
      <ResizablePanel
        left={
           <FileExplorer 
              files={files} 
              selectedFileId={selectedFile?.id || null} 
              onSelectFile={setSelectedFile} 
           />
        }
        right={
           <Previewer file={selectedFile} />
        }
      />
    </div>
  );
};
