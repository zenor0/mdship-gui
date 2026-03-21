import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { FileAsset, ResourceItem, ProjectFile } from '../shared/types';
import { UploadZone } from './UploadZone';
import { isDesktopRuntime } from '../infrastructure/runtime';
import { FileCode, Image as ImageIcon, RefreshCw, Search } from 'lucide-react';
import { DebugPanel } from './studio/DebugPanel';
import { ConfigurationPanel } from './studio/ConfigurationPanel';
import { ArtifactsPanel } from './studio/ArtifactsPanel';
import { FilePreview } from './FilePreview';
import { Toolbar } from './studio/Toolbar';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useStudioWorkflow } from './studio/useStudioWorkflow';
import { useDialog } from './DialogProvider';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from './ui/resizable';
import { cn } from '../lib/utils';
import { findMarkdownFile, getDraggedFiles, hasDraggedFiles } from './upload-files';
import { DesktopConfig } from '../shared/desktop-settings';

interface StudioViewProps {
  onShip: () => void;
  desktopConfig: DesktopConfig;
  homeNavigationVersion?: number;
  historyWorkspacePath?: string | null;
  historyWorkspaceVersion?: number;
  onProjectActivityChange?: (active: boolean) => void;
  onWorkspaceDirChange?: (workspaceDir: string | null) => void;
}

