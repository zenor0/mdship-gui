import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { FileAsset, ResourceItem, DesktopSettings } from '../shared/types';
import { UploadZone } from './UploadZone';
import { isDesktopRuntime } from '../infrastructure/runtime';
import { FileCode, GripVertical, Image as ImageIcon, RefreshCw, Search } from 'lucide-react';
import { DebugPanel } from './studio/DebugPanel';
import { ConfigurationPanel } from './studio/ConfigurationPanel';
import { ArtifactsPanel } from './studio/ArtifactsPanel';
import { ArtifactPreview } from './studio/ArtifactPreview';
import { Toolbar } from './studio/Toolbar';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useStudioWorkflow } from './studio/useStudioWorkflow';
import { useDialog } from './DialogProvider';

interface StudioViewProps {
  onShip: () => void;
  desktopSettings: DesktopSettings;
  homeNavigationVersion?: number;
  historyWorkspacePath?: string | null;
  historyWorkspaceVersion?: number;
  onProjectActivityChange?: (active: boolean) => void;
  onWorkspaceDirChange?: (workspaceDir: string | null) => void;
}

export const StudioView: React.FC<StudioViewProps> = ({
  desktopSettings,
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
  } = useStudioWorkflow({ desktopSettings, t, showConfirm });

  const [leftPanelWidth, setLeftPanelWidth] = useState(30);
  const containerRef = useRef<HTMLDivElement>(null);
  const lastHomeNavigationVersionRef = useRef(homeNavigationVersion);
  const lastHistoryWorkspaceVersionRef = useRef(historyWorkspaceVersion);
  const lastStatusToastRef = useRef('');
  const lastErrorToastRef = useRef('');

  const [isEditingName, setIsEditingName] = useState(false);
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [isConvertMenuOpen, setIsConvertMenuOpen] = useState(false);

  const bibInputRef = useRef<HTMLInputElement>(null);
  const mdPreviewRef = useRef<HTMLDivElement>(null);
  const [replacingPath, setReplacingPath] = useState<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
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
    if (!desktopSettings.enableDebugPanel) {
      setIsDebugOpen(false);
    }
  }, [desktopSettings.enableDebugPanel]);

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
      return;
    }
    lastStatusToastRef.current = '';
    lastErrorToastRef.current = '';
  }, [mainFile]);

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

  const startResizing = useCallback(
    (mouseDownEvent: React.MouseEvent) => {
      mouseDownEvent.preventDefault();

      const startX = mouseDownEvent.clientX;
      const startWidth = leftPanelWidth;
      const containerWidth = containerRef.current?.getBoundingClientRect().width || 0;

      const doDrag = (mouseMoveEvent: MouseEvent) => {
        if (!containerWidth) return;
        const deltaX = mouseMoveEvent.clientX - startX;
        const deltaPercent = (deltaX / containerWidth) * 100;
        const newWidth = Math.min(60, Math.max(20, startWidth + deltaPercent));
        setLeftPanelWidth(newWidth);
      };

      const stopDrag = () => {
        document.removeEventListener('mousemove', doDrag);
        document.removeEventListener('mouseup', stopDrag);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      };

      document.addEventListener('mousemove', doDrag);
      document.addEventListener('mouseup', stopDrag);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    },
    [leftPanelWidth],
  );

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
      if (typeof primaryLineIndex !== 'number') return;

      if (mdPreviewRef.current) {
        const lineElements = mdPreviewRef.current.querySelectorAll('.md-line');
        const targetLine = lineElements[primaryLineIndex] as HTMLElement;
        if (targetLine) {
          targetLine.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    },
    [getResourceLineIndexes, setSelectedResourcePath],
  );

  const handleBibSelect = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) setBibFile(file);
    },
    [setBibFile],
  );

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-black font-sans text-zinc-900 dark:text-zinc-100 overflow-hidden flex flex-col">
      {desktopSettings.enableDebugPanel && (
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
              className="flex-1 flex flex-col items-center justify-center p-8"
            >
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

              <div className="flex-1 overflow-hidden flex" ref={containerRef}>
                <div
                  style={{ width: `${leftPanelWidth}%`, perspective: '1200px' }}
                  className="bg-zinc-50/50 dark:bg-zinc-900/50 flex flex-col min-w-[250px] relative z-20"
                >
                  <motion.div
                    className="w-full h-full relative"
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
                      mainFile={mainFile}
                      setMainFile={handleMainFileChange}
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
                        className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none"
                      >
                        <div className="bg-white/10 dark:bg-black/40 backdrop-blur-md rounded-2xl p-6 shadow-2xl border border-white/20 dark:border-white/10 flex flex-col items-center gap-4 min-w-[170px]">
                          <div className="relative">
                            <div className="absolute inset-0 bg-indigo-500 blur-xl opacity-20 animate-pulse" />
                            <RefreshCw className="w-8 h-8 text-indigo-500 dark:text-indigo-400 animate-spin relative z-10" />
                          </div>
                          <div className="text-center">
                            <span className="text-sm font-semibold text-zinc-900 dark:text-white block">
                              {isConverting ? t('studio.converting') : t('studio.packing')}
                            </span>
                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mt-1">
                              {statusMessage || t('studio.runningMdship')}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div
                  className="w-px relative bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-400 dark:hover:bg-zinc-600 transition-colors cursor-col-resize z-10 flex items-center justify-center group"
                  onMouseDown={startResizing}
                >
                  <div className="absolute inset-y-0 -left-2 -right-2 bg-transparent z-20" />
                  <div className="absolute w-4 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shadow-sm pointer-events-none">
                    <GripVertical className="w-3 h-3 text-zinc-400" />
                  </div>
                </div>

                <div className="flex-1 bg-white dark:bg-zinc-950 flex flex-col min-w-0">
                  <div className="h-10 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between px-4 bg-zinc-50/30 dark:bg-zinc-900/30">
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
                    {viewMode === 'edit' && selectedResourcePath && (
                      <span className="text-[10px] text-indigo-500 flex items-center gap-1 bg-indigo-50 dark:bg-indigo-900/20 px-2 py-0.5 rounded-full">
                        <ImageIcon className="w-3 h-3" />
                        {t('studio.highlightingSelection')}
                      </span>
                    )}
                  </div>

                  <div className="flex-1 overflow-hidden relative">
                    {viewMode === 'edit' ? (
                      <div
                        ref={mdPreviewRef}
                        className="w-full h-full overflow-y-auto p-8 font-mono text-sm leading-relaxed text-zinc-800 dark:text-zinc-300 selection:bg-indigo-100 dark:selection:bg-indigo-900/30"
                      >
                        {mdContent.split('\n').map((line, index) => {
                          const isSelected =
                            selectedResourcePath &&
                            resources.some(
                              (resource) =>
                                resource.path === selectedResourcePath &&
                                getResourceLineIndexes(resource).includes(index),
                            );
                          return (
                            <div
                              key={index}
                              className={`md-line px-4 py-0.5 -mx-4 rounded flex group transition-colors duration-200 ${
                                isSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-900 dark:text-indigo-100 ring-1 ring-indigo-200 dark:ring-indigo-500/20'
                                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                              }`}
                            >
                              <span className="w-8 shrink-0 text-zinc-300 dark:text-zinc-700 select-none text-right pr-4 text-xs pt-0.5 font-mono opacity-50">
                                {index + 1}
                              </span>
                              <span className="whitespace-pre-wrap break-words flex-1">
                                {line || ' '}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <ArtifactPreview file={selectedResultFile} workspaceDir={workspaceDir} />
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
