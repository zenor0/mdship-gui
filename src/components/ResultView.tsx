import React, { useState } from 'react';
import { ProjectFile } from '../shared/types';
import { FileExplorer } from './FileExplorer';
import { Previewer } from './Previewer';
import { Button } from './Button';
import { ChevronDown, Archive, FileType, RotateCcw, PackageCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';
import { Badge } from './ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './ui/resizable';
import { Separator } from './ui/separator';
import { Skeleton } from './ui/skeleton';

interface ResultViewProps {
  files: ProjectFile[];
  onNewProject: () => void;
  isLoading?: boolean;
}

export const ResultView: React.FC<ResultViewProps> = ({ files, onNewProject, isLoading }) => {
  const { t } = useTranslation();
  const [selectedFile, setSelectedFile] = useState<ProjectFile | null>(
    files[0]?.children?.find((f) => f.extension === 'pdf') || null,
  );

  // If loading, render skeleton
  if (isLoading) {
    return (
      <div className="flex flex-col h-full bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden animate-pulse">
        <div className="h-14 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-900"></div>
        <div className="flex flex-1 overflow-hidden">
          <div className="w-[280px] border-r border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 p-4 space-y-3">
            <Skeleton className="mb-4 h-4 w-1/2" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-4/5" />
          </div>
          <div className="flex-1 bg-white dark:bg-zinc-900 p-8 flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
              <Skeleton className="h-8 w-8 rounded-full" />
              <p className="text-zinc-500 font-medium">{t('resultView.buildingPackage')}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (files.length === 0) {
    return (
      <div className="flex h-full items-center justify-center rounded-lg border border-zinc-200 bg-white p-6 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <Empty className="max-w-md">
          <EmptyHeader>
            <EmptyMedia>
              <Archive className="h-5 w-5" />
            </EmptyMedia>
            <EmptyTitle>{t('resultView.packageReady')}</EmptyTitle>
            <EmptyDescription>{t('previewer.selectFromExplorer')}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      </div>
    );
  }

  // Calculate stats
  const fileCount = files[0]?.children?.length || 0;
  // Mock size calculation
  const totalSize = '4.2 MB';

  return (
    <div className="flex flex-col h-full bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden animate-in fade-in zoom-in-95 duration-300">
      {/* Result Toolbar */}
      <div className="h-14 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between px-4 bg-zinc-50/50 dark:bg-zinc-900">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-green-600 dark:text-green-500">
            <PackageCheck className="w-5 h-5" />
            <span className="font-semibold text-sm">{t('resultView.packageReady')}</span>
          </div>
          <Separator orientation="vertical" className="h-4" />
          <div className="flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
            <Badge variant="secondary">{t('resultView.filesCount', { count: fileCount })}</Badge>
            <Badge variant="outline">{totalSize}</Badge>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Convert Dropdown */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="gap-2">
                <FileType className="w-4 h-4" />
                {t('resultView.convert')}
                <ChevronDown className="w-3 h-3 text-zinc-400" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuLabel>{t('resultView.exportAs')}</DropdownMenuLabel>
              <DropdownMenuItem>{t('resultView.htmlBundle')}</DropdownMenuItem>
              <DropdownMenuItem>{t('resultView.epubEbook')}</DropdownMenuItem>
              <DropdownMenuItem>{t('resultView.docxDocument')}</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="justify-between">
                {t('resultView.latexSource')}
                <span className="text-[10px] bg-zinc-100 dark:bg-zinc-900 px-1 rounded border border-zinc-200 dark:border-zinc-600">
                  {t('resultView.raw')}
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button variant="primary" size="sm" className="gap-2">
            <Archive className="w-4 h-4" />
            {t('resultView.downloadZip')}
          </Button>

          <Separator orientation="vertical" className="mx-1 h-4" />

          <Button
            variant="ghost"
            size="sm"
            onClick={onNewProject}
            title={t('resultView.newProject')}
          >
            <RotateCcw className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Main Content Split Pane */}
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        <ResizablePanel defaultSize={30} minSize={20}>
          <FileExplorer
            files={files}
            selectedFileId={selectedFile?.id || null}
            onSelectFile={setSelectedFile}
          />
        </ResizablePanel>
        <ResizableHandle withHandle />
        <ResizablePanel defaultSize={70} minSize={30}>
          <Previewer file={selectedFile} />
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
};
