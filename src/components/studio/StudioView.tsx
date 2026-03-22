import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DesktopConfig } from '../../shared/desktop-settings';
import { FileAsset, ProjectFile, ResourceItem } from '../../shared/types';
import { isDesktopRuntime } from '../../infrastructure/runtime';
import { useDialog } from '../DialogProvider';
import { DebugPanel } from './DebugPanel';
import { findMarkdownFile, getDraggedFiles, hasDraggedFiles } from './upload-files';
import { useStudioWorkflow } from './useStudioWorkflow';
import { StudioEmptyState } from './view/StudioEmptyState';
import { StudioWorkspace } from './view/StudioWorkspace';

interface StudioViewProps {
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
            <StudioEmptyState
              key="upload"
              desktopRuntime={desktopRuntime}
              isHomeDragging={isHomeDragging}
              onDragEnter={handleHomeDragEnter}
              onDragOver={handleHomeDragOver}
              onDragLeave={handleHomeDragLeave}
              onDrop={handleHomeDrop}
              onMainFileSelect={handleMainFileChange}
              onMainFileSelectNative={handlePickMainFileNative}
            />
          ) : (
            <StudioWorkspace
              key="workspace"
              desktopRuntime={desktopRuntime}
              projectName={projectName}
              onProjectNameChange={setProjectName}
              isEditingName={isEditingName}
              onEditingNameChange={setIsEditingName}
              viewMode={viewMode}
              onReset={handleReset}
              onViewSwitch={handleViewSwitch}
              isPacking={isPacking}
              mainFile={mainFile}
              resources={resources}
              isConverting={isConverting}
              onConvert={handleConvert}
              isConvertMenuOpen={isConvertMenuOpen}
              onConvertMenuOpenChange={setIsConvertMenuOpen}
              convertTarget={convertTarget}
              onConvertTargetChange={setConvertTarget}
              profiles={profiles}
              selectedProfile={selectedProfile}
              onProfileChange={setSelectedProfile}
              outputFileName={outputFileName}
              onOutputFileNameChange={setOutputFileName}
              exportWithDialog={exportWithDialog}
              onExportWithDialogChange={setExportWithDialog}
              bibFile={bibFile}
              onBibFileChange={setBibFile}
              bibInputRef={bibInputRef}
              selectedResourcePath={selectedResourcePath}
              onSelectResource={handleSelectResource}
              assets={assets}
              onAssetsSelect={handleAssetSelect}
              onPickAssetFolderNative={handlePickAssetFolderNative}
              onAssetRemove={handleAssetRemove}
              onAssetsChange={(nextAssets) => setAssets(nextAssets)}
              onTriggerReplace={triggerReplace}
              onIgnoreResource={handleIgnoreResource}
              showLoading={showLoading}
              statusMessage={statusMessage}
              projectFiles={projectFiles}
              selectedResultFile={selectedResultFile}
              onSelectResultFile={setSelectedResultFile}
              workspaceDir={workspaceDir}
              sourcePreviewFile={sourcePreviewFile}
              highlightedSourceLineNumbers={highlightedSourceLineNumbers}
              activePreviewLineNumber={activePreviewLineNumber}
            />
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