export const StudioView: React.FC<StudioViewProps> = ({
  desktopConfig,
  homeNavigationVersion = 0,
  historyWorkspacePath = null,
  historyWorkspaceVersion = 0,
  onProjectActivityChange,
  onWorkspaceDirChange,
}) => {
  const { t } = useTranslation();
  const { showConfirm } = useDialog();
  const getResourceLineIndexes = useCallback(
    (resource: ResourceItem): number[] =>
      resource.occurrences && resource.occurrences.length > 0
        ? resource.occurrences.map((occurrence) => occurrence.lineIndex)
        : resource.lineIndex >= 0
          ? [resource.lineIndex]
          : [],
    [],
  );
  const desktopRuntime = isDesktopRuntime();
  const {
    mainFile,
    mdContent,
    assets,
    resources,
    selectedResourcePath,
    viewMode,
    projectName,
    isPacking,
    isConverting,
    projectFiles,
    selectedResultFile,
    bibFile,
    convertTarget,
    selectedProfile,
    profiles,
    outputFileName,
    exportWithDialog,
    simulateSlow,
    statusMessage,
    lastError,
    workspaceDir,
    showLoading,
    setViewMode,
    setIsPacking,
    setSimulateSlow,
    setResources,
    setProjectName,
    setConvertTarget,
    setSelectedProfile,
    setOutputFileName,
    setExportWithDialog,
    setSelectedResultFile,
    setBibFile,
    setAssets,
    setSelectedResourcePath,
    handleMainFileChange,
    handlePickMainFileNative,
    handleAssetSelect,
    handlePickAssetFolderNative,
    handleAssetRemove,
    handleReplaceResource,
    handleIgnoreResource,
    handleLoadWorkspaceHistory,
    handleConvert,
    handleViewSwitch,
    handleReset,
  } = useStudioWorkflow({ desktopConfig, t, showConfirm });

  const lastHomeNavigationVersionRef = useRef(homeNavigationVersion);
  const lastHistoryWorkspaceVersionRef = useRef(historyWorkspaceVersion);
  const lastStatusToastRef = useRef('');
  const lastErrorToastRef = useRef('');

  const [isEditingName, setIsEditingName] = useState(false);
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [isConvertMenuOpen, setIsConvertMenuOpen] = useState(false);
  const [activePreviewLineNumber, setActivePreviewLineNumber] = useState<number | null>(null);
  const [isHomeDragging, setIsHomeDragging] = useState(false);

  const bibInputRef = useRef<HTMLInputElement>(null);
  const [replacingPath, setReplacingPath] = useState<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const homeDragDepthRef = useRef(0);
  const quietStatusMessages = useMemo(
    () =>
      new Set([
        t('studio.status.checkingRuntime'),
        t('studio.status.runtimePassed'),
        t('studio.status.runtimeMissingDeps'),
        t('studio.status.preparingWorkspace'),
        t('studio.status.runningPack'),
        t('studio.status.runningConvert'),
        t('studio.status.exportingFile'),
        t('studio.status.exportingPackagedFolder'),
      ]),
    [t],
  );

  useEffect(() => {
    if (!desktopConfig.general.enableDebugPanel) {
      setIsDebugOpen(false);
    }
  }, [desktopConfig.general.enableDebugPanel]);

  useEffect(() => {
    const hasProjectInProgress = Boolean(
      mainFile ||
      bibFile ||
      workspaceDir ||
      mdContent.trim() ||
      assets.length > 0 ||
      resources.length > 0 ||
      projectFiles.length > 0,
    );
    onProjectActivityChange?.(hasProjectInProgress);
  }, [
    assets.length,
    bibFile,
    mainFile,
    mdContent,
    onProjectActivityChange,
    projectFiles.length,
    resources.length,
    workspaceDir,
  ]);

  useEffect(() => {
    onWorkspaceDirChange?.(workspaceDir);
  }, [onWorkspaceDirChange, workspaceDir]);

  useEffect(() => {
    if (homeNavigationVersion === lastHomeNavigationVersionRef.current) {
      return;
    }
    lastHomeNavigationVersionRef.current = homeNavigationVersion;
    handleReset();
  }, [handleReset, homeNavigationVersion]);

  useEffect(() => {
    if (historyWorkspaceVersion === lastHistoryWorkspaceVersionRef.current) {
      return;
    }
    lastHistoryWorkspaceVersionRef.current = historyWorkspaceVersion;
    if (!historyWorkspacePath) {
      return;
    }

    void handleLoadWorkspaceHistory(historyWorkspacePath).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      toast.error(t('dialog.warning'), {
        description: message || historyWorkspacePath,
        duration: 8000,
      });
    });
  }, [handleLoadWorkspaceHistory, historyWorkspacePath, historyWorkspaceVersion, t]);

  useEffect(() => {
    if (mainFile) {
      homeDragDepthRef.current = 0;
      setIsHomeDragging(false);
      return;
    }
    lastStatusToastRef.current = '';
    lastErrorToastRef.current = '';
  }, [mainFile]);

  useEffect(() => {
    if (selectedResourcePath) {
      return;
    }
    setActivePreviewLineNumber(null);
  }, [selectedResourcePath]);

  useEffect(() => {
    if (!mainFile || !lastError || lastError === lastErrorToastRef.current) {
      return;
    }
    lastErrorToastRef.current = lastError;
    toast.error(t('dialog.warning'), {
      description: lastError,
      duration: 8000,
    });
  }, [lastError, mainFile, t]);

  useEffect(() => {
    if (
      !mainFile ||
      !statusMessage ||
      showLoading ||
      Boolean(lastError) ||
      quietStatusMessages.has(statusMessage) ||
      statusMessage === lastStatusToastRef.current
    ) {
      return;
    }
    lastStatusToastRef.current = statusMessage;
    toast.success(statusMessage, {
      duration: 4000,
    });
  }, [lastError, mainFile, quietStatusMessages, showLoading, statusMessage]);

  const triggerReplace = useCallback((path: string) => {
    setReplacingPath(path);
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  }, []);

  const handleFileReplace = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file || !replacingPath) return;

      const nextAsset: FileAsset = {
        id: Math.random().toString(36).slice(2, 11),
        name: file.name,
        size: file.size,
        type: file.type,
        kind: 'file',
        file,
      };

      setAssets((previous) => [...previous, nextAsset]);
      handleReplaceResource(replacingPath, nextAsset.id);
      setReplacingPath(null);
    },
    [handleReplaceResource, replacingPath, setAssets],
  );

  const handleSelectResource = useCallback(
    (resource: ResourceItem) => {
      setSelectedResourcePath(resource.path);
      const [primaryLineIndex] = getResourceLineIndexes(resource);
      setActivePreviewLineNumber(
        typeof primaryLineIndex === 'number' ? primaryLineIndex + 1 : null,
      );
    },
    [getResourceLineIndexes, setSelectedResourcePath],
  );

  const resetHomeDragState = useCallback(() => {
    homeDragDepthRef.current = 0;
    setIsHomeDragging(false);
  }, []);

  const handleHomeDragEnter = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      if (mainFile || !hasDraggedFiles(event.dataTransfer)) {
        return;
      }
      event.preventDefault();
      homeDragDepthRef.current += 1;
      setIsHomeDragging(true);
    },
    [mainFile],
  );

  const handleHomeDragOver = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      if (mainFile || !hasDraggedFiles(event.dataTransfer)) {
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      if (!isHomeDragging) {
        setIsHomeDragging(true);
      }
    },
    [isHomeDragging, mainFile],
  );

  const handleHomeDragLeave = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      if (mainFile || !hasDraggedFiles(event.dataTransfer)) {
        return;
      }
      event.preventDefault();
      homeDragDepthRef.current = Math.max(0, homeDragDepthRef.current - 1);
      if (homeDragDepthRef.current === 0) {
        setIsHomeDragging(false);
      }
    },
    [mainFile],
  );

  const handleHomeDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      const alreadyHandled = event.isDefaultPrevented();
      if (mainFile || !hasDraggedFiles(event.dataTransfer)) {
        resetHomeDragState();
        return;
      }
      event.preventDefault();
      resetHomeDragState();
      if (alreadyHandled) {
        return;
      }
      const markdownFile = findMarkdownFile(getDraggedFiles(event.dataTransfer));
      if (markdownFile) {
        handleMainFileChange(markdownFile);
      }
    },
    [handleMainFileChange, mainFile, resetHomeDragState],
  );

  const handleBibSelect = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) setBibFile(file);
    },
    [setBibFile],
  );

  const sourcePreviewFile = useMemo<ProjectFile | null>(() => {
    if (!mainFile) {
      return null;
    }

    const normalizedName = mainFile.name.trim() || 'document.md';
    const extensionMatch = normalizedName.match(/\.([a-z0-9]+)$/i);

    return {
      id: '__source-preview__',
      name: normalizedName,
      type: 'file',
      extension: extensionMatch?.[1]?.toLowerCase() || 'md',
      content: mdContent,
      path: normalizedName,
    };
  }, [mainFile, mdContent]);

  const highlightedSourceLineNumbers = useMemo(
    () =>
      selectedResourcePath
        ? resources.flatMap((resource) =>
            resource.path === selectedResourcePath
              ? getResourceLineIndexes(resource).map((lineIndex) => lineIndex + 1)
              : [],
          )
        : [],
    [getResourceLineIndexes, resources, selectedResourcePath],
  );

  useEffect(() => {
    if (highlightedSourceLineNumbers.length === 0) {
      setActivePreviewLineNumber(null);
      return;
    }

    setActivePreviewLineNumber((current) =>
      current && highlightedSourceLineNumbers.includes(current)
        ? current
        : highlightedSourceLineNumbers[0],
    );
  }, [highlightedSourceLineNumbers]);

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-black font-sans text-zinc-900 dark:text-zinc-100 overflow-hidden flex flex-col">
      {desktopConfig.general.enableDebugPanel && (
        <DebugPanel
          isDebugOpen={isDebugOpen}
          setIsDebugOpen={setIsDebugOpen}
          viewMode={viewMode}
          setViewMode={setViewMode}
          isPacking={isPacking}
          setIsPacking={setIsPacking}
          simulateSlow={simulateSlow}
          setSimulateSlow={setSimulateSlow}
          setResources={setResources}
          setMainFile={handleMainFileChange}
        />
      )}

      <input type="file" ref={replaceInputRef} className="hidden" onChange={handleFileReplace} />

      <input
        type="file"
        ref={bibInputRef}
        className="hidden"
        accept=".bib"
        onChange={handleBibSelect}
      />

      <div className="flex-1 relative overflow-hidden flex flex-col">
        <AnimatePresence mode="wait">
          {!mainFile ? (
            <motion.div
              key="upload"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95, filter: 'blur(10px)' }}
              transition={{ duration: 0.3 }}
              onDragEnter={handleHomeDragEnter}
              onDragOver={handleHomeDragOver}
              onDragLeave={handleHomeDragLeave}
              onDrop={handleHomeDrop}
              className={cn(
                'relative flex-1 overflow-hidden p-8',
                isHomeDragging && 'bg-zinc-100/80 dark:bg-zinc-900/70',
              )}
            >
              <AnimatePresence>
                {isHomeDragging && (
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
                )}
              </AnimatePresence>

              <div className="flex h-full w-full items-center justify-center">
                <div className="w-full max-w-md space-y-8">
                  <div className="text-center space-y-2">
                    <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                      {t('studio.importProject')}
                    </h1>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">
                      {t('studio.uploadPrompt')}
                    </p>
                  </div>

                  <UploadZone
                    mainFile={null}
                    onMainFileSelect={handleMainFileChange}
                    onMainFileSelectNative={desktopRuntime ? handlePickMainFileNative : undefined}
                    assets={[]}
                    onAssetsSelect={() => {}}
                    onAssetRemove={() => {}}
                    hideAssets
                  />
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="workspace"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="flex-1 flex flex-col h-full"
            >
              <Toolbar
                projectName={projectName}
                setProjectName={setProjectName}
                isEditingName={isEditingName}
                setIsEditingName={setIsEditingName}
                viewMode={viewMode}
                handleReset={handleReset}
                handleViewSwitch={handleViewSwitch}
                isPacking={isPacking}
                mainFile={mainFile}
                resources={resources}
                isConverting={isConverting}
                handleConvert={handleConvert}
                isConvertMenuOpen={isConvertMenuOpen}
                setIsConvertMenuOpen={setIsConvertMenuOpen}
                convertTarget={convertTarget}
                onConvertTargetChange={setConvertTarget}
                profiles={profiles}
                selectedProfile={selectedProfile}
                onProfileChange={setSelectedProfile}
                outputFileName={outputFileName}
                onOutputFileNameChange={setOutputFileName}
                exportWithDialog={exportWithDialog}
                onExportWithDialogChange={setExportWithDialog}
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
                        setBibFile={setBibFile}
                        bibInputRef={bibInputRef}
                        resources={resources}
                        selectedResourcePath={selectedResourcePath}
                        handleSelectResource={handleSelectResource}
                        assets={assets}
                        handleAssetSelect={handleAssetSelect}
                        onFolderSelectNative={
                          desktopRuntime ? handlePickAssetFolderNative : undefined
                        }
                        handleAssetRemove={handleAssetRemove}
                        setAssets={setAssets}
                        triggerReplace={triggerReplace}
                        handleIgnoreResource={handleIgnoreResource}
                        showLoading={showLoading}
                      />

                      <ArtifactsPanel
                        projectFiles={projectFiles}
                        selectedResultFile={selectedResultFile}
                        workspaceDir={workspaceDir}
                        setSelectedResultFile={setSelectedResultFile}
                        showLoading={showLoading}
                      />
                    </motion.div>

                    <AnimatePresence>
                      {showLoading && (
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
                              <RefreshCw className="relative z-10 w-8 h-8 animate-spin text-indigo-500 dark:text-indigo-400" />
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
                      )}
                    </AnimatePresence>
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
                            <Search className="w-3.5 h-3.5 text-zinc-400" />
                            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                              {t('studio.sourcePreview')}
                            </span>
                          </>
                        ) : (
                          <>
                            <FileCode className="w-3.5 h-3.5 text-zinc-400" />
                            <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                              {selectedResultFile
                                ? selectedResultFile.name
                                : t('studio.outputPreview')}
                            </span>
                          </>
                        )}
                      </div>
                      {viewMode === 'edit' && selectedResourcePath ? (
                        <span className="flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] text-indigo-500 dark:bg-indigo-900/20">
                          <ImageIcon className="w-3 h-3" />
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
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
