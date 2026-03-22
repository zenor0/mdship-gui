import React, { useRef, useState } from 'react';
import { FileType, Image, File as FileIcon, X, Plus, Folder, FolderOpen } from 'lucide-react';
import { AssetSelectionInput, FileAsset } from '../../shared/types';
import { useTranslation } from 'react-i18next';
import { Button } from '../Button';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '../ui/empty';
import { ScrollArea } from '../ui/scroll-area';
import { findMarkdownFile, getDraggedFiles, hasDraggedFiles, isMarkdownFile } from './upload-files';

interface UploadZoneProps {
  onMainFileSelect: (file: File) => void;
  onMainFileSelectNative?: () => Promise<void> | void;
  onFolderSelectNative?: () => Promise<void> | void;
  onAssetsSelect: (inputs: AssetSelectionInput[]) => void;
  onAssetRemove: (id: string) => void;
  mainFile: File | null;
  assets: FileAsset[];
  disabled?: boolean;
  hideAssets?: boolean;
  hideMain?: boolean;
  title?: string;
  onClear?: () => void;
  hideAssetsHeader?: boolean;
  assetListMaxHeightClassName?: string;
  embedded?: boolean;
}

export const UploadZone: React.FC<UploadZoneProps> = ({
  onMainFileSelect,
  onMainFileSelectNative,
  onFolderSelectNative,
  onAssetsSelect,
  onAssetRemove,
  mainFile,
  assets,
  disabled = false,
  hideAssets = false,
  hideMain = false,
  title,
  onClear,
  hideAssetsHeader = false,
  assetListMaxHeightClassName = 'max-h-48',
  embedded = false,
}) => {
  const { t } = useTranslation();
  const mainInputRef = useRef<HTMLInputElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [isMainDragging, setIsMainDragging] = useState(false);
  const [isAssetDragging, setIsAssetDragging] = useState(false);
  const resolvedTitle = title || t('uploadZone.defaultTitle');

  const normalizeFolderRelativePath = (value: string): string | undefined => {
    const normalized = value
      .replace(/\\/g, '/')
      .trim()
      .replace(/^\/+|\/+$/g, '');
    if (!normalized) return undefined;
    const segments = normalized.split('/').filter(Boolean);
    if (segments.length <= 1) {
      return segments[0];
    }
    return segments.slice(1).join('/');
  };

  const mapFiles = (files: Iterable<File>, kind: 'file' | 'folder'): AssetSelectionInput[] =>
    Array.from(files).map((file) => ({
      file,
      kind,
      relativePath:
        kind === 'folder'
          ? normalizeFolderRelativePath(file.webkitRelativePath) || file.name
          : undefined,
    }));

  const handleMainChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onMainFileSelect(e.target.files[0]);
    }
  };

  const handleAssetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      onAssetsSelect(mapFiles(e.target.files, 'file'));
    }
  };

  const handleFolderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      onAssetsSelect(mapFiles(e.target.files, 'folder'));
    }
  };

  const handleMainDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (disabled || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setIsMainDragging(true);
  };

  const handleMainDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    if (event.currentTarget === event.target) {
      setIsMainDragging(false);
    }
  };

  const handleMainDrop = (event: React.DragEvent<HTMLDivElement>) => {
    if (disabled || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    setIsMainDragging(false);

    const markdownFile = findMarkdownFile(getDraggedFiles(event.dataTransfer));
    if (markdownFile) {
      onMainFileSelect(markdownFile);
    }
  };

  const handleAssetDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    if (disabled || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    setIsAssetDragging(true);
  };

  const handleAssetDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    if (event.currentTarget === event.target) {
      setIsAssetDragging(false);
    }
  };

  const handleAssetDrop = (event: React.DragEvent<HTMLDivElement>) => {
    if (disabled || !hasDraggedFiles(event.dataTransfer)) return;
    event.preventDefault();
    setIsAssetDragging(false);

    const droppedFiles = getDraggedFiles(event.dataTransfer).filter(
      (file) => !isMarkdownFile(file),
    );
    if (droppedFiles.length > 0) {
      onAssetsSelect(mapFiles(droppedFiles, 'file'));
    }
  };

  const openFolderPicker = () => {
    if (disabled) return;
    if (onFolderSelectNative) {
      void Promise.resolve(onFolderSelectNative());
      return;
    }
    if (!folderInputRef.current) return;
    folderInputRef.current.value = '';
    folderInputRef.current.setAttribute('webkitdirectory', '');
    folderInputRef.current.setAttribute('directory', '');
    folderInputRef.current.click();
  };

  const openFilePicker = () => {
    if (disabled) return;
    assetInputRef.current?.click();
  };

  const openMainPicker = () => {
    if (disabled) return;
    if (onMainFileSelectNative) {
      void Promise.resolve(onMainFileSelectNative());
      return;
    }
    mainInputRef.current?.click();
  };

  const hasFolderAssets = assets.some((asset) => asset.kind === 'folder');

  const renderAssetMeta = (asset: FileAsset): string => {
    if (asset.kind === 'folder' && asset.sourcePath && !asset.file) {
      return asset.sourcePath;
    }
    const sizeLabel = `${(asset.size / 1024).toFixed(1)} KB`;
    if (asset.relativePath && asset.relativePath !== asset.name) {
      return `${asset.relativePath} · ${sizeLabel}`;
    }
    return sizeLabel;
  };

  const assetActions = (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      {onClear && assets.length > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onClear}
          className="h-6 px-1 text-[10px] text-zinc-400 transition-colors hover:text-zinc-600 dark:hover:text-zinc-300"
          disabled={disabled}
        >
          {t('uploadZone.clear')}
        </Button>
      )}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={openFilePicker}
        className="flex h-6 items-center gap-1 px-1 text-[10px] text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        disabled={disabled}
      >
        <Plus className="w-3 h-3" /> {t('uploadZone.addFiles')}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={openFolderPicker}
        className="flex h-6 items-center gap-1 px-1 text-[10px] text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        disabled={disabled}
      >
        <FolderOpen className="w-3 h-3" /> {t('uploadZone.addFolder')}
      </Button>
    </div>
  );

  const assetListContent = (
    <div
      className={cn(
        embedded
          ? 'flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800'
          : 'grid grid-cols-1 gap-3 rounded-lg border sm:grid-cols-2',
      )}
    >
      {assets.map((asset) => (
        <div
          key={asset.id}
          className={cn(
            'group flex min-w-0 flex-wrap items-center gap-3',
            embedded
              ? 'py-2'
              : 'rounded-md border border-zinc-100 bg-white p-2 shadow-sm dark:border-zinc-800 dark:bg-zinc-900',
          )}
        >
          <div
            className={cn(
              'flex h-8 w-8 shrink-0 items-center justify-center rounded',
              embedded ? 'bg-zinc-100/70 dark:bg-zinc-800/60' : 'bg-zinc-100 dark:bg-zinc-800',
              !embedded && 'mr-3',
            )}
          >
            {asset.kind === 'folder' ? (
              <Folder className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            ) : (
              <Image className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
            )}
          </div>
          <div className="min-w-[10rem] flex-1 basis-[14rem]">
            <p
              className="block truncate whitespace-nowrap text-xs font-medium text-zinc-900 dark:text-zinc-100"
              title={asset.relativePath || asset.name}
            >
              {asset.relativePath || asset.name}
            </p>
            <p
              className="block truncate whitespace-nowrap text-[10px] text-zinc-500 dark:text-zinc-500"
              title={renderAssetMeta(asset)}
            >
              {renderAssetMeta(asset)}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              onAssetRemove(asset.id);
            }}
            className={cn(
              'ml-auto h-6 w-6 shrink-0 p-0 !px-0 !py-0 text-zinc-400 transition-all hover:text-red-500',
              embedded ? 'opacity-100' : 'opacity-0 group-hover:opacity-100',
            )}
            disabled={disabled}
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={cn(
        'flex flex-col gap-6',
        embedded && 'gap-3',
        disabled && 'pointer-events-none opacity-60',
      )}
    >
      {/* Main Markdown File Area */}
      {!hideMain && (
        <div
          className={`
            relative border-2 border-dashed rounded-xl p-8 transition-all duration-200 ease-in-out text-center cursor-pointer group
            ${
              isMainDragging
                ? 'border-zinc-500 dark:border-zinc-400 bg-zinc-100 dark:bg-zinc-800/70'
                : mainFile
                  ? 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50'
                  : 'border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/30'
            }
          `}
          onClick={openMainPicker}
          onDragOver={handleMainDragOver}
          onDragLeave={handleMainDragLeave}
          onDrop={handleMainDrop}
        >
          <input
            type="file"
            ref={mainInputRef}
            className="hidden"
            accept=".md,.markdown"
            onChange={handleMainChange}
            disabled={disabled}
          />

          {mainFile ? (
            <div className="flex flex-col items-center">
              <div className="h-12 w-12 bg-zinc-900 dark:bg-zinc-100 rounded-full flex items-center justify-center mb-3 shadow-md">
                <FileIcon className="h-6 w-6 text-white dark:text-zinc-900" />
              </div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {mainFile.name}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {(mainFile.size / 1024).toFixed(1)} KB
              </p>
              <p className="mt-2 text-xs text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 transition-colors">
                {t('uploadZone.clickToReplace')}
              </p>
            </div>
          ) : (
            <div className="flex flex-col items-center py-4">
              <div className="h-12 w-12 bg-zinc-100 dark:bg-zinc-800 rounded-full flex items-center justify-center mb-3">
                <FileType className="h-6 w-6 text-zinc-500 dark:text-zinc-400" />
              </div>
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {t('uploadZone.uploadEntryTitle')}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">
                {t('uploadZone.uploadEntryHint')}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Asset Files Area */}
      {!hideAssets && (
        <div className="flex flex-col gap-3">
          {hideAssetsHeader ? (
            <div className="flex items-center justify-end">{assetActions}</div>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  {resolvedTitle}
                </h3>
                <Badge variant="secondary">{assets.length}</Badge>
              </div>
              {assetActions}
            </div>
          )}

          <input
            type="file"
            ref={assetInputRef}
            className="hidden"
            multiple
            onChange={handleAssetChange}
            disabled={disabled}
          />
          <input
            type="file"
            ref={folderInputRef}
            className="hidden"
            multiple
            onChange={handleFolderChange}
            disabled={disabled}
          />

          {assets.length === 0 ? (
            <Empty
              onClick={openFilePicker}
              onDragOver={handleAssetDragOver}
              onDragLeave={handleAssetDragLeave}
              onDrop={handleAssetDrop}
              className={cn(
                'cursor-pointer rounded-lg p-6 transition-colors',
                embedded ? 'border-dashed bg-transparent px-3 py-3.5' : 'bg-white dark:bg-zinc-900',
                isAssetDragging
                  ? 'border-zinc-400 bg-zinc-50 dark:border-zinc-500 dark:bg-zinc-800/60'
                  : 'border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800/30',
              )}
            >
              <EmptyHeader>
                <EmptyMedia className="mb-0 size-10">
                  <Folder className="h-4 w-4" />
                </EmptyMedia>
                <EmptyDescription>{t('uploadZone.emptyAssets')}</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : embedded ? (
            <div
              onDragOver={handleAssetDragOver}
              onDragLeave={handleAssetDragLeave}
              onDrop={handleAssetDrop}
              className={cn(
                'pr-1',
                assetListMaxHeightClassName,
                isAssetDragging &&
                  'rounded-lg border border-zinc-300 bg-zinc-50/70 p-2 dark:border-zinc-700 dark:bg-zinc-800/30',
              )}
            >
              {assetListContent}
            </div>
          ) : (
            <ScrollArea
              onDragOver={handleAssetDragOver}
              onDragLeave={handleAssetDragLeave}
              onDrop={handleAssetDrop}
              className={cn(
                'pr-2',
                assetListMaxHeightClassName,
                isAssetDragging &&
                  (embedded
                    ? 'rounded-lg border border-zinc-300 bg-zinc-50/70 p-2 dark:border-zinc-700 dark:bg-zinc-800/30'
                    : 'border-zinc-300 bg-zinc-50/70 p-2 dark:border-zinc-700 dark:bg-zinc-800/30'),
                !isAssetDragging && !embedded && 'border-transparent',
              )}
            >
              {assetListContent}
            </ScrollArea>
          )}
          {hasFolderAssets && (
            <p className="text-[10px] text-zinc-500 dark:text-zinc-500">
              {t('uploadZone.folderAssetHint')}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
