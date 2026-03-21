import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Book,
  ChevronDown,
  EyeOff,
  FolderOpen,
  RefreshCw,
  Undo2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../Button';
import { UploadZone } from '../UploadZone';
import { cn } from '../../lib/utils';
import { AssetSelectionInput, FileAsset, ResourceItem } from '../../shared/types';
import { Badge } from '../ui/badge';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty';
import { ScrollArea } from '../ui/scroll-area';

interface ConfigurationPanelProps {
  bibFile: File | null;
  setBibFile: (file: File | null) => void;
  bibInputRef: React.RefObject<HTMLInputElement>;
  resources: ResourceItem[];
  selectedResourcePath: string | null;
  handleSelectResource: (resource: ResourceItem) => void;
  assets: FileAsset[];
  handleAssetSelect: (inputs: AssetSelectionInput[]) => void;
  onFolderSelectNative?: () => Promise<void> | void;
  handleAssetRemove: (id: string) => void;
  setAssets: (assets: FileAsset[]) => void;
  triggerReplace: (path: string) => void;
  handleIgnoreResource: (path: string, ignored: boolean) => void;
  showLoading: boolean;
}

export const ConfigurationPanel: React.FC<ConfigurationPanelProps> = ({
  bibFile,
  setBibFile,
  bibInputRef,
  resources,
  selectedResourcePath,
  handleSelectResource,
  assets,
  handleAssetSelect,
  onFolderSelectNative,
  handleAssetRemove,
  setAssets,
  triggerReplace,
  handleIgnoreResource,
  showLoading,
}) => {
  const { t } = useTranslation();
  const [isLookupOpen, setIsLookupOpen] = useState(false);

  const sectionTitleClass = 'text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500';

  const getResourceFileName = (value: string): string => {
    const normalized = value.replace(/\\/g, '/');
    const parts = normalized.split('/').filter(Boolean);
    return parts[parts.length - 1] || value;
  };

  const getResourceOccurrenceCount = (resource: ResourceItem): number =>
    resource.occurrences && resource.occurrences.length > 0
      ? resource.occurrences.length
      : resource.lineIndex >= 0
        ? 1
        : 0;

  const missingResourceCount = resources.filter(
    (resource) => resource.isMissing && !resource.ignored,
  ).length;

  return (
    <div
      className="absolute inset-0 flex h-full w-full flex-col overflow-hidden bg-zinc-50/50 dark:bg-zinc-900/50"
      style={{ backfaceVisibility: 'hidden' }}
    >
      <motion.div
        className="flex h-full w-full flex-col overflow-hidden"
        animate={{
          filter: showLoading ? 'blur(8px)' : 'blur(0px)',
        }}
        transition={{ duration: 0.4 }}
      >
        <div className="shrink-0 border-b border-zinc-200/80 bg-zinc-50/70 px-4 py-4 dark:border-zinc-800 dark:bg-zinc-950/30">
          <div className="mb-2 flex items-center justify-between">
            <h3 className={sectionTitleClass}>{t('configuration.bibliography')}</h3>
          </div>
          <div
            onClick={() => !bibFile && bibInputRef.current?.click()}
            className={cn(
              'flex h-[52px] items-center gap-2 rounded-lg border p-2 transition-colors',
              bibFile
                ? 'border-transparent bg-zinc-100/70 dark:bg-zinc-800/50'
                : 'cursor-pointer border-dashed border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800',
            )}
          >
            <div className="shrink-0 rounded bg-white/80 p-1.5 dark:bg-zinc-900/80">
              <Book className="w-3.5 h-3.5 text-zinc-500" />
            </div>
            {bibFile ? (
              <div className="flex min-w-0 flex-1 items-center justify-between">
                <div className="min-w-0">
                  <p className="truncate text-[10px] font-medium text-zinc-900 dark:text-zinc-100">
                    {bibFile.name}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={(event) => {
                    event.stopPropagation();
                    setBibFile(null);
                  }}
                  className="ml-1 h-6 w-6 bg-zinc-100 p-0 !px-0 !py-0 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                  title={t('configuration.clearBibliography')}
                  aria-label={t('configuration.clearBibliography')}
                >
                  <X className="w-3 h-3" />
                </Button>
              </div>
            ) : (
              <span className="text-[10px] text-zinc-400">{t('configuration.selectBibFile')}</span>
            )}
          </div>
        </div>

        <Collapsible
          open={isLookupOpen}
          onOpenChange={setIsLookupOpen}
          className="min-h-0 flex flex-1 flex-col overflow-hidden"
        >
          <div className="shrink-0 border-b border-zinc-200/80 px-4 py-3 dark:border-zinc-800">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h3 className={sectionTitleClass}>{t('configuration.resources')}</h3>
                  <Badge variant="secondary">{resources.length}</Badge>
                  {missingResourceCount > 0 ? (
                    <Badge variant="warning">
                      {t('configuration.missingCount', { count: missingResourceCount })}
                    </Badge>
                  ) : null}
                </div>
              </div>

              <CollapsibleTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="mt-0.5 flex h-7 items-center gap-1 rounded-md px-1.5 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  title={t('configuration.lookupSources')}
                  aria-label={t('configuration.lookupSources')}
                  aria-expanded={isLookupOpen}
                >
                  <span>{t('configuration.lookupSources')}</span>
                  <ChevronDown
                    className={cn('w-3.5 h-3.5 transition-transform', isLookupOpen && 'rotate-180')}
                  />
                </Button>
              </CollapsibleTrigger>
            </div>
          </div>

          <CollapsibleContent className="overflow-hidden border-b border-zinc-200/80 data-[state=closed]:animate-out data-[state=open]:animate-in dark:border-zinc-800">
            <div className="px-4 pb-3">
              <ScrollArea className="ml-4 max-h-64 border-l border-zinc-200/80 pl-3 dark:border-zinc-800">
                <div className="pt-2 pr-3">
                  <UploadZone
                    mainFile={null}
                    onMainFileSelect={() => {}}
                    assets={assets}
                    onAssetsSelect={handleAssetSelect}
                    onFolderSelectNative={onFolderSelectNative}
                    onAssetRemove={handleAssetRemove}
                    hideAssets={false}
                    hideMain
                    hideAssetsHeader
                    assetListMaxHeightClassName="max-h-none"
                    embedded
                    onClear={() => setAssets([])}
                  />
                </div>
              </ScrollArea>
            </div>
          </CollapsibleContent>

          <ScrollArea className="min-h-0 flex-1">
            <div className="overscroll-contain px-4 py-3 pr-3">
              {resources.length === 0 ? (
                <Empty className="min-h-[160px] border-none bg-transparent">
                  <EmptyHeader>
                    <EmptyMedia>
                      <Book className="h-5 w-5" />
                    </EmptyMedia>
                    <EmptyTitle>{t('configuration.resources')}</EmptyTitle>
                    <EmptyDescription>{t('configuration.noExternalResources')}</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col divide-y divide-zinc-200/80 dark:divide-zinc-800/80">
                  {resources.map((resource, index) => (
                    <div
                      key={`${resource.path}-${index}`}
                      onClick={() => handleSelectResource(resource)}
                      className={cn(
                        'cursor-pointer py-3 transition-colors',
                        selectedResourcePath === resource.path
                          ? 'bg-white/80 dark:bg-zinc-800/50'
                          : 'hover:bg-zinc-100/70 dark:hover:bg-zinc-800/30',
                        resource.ignored ? 'opacity-50 grayscale' : '',
                      )}
                    >
                      <div className="flex items-start gap-3 px-1">
                        <div
                          className={cn(
                            'mt-1 h-2 w-2 shrink-0 rounded-full',
                            resource.isMissing && !resource.ignored
                              ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]'
                              : resource.ignored
                                ? 'bg-zinc-400'
                                : 'bg-emerald-500',
                          )}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            title={resource.path}
                          >
                            {getResourceFileName(resource.path)}
                          </p>
                          <p
                            className="mt-1 truncate font-mono text-[10px] text-zinc-400 dark:text-zinc-500"
                            title={resource.path}
                          >
                            {resource.path}
                          </p>
                          <div className="mt-1.5 flex min-h-6 flex-wrap items-center gap-2">
                            <span className="text-[10px] text-zinc-400">
                              {t('configuration.line', {
                                count: resource.lineIndex >= 0 ? resource.lineIndex + 1 : '-',
                              })}
                            </span>
                            {getResourceOccurrenceCount(resource) > 1 ? (
                              <Badge variant="outline">
                                +{getResourceOccurrenceCount(resource) - 1}
                              </Badge>
                            ) : null}
                            {resource.isMissing && !resource.ignored ? (
                              <Badge variant="warning">{t('configuration.missing')}</Badge>
                            ) : null}
                            {resource.ignored ? (
                              <Badge variant="outline">{t('configuration.ignored')}</Badge>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {!resource.isMissing && !resource.ignored ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(event) => {
                                event.stopPropagation();
                                triggerReplace(resource.path);
                              }}
                              className="h-6 w-6 bg-zinc-100 p-0 !px-0 !py-0 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                              title={t('configuration.replace')}
                              aria-label={t('configuration.replace')}
                            >
                              <RefreshCw className="w-3 h-3" />
                            </Button>
                          ) : null}

                          {resource.isMissing && !resource.ignored ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={(event) => {
                                event.stopPropagation();
                                triggerReplace(resource.path);
                              }}
                              className="h-6 w-6 bg-amber-100 p-0 !px-0 !py-0 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-300"
                              title={t('configuration.locateFile')}
                              aria-label={t('configuration.locateFile')}
                            >
                              <FolderOpen className="w-3 h-3" />
                            </Button>
                          ) : null}

                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleIgnoreResource(resource.path, !resource.ignored);
                            }}
                            className={cn(
                              'h-6 w-6 p-0 !px-0 !py-0',
                              resource.ignored
                                ? 'bg-zinc-200 text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600'
                                : 'bg-zinc-100 text-zinc-600 hover:bg-zinc-200 hover:text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 dark:hover:text-zinc-100',
                            )}
                            title={
                              resource.ignored
                                ? t('configuration.unignoreResource')
                                : t('configuration.ignoreResource')
                            }
                            aria-label={
                              resource.ignored
                                ? t('configuration.unignoreResource')
                                : t('configuration.ignoreResource')
                            }
                          >
                            {resource.ignored ? (
                              <Undo2 className="w-3 h-3" />
                            ) : (
                              <EyeOff className="w-3 h-3" />
                            )}
                          </Button>
                        </div>
                      </div>

                      {resource.isMissing && !resource.ignored ? (
                        <div className="mt-2 flex items-center gap-1.5 px-4 text-[10px] text-amber-600 dark:text-amber-500">
                          <AlertTriangle className="w-3 h-3" />
                          {t('configuration.assetNotFound')}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </ScrollArea>
        </Collapsible>
      </motion.div>
    </div>
  );
};
