import React from 'react';
import { motion } from 'motion/react';
import { Package } from 'lucide-react';
import { FileExplorer } from '../FileExplorer';
import { ProjectFile } from '../../shared/types';
import { useTranslation } from 'react-i18next';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty';
import { cn } from '../../lib/utils';

interface ArtifactsPanelProps {
  projectFiles: ProjectFile[];
  selectedResultFile: ProjectFile | null;
  workspaceDir: string | null;
  setSelectedResultFile: (file: ProjectFile | null) => void;
  showLoading: boolean;
  isActive: boolean;
}

export const ArtifactsPanel: React.FC<ArtifactsPanelProps> = ({
  projectFiles,
  selectedResultFile,
  workspaceDir,
  setSelectedResultFile,
  showLoading,
  isActive,
}) => {
  const { t } = useTranslation();

  return (
    <div
      className={cn(
        'absolute inset-0 flex h-full w-full flex-col overflow-hidden bg-zinc-50/50 text-zinc-900 dark:bg-zinc-900 dark:text-white',
        isActive ? 'pointer-events-auto' : 'pointer-events-none',
      )}
      aria-hidden={!isActive}
      style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)' }}
    >
      <motion.div
        className="flex-1 flex flex-col overflow-hidden w-full h-full"
        animate={{
          filter: showLoading ? 'blur(8px)' : 'blur(0px)',
        }}
        transition={{ duration: 0.4 }}
      >
        <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2 bg-white dark:bg-zinc-900">
          <Package className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
          <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
            {t('artifacts.title')}
          </span>
        </div>
        <div className="min-h-0 flex-1">
          {projectFiles.length > 0 ? (
            <FileExplorer
              files={projectFiles}
              selectedFileId={selectedResultFile?.id || null}
              workspaceDir={workspaceDir}
              onSelectFile={setSelectedResultFile}
            />
          ) : (
            <div className="flex h-full items-center p-4">
              <Empty className="w-full border-none bg-transparent">
                <EmptyHeader>
                  <EmptyMedia>
                    <Package className="h-5 w-5" />
                  </EmptyMedia>
                  <EmptyTitle>{t('artifacts.title')}</EmptyTitle>
                  <EmptyDescription>{t('artifactPreview.selectFromPanel')}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            </div>
          )}
        </div>
      </motion.div>
    </div>
  );
};
