import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { FileCode, Image as ImageIcon, RefreshCw, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  AssetSelectionInput,
  ConvertTarget,
  FileAsset,
  ProjectFile,
  ResourceItem,
  ViewMode,
} from '../../../shared/types';
import { FilePreview } from '../../FilePreview';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../../ui/resizable';
import { ArtifactsPanel } from '../ArtifactsPanel';
import { ConfigurationPanel } from '../ConfigurationPanel';
import { Toolbar } from '../Toolbar';

interface StudioWorkspaceProps {
  desktopRuntime: boolean;
  projectName: string;
  onProjectNameChange: (name: string) => void;
  isEditingName: boolean;
  onEditingNameChange: (editing: boolean) => void;
  viewMode: ViewMode;
  onReset: () => void;
  onViewSwitch: (mode: ViewMode) => void;
  isPacking: boolean;
  mainFile: File;
  resources: ResourceItem[];
  isConverting: boolean;
  onConvert: () => void;
  isConvertMenuOpen: boolean;
  onConvertMenuOpenChange: (open: boolean) => void;
  convertTarget: ConvertTarget;
  onConvertTargetChange: (value: ConvertTarget) => void;
  profiles: string[];
  selectedProfile: string;
  onProfileChange: (value: string) => void;
  outputFileName: string;
  onOutputFileNameChange: (value: string) => void;
  exportWithDialog: boolean;
  onExportWithDialogChange: (value: boolean) => void;
  bibFile: File | null;
  onBibFileChange: (file: File | null) => void;
  bibInputRef: React.RefObject<HTMLInputElement>;
  selectedResourcePath: string | null;
  onSelectResource: (resource: ResourceItem) => void;
  assets: FileAsset[];
  onAssetsSelect: (inputs: AssetSelectionInput[]) => void;
  onPickAssetFolderNative?: () => Promise<void> | void;
  onAssetRemove: (id: string) => void;
  onAssetsChange: (assets: FileAsset[]) => void;
  onTriggerReplace: (path: string) => void;
  onIgnoreResource: (path: string, ignored: boolean) => void;
  showLoading: boolean;
  statusMessage: string;
  projectFiles: ProjectFile[];
  selectedResultFile: ProjectFile | null;
  onSelectResultFile: (file: ProjectFile | null) => void;
  workspaceDir: string | null;
  sourcePreviewFile: ProjectFile | null;
  highlightedSourceLineNumbers: number[];
  activePreviewLineNumber: number | null;
}

const StudioLoadingOverlay: React.FC<{
  showLoading: boolean;
  isConverting: boolean;
  statusMessage: string;
}> = ({ showLoading, isConverting, statusMessage }) => {
  const { t } = useTranslation();

  return (
    <AnimatePresence>
      {showLoading ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.9 }}
          transition={{ duration: 0.3 }}
          className="pointer-events-none absolute inset-0 z-50 flex items-center justify-center"
        >
          <div className="flex min-w-[170px] flex-col items-center gap-4 rounded-2xl border border-white/20 bg-white/10 p-6 shadow-2xl backdrop-blur-md dark:border-white/10 dark:bg-black/40">
            <div className="relative">
              <div className="absolute inset-0 animate-pulse bg-indigo-500 opacity-20 blur-xl" />
              <RefreshCw className="relative z-10 h-8 w-8 animate-spin text-indigo-500 dark:text-indigo-400" />
            </div>
            <div className="text-center">
              <span className="block text-sm font-semibold text-zinc-900 dark:text-white">
                {isConverting ? t('studio.converting') : t('studio.packing')}
              </span>
              <span className="mt-1 block text-[10px] text-zinc-500 dark:text-zinc-400">
                {statusMessage || t('studio.runningMdship')}
              </span>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
};

