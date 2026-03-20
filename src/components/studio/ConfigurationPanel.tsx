import React from 'react';
import { motion } from 'motion/react';
import {
  FileText,
  RefreshCw,
  Book,
  X,
  FolderOpen,
  AlertTriangle,
  Undo2,
  EyeOff,
} from 'lucide-react';
import { Button } from '../Button';
import { UploadZone } from '../UploadZone';
import { AssetSelectionInput, FileAsset, ResourceItem } from '../../shared/types';
import { useTranslation } from 'react-i18next';

interface ConfigurationPanelProps {
  mainFile: File;
  setMainFile: (file: File | null) => void;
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
  mainFile,
  setMainFile,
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

  return (
    <div
      className="absolute inset-0 w-full h-full bg-zinc-50/50 dark:bg-zinc-900/50 flex flex-col overflow-hidden backface-hidden"
      style={{ backfaceVisibility: 'hidden' }}
    >
      {/* Inner wrapper (Blur on Loading) */}
      <motion.div
        className="flex-1 flex flex-col overflow-hidden w-full h-full"
        animate={{
          filter: showLoading ? 'blur(8px)' : 'blur(0px)',
        }}
        transition={{ duration: 0.4 }}
      >
        {/* Compact Entry File Info */}
        <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 space-y-4">
          {/* Entry File */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                {t('configuration.entryFile')}
              </h3>
            </div>
            <div className="flex items-center gap-3 p-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50">
              <div className="p-2 bg-white dark:bg-zinc-800 rounded border border-zinc-100 dark:border-zinc-700 shadow-sm">
                <FileText className="w-4 h-4 text-zinc-700 dark:text-zinc-300" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">
                  {mainFile.name}
                </p>
                <p className="text-[10px] text-zinc-500">{(mainFile.size / 1024).toFixed(1)} KB</p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setMainFile(null)}
                className="h-7 w-7 p-0 !px-0 !py-0 bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100 shrink-0"
                title={t('configuration.clearEntryFile')}
                aria-label={t('configuration.clearEntryFile')}
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </div>
          </div>

          {/* Bibliography & Profile */}
          <div className="grid grid-cols-1 gap-3">
            {/* Bibliography */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                  {t('configuration.bibliography')}
                </h3>
              </div>
              <div
                onClick={() => !bibFile && bibInputRef.current?.click()}
                className={`flex items-center gap-2 p-2 rounded-lg border ${bibFile ? 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50' : 'border-dashed border-zinc-300 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer'} transition-colors h-[52px]`}
              >
                <div className="p-1.5 bg-white dark:bg-zinc-800 rounded border border-zinc-100 dark:border-zinc-700 shadow-sm shrink-0">
                  <Book className="w-3.5 h-3.5 text-zinc-500" />
                </div>
                {bibFile ? (
                  <div className="flex-1 min-w-0 flex items-center justify-between">
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {bibFile.name}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setBibFile(null);
                      }}
                      className="h-6 w-6 p-0 !px-0 !py-0 ml-1 bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                      title={t('configuration.clearBibliography')}
                      aria-label={t('configuration.clearBibliography')}
                    >
                      <X className="w-3 h-3" />
                    </Button>
                  </div>
                ) : (
                  <span className="text-[10px] text-zinc-400">
                    {t('configuration.selectBibFile')}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Resources List */}
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-4 py-3 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50 dark:bg-zinc-900">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
              {t('configuration.resources')}
            </h3>
            <span className="text-[10px] bg-zinc-200 dark:bg-zinc-800 px-1.5 py-0.5 rounded text-zinc-600 dark:text-zinc-400">
              {resources.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto">
            {resources.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-xs text-zinc-400">{t('configuration.noExternalResources')}</p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800/50">
                {resources.map((res, idx) => (
                  <div
                    key={`${res.path}-${idx}`}
                    onClick={() => handleSelectResource(res)}
                    className={`
                      px-4 py-3 cursor-pointer transition-colors
                      ${selectedResourcePath === res.path ? 'bg-white dark:bg-zinc-800 shadow-sm' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800/50'}
                      ${res.ignored ? 'opacity-50 grayscale' : ''}
                    `}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`mt-1 w-2 h-2 rounded-full shrink-0 ${res.isMissing && !res.ignored ? 'bg-amber-500 shadow-[0_0_8px_rgba(245,158,11,0.4)]' : res.ignored ? 'bg-zinc-400' : 'bg-emerald-500'}`}
                      />
                      <div className="flex-1 min-w-0">
                        <p
                          className="text-xs font-medium text-zinc-700 dark:text-zinc-300 truncate"
                          title={res.path}
                        >
                          {getResourceFileName(res.path)}
                        </p>
                        <p
                          className="mt-1 text-[10px] font-mono text-zinc-400 dark:text-zinc-500 truncate"
                          title={res.path}
                        >
                          {res.path}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1.5 min-h-6">
                          <span className="text-[10px] text-zinc-400">
                            {t('configuration.line', {
                              count: res.lineIndex >= 0 ? res.lineIndex + 1 : '-',
                            })}
                          </span>
                          {getResourceOccurrenceCount(res) > 1 && (
                            <span className="text-[10px] text-zinc-400">
                              +{getResourceOccurrenceCount(res) - 1}
                            </span>
                          )}

                          {/* Status Indicators */}
                          {res.isMissing && !res.ignored && (
                            <span className="text-[10px] text-amber-600 dark:text-amber-500 font-medium">
                              {t('configuration.missing')}
                            </span>
                          )}
                          {res.ignored && (
                            <span className="text-[10px] text-zinc-400 font-medium">
                              {t('configuration.ignored')}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        {!res.isMissing && !res.ignored && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerReplace(res.path);
                            }}
                            className="h-6 w-6 p-0 !px-0 !py-0 bg-zinc-100 text-zinc-500 hover:bg-zinc-200 hover:text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700 dark:hover:text-zinc-100"
                            title={t('configuration.replace')}
                            aria-label={t('configuration.replace')}
                          >
                            <RefreshCw className="w-3 h-3" />
                          </Button>
                        )}

                        {res.isMissing && !res.ignored && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              triggerReplace(res.path);
                            }}
                            className="h-6 w-6 p-0 !px-0 !py-0 bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-900/30 dark:text-amber-300"
                            title={t('configuration.locateFile')}
                            aria-label={t('configuration.locateFile')}
                          >
                            <FolderOpen className="w-3 h-3" />
                          </Button>
                        )}

                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleIgnoreResource(res.path, !res.ignored);
                          }}
                          className={`h-6 w-6 p-0 !px-0 !py-0 ${
                            res.ignored
                              ? 'text-zinc-800 bg-zinc-200 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600'
                              : 'text-zinc-600 bg-zinc-100 hover:bg-zinc-200 hover:text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700 dark:hover:text-zinc-100'
                          }`}
                          title={
                            res.ignored
                              ? t('configuration.unignoreResource')
                              : t('configuration.ignoreResource')
                          }
                          aria-label={
                            res.ignored
                              ? t('configuration.unignoreResource')
                              : t('configuration.ignoreResource')
                          }
                        >
                          {res.ignored ? (
                            <Undo2 className="w-3 h-3" />
                          ) : (
                            <EyeOff className="w-3 h-3" />
                          )}
                        </Button>
                      </div>
                    </div>

                    {/* Inline Error Message */}
                    {res.isMissing && !res.ignored && (
                      <div className="mt-2 flex items-center gap-1.5 text-[10px] text-amber-600 dark:text-amber-500 bg-amber-50 dark:bg-amber-900/20 px-2 py-1 rounded">
                        <AlertTriangle className="w-3 h-3" />
                        {t('configuration.assetNotFound')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Asset Upload Area */}
          <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0">
            <UploadZone
              mainFile={null}
              onMainFileSelect={() => {}}
              assets={assets}
              onAssetsSelect={handleAssetSelect}
              onFolderSelectNative={onFolderSelectNative}
              onAssetRemove={handleAssetRemove}
              hideAssets={false}
              hideMain={true}
              title={t('configuration.assetsSearchPathsTitle')}
              onClear={() => setAssets([])}
            />
          </div>
        </div>
      </motion.div>
    </div>
  );
};
