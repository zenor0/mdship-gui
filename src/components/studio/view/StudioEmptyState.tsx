import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { cn } from '../../../lib/utils';
import { UploadZone } from '../UploadZone';

interface StudioEmptyStateProps {
  desktopRuntime: boolean;
  isHomeDragging: boolean;
  onDragEnter: React.DragEventHandler<HTMLDivElement>;
  onDragOver: React.DragEventHandler<HTMLDivElement>;
  onDragLeave: React.DragEventHandler<HTMLDivElement>;
  onDrop: React.DragEventHandler<HTMLDivElement>;
  onMainFileSelect: (file: File) => void;
  onMainFileSelectNative?: () => Promise<void> | void;
}

export const StudioEmptyState: React.FC<StudioEmptyStateProps> = ({
  desktopRuntime,
  isHomeDragging,
  onDragEnter,
  onDragOver,
  onDragLeave,
  onDrop,
  onMainFileSelect,
  onMainFileSelectNative,
}) => {
  const { t } = useTranslation();

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95, filter: 'blur(10px)' }}
      transition={{ duration: 0.3 }}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={cn(
        'relative flex-1 overflow-hidden p-8',
        isHomeDragging && 'bg-zinc-100/80 dark:bg-zinc-900/70',
      )}
    >
      <AnimatePresence>
        {isHomeDragging ? (
          <motion.div
            key="upload-drop-overlay"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-none absolute inset-6 z-10 flex items-center justify-center rounded-[2rem] border-2 border-dashed border-zinc-400 bg-white/80 backdrop-blur-sm dark:border-zinc-600 dark:bg-zinc-950/80"
          >
            <div className="max-w-sm px-6 text-center">
              <p className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                {t('studio.pageDropTitle')}
              </p>
              <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                {t('studio.pageDropHint')}
              </p>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="flex h-full w-full items-center justify-center">
        <div className="flex w-full max-w-md flex-col gap-8">
          <div className="flex flex-col gap-2 text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              {t('studio.importProject')}
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-400">{t('studio.uploadPrompt')}</p>
          </div>

          <UploadZone
            mainFile={null}
            onMainFileSelect={onMainFileSelect}
            onMainFileSelectNative={desktopRuntime ? onMainFileSelectNative : undefined}
            assets={[]}
            onAssetsSelect={() => {}}
            onAssetRemove={() => {}}
            hideAssets
          />
        </div>
      </div>
    </motion.div>
  );
};