export const StudioWorkspace: React.FC<StudioWorkspaceProps> = ({
  desktopRuntime,
  projectName,
  onProjectNameChange,
  isEditingName,
  onEditingNameChange,
  viewMode,
  onReset,
  onViewSwitch,
  isPacking,
  mainFile,
  resources,
  isConverting,
  onConvert,
  isConvertMenuOpen,
  onConvertMenuOpenChange,
  convertTarget,
  onConvertTargetChange,
  profiles,
  selectedProfile,
  onProfileChange,
  outputFileName,
  onOutputFileNameChange,
  exportWithDialog,
  onExportWithDialogChange,
  bibFile,
  onBibFileChange,
  bibInputRef,
  selectedResourcePath,
  onSelectResource,
  assets,
  onAssetsSelect,
  onPickAssetFolderNative,
  onAssetRemove,
  onAssetsChange,
  onTriggerReplace,
  onIgnoreResource,
  showLoading,
  statusMessage,
  projectFiles,
  selectedResultFile,
  onSelectResultFile,
  workspaceDir,
  sourcePreviewFile,
  highlightedSourceLineNumbers,
  activePreviewLineNumber,
}) => {
  const { t } = useTranslation();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.4, delay: 0.1 }}
      className="flex h-full flex-1 flex-col"
    >
      <Toolbar
        projectName={projectName}
        setProjectName={onProjectNameChange}
        isEditingName={isEditingName}
        setIsEditingName={onEditingNameChange}
        viewMode={viewMode}
        handleReset={onReset}
        handleViewSwitch={onViewSwitch}
        isPacking={isPacking}
        mainFile={mainFile}
        resources={resources}
        isConverting={isConverting}
        handleConvert={onConvert}
        isConvertMenuOpen={isConvertMenuOpen}
        setIsConvertMenuOpen={onConvertMenuOpenChange}
        convertTarget={convertTarget}
        onConvertTargetChange={onConvertTargetChange}
        profiles={profiles}
        selectedProfile={selectedProfile}
        onProfileChange={onProfileChange}
        outputFileName={outputFileName}
        onOutputFileNameChange={onOutputFileNameChange}
        exportWithDialog={exportWithDialog}
        onExportWithDialogChange={onExportWithDialogChange}
      />

      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1">
        <ResizablePanel
          defaultSize="32%"
          minSize="24%"
          className="min-h-0 min-w-0 bg-zinc-50/50 dark:bg-zinc-900/50"
        >
          <div className="relative flex h-full flex-col" style={{ perspective: '1200px' }}>
            <motion.div
              className="relative h-full w-full"
              animate={{
                scale: showLoading ? 0.85 : 1,
                borderRadius: showLoading ? 16 : 0,
                rotateY: viewMode === 'preview' ? 180 : 0,
                borderWidth: showLoading ? 1 : 0,
                borderColor: showLoading ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0)',
                boxShadow: showLoading ? '0 25px 50px -12px rgba(0, 0, 0, 0.25)' : 'none',
              }}
              transition={{
                rotateY: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
                scale: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
                borderRadius: { duration: 0.4 },
                borderWidth: { duration: 0.4 },
                borderColor: { duration: 0.4 },
                boxShadow: { duration: 0.4 },
              }}
              style={{ transformStyle: 'preserve-3d' }}
            >
              <ConfigurationPanel
                bibFile={bibFile}
                setBibFile={onBibFileChange}
                bibInputRef={bibInputRef}
                isActive={viewMode === 'edit'}
                resources={resources}
                selectedResourcePath={selectedResourcePath}
                handleSelectResource={onSelectResource}
                assets={assets}
                handleAssetSelect={onAssetsSelect}
                onFolderSelectNative={desktopRuntime ? onPickAssetFolderNative : undefined}
                handleAssetRemove={onAssetRemove}
                setAssets={onAssetsChange}
                triggerReplace={onTriggerReplace}
                handleIgnoreResource={onIgnoreResource}
                showLoading={showLoading}
              />

              <ArtifactsPanel
                projectFiles={projectFiles}
                selectedResultFile={selectedResultFile}
                workspaceDir={workspaceDir}
                setSelectedResultFile={onSelectResultFile}
                showLoading={showLoading}
                isActive={viewMode === 'preview'}
              />
            </motion.div>

            <StudioLoadingOverlay
              showLoading={showLoading}
              isConverting={isConverting}
              statusMessage={statusMessage}
            />
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        <ResizablePanel
          defaultSize="68%"
          minSize="32%"
          className="min-h-0 min-w-0 bg-white dark:bg-zinc-950"
        >
          <div className="flex h-full min-w-0 flex-col bg-white dark:bg-zinc-950">
            <div className="flex h-10 items-center justify-between border-b border-zinc-100 bg-zinc-50/30 px-4 dark:border-zinc-800 dark:bg-zinc-900/30">
              <div className="flex items-center gap-2">
                {viewMode === 'edit' ? (
                  <>
                    <Search className="h-3.5 w-3.5 text-zinc-400" />
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      {t('studio.sourcePreview')}
                    </span>
                  </>
                ) : (
                  <>
                    <FileCode className="h-3.5 w-3.5 text-zinc-400" />
                    <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      {selectedResultFile ? selectedResultFile.name : t('studio.outputPreview')}
                    </span>
                  </>
                )}
              </div>
              {viewMode === 'edit' && selectedResourcePath ? (
                <span className="flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] text-indigo-500 dark:bg-indigo-900/20">
                  <ImageIcon className="h-3 w-3" />
                  {t('studio.highlightingSelection')}
                </span>
              ) : null}
            </div>

            <div className="relative flex-1 overflow-hidden">
              {viewMode === 'edit' ? (
                <FilePreview
                  file={sourcePreviewFile}
                  highlightedLineNumbers={highlightedSourceLineNumbers}
                  activeLineNumber={activePreviewLineNumber}
                  scrollToLineNumber={activePreviewLineNumber}
                />
              ) : (
                <FilePreview file={selectedResultFile} workspaceDir={workspaceDir} />
              )}
            </div>
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </motion.div>
  );
};
