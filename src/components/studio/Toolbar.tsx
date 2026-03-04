import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Box, RotateCcw, ArrowRight, ArrowLeft, ChevronDown, Folder } from 'lucide-react';
import { Button } from '../Button';
import { ViewMode, ResourceItem } from '../../shared/types';
import { useTranslation } from 'react-i18next';

interface ToolbarProps {
  projectName: string;
  setProjectName: (name: string) => void;
  isEditingName: boolean;
  setIsEditingName: (editing: boolean) => void;
  viewMode: ViewMode;
  handleReset: () => void;
  handleViewSwitch: (mode: ViewMode) => void;
  isPacking: boolean;
  mainFile: File | null;
  resources: ResourceItem[];
  isConverting: boolean;
  handleConvert: () => void;
  isConvertMenuOpen: boolean;
  setIsConvertMenuOpen: (open: boolean) => void;
  profiles: string[];
  selectedProfile: string;
  onProfileChange: (value: string) => void;
  outputFileName: string;
  onOutputFileNameChange: (value: string) => void;
}

export const Toolbar: React.FC<ToolbarProps> = ({
  projectName,
  setProjectName,
  isEditingName,
  setIsEditingName,
  viewMode,
  handleReset,
  handleViewSwitch,
  isPacking,
  mainFile,
  resources,
  isConverting,
  handleConvert,
  isConvertMenuOpen,
  setIsConvertMenuOpen,
  profiles,
  selectedProfile,
  onProfileChange,
  outputFileName,
  onOutputFileNameChange,
}) => {
  const { t } = useTranslation();

  return (
    <div className="h-12 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between px-4 bg-white dark:bg-zinc-950 shrink-0">
      <div className="flex items-center gap-3">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
          <Box className="w-4 h-4" />
        </div>
        <div>
          {isEditingName ? (
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              onBlur={() => setIsEditingName(false)}
              onKeyDown={(e) => e.key === 'Enter' && setIsEditingName(false)}
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 bg-transparent border-b border-zinc-300 dark:border-zinc-700 focus:border-zinc-900 dark:focus:border-zinc-100 outline-none px-0 py-0.5 w-40"
              autoFocus
            />
          ) : (
            <h2
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 cursor-pointer hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors flex items-center gap-2 group"
              onClick={() => setIsEditingName(true)}
              title={t('toolbar.clickRename')}
            >
              {projectName}
              <span className="opacity-0 group-hover:opacity-100 text-zinc-400 text-[10px] font-normal border border-zinc-200 dark:border-zinc-800 rounded px-1">
                {t('toolbar.edit')}
              </span>
            </h2>
          )}
          <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1">
            {viewMode === 'edit' ? t('toolbar.configuration') : t('toolbar.buildArtifacts')}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={handleReset}
          className="text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 h-8 text-xs"
        >
          <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
          {t('toolbar.reset')}
        </Button>

        <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800" />

        {viewMode === 'edit' ? (
          <Button
            size="sm"
            onClick={() => handleViewSwitch('preview')}
            disabled={isPacking || !mainFile || resources.some((r) => r.isMissing && !r.ignored)}
            isLoading={isPacking}
            className="h-8 text-xs px-4 bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 shadow-sm group"
          >
            {isPacking ? t('toolbar.packing') : t('toolbar.packPreview')}
            {!isPacking && (
              <ArrowRight className="w-3.5 h-3.5 ml-1.5 group-hover:translate-x-0.5 transition-transform" />
            )}
          </Button>
        ) : (
          <div className="flex items-center gap-2 relative">
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleViewSwitch('edit')}
              disabled={isPacking}
              className="h-9 w-9 p-0 !px-0 !py-0 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
              title={t('toolbar.backConfigure')}
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>

            <div className="relative">
              <Button
                size="sm"
                onClick={() => setIsConvertMenuOpen(!isConvertMenuOpen)}
                disabled={isConverting}
                className={`h-8 text-xs px-3 bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 shadow-sm flex items-center gap-2 ${
                  isConvertMenuOpen ? 'ring-2 ring-indigo-500/20' : ''
                }`}
              >
                {isConverting ? t('toolbar.converting') : t('toolbar.convert')}
                <ChevronDown className={`w-3 h-3 transition-transform ${isConvertMenuOpen ? 'rotate-180' : ''}`} />
              </Button>

              <AnimatePresence>
                {isConvertMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setIsConvertMenuOpen(false)} />
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 8, scale: 0.95 }}
                      transition={{ duration: 0.1 }}
                      className="absolute right-0 top-full mt-2 w-64 bg-white dark:bg-zinc-900 rounded-xl shadow-xl border border-zinc-200 dark:border-zinc-800 p-4 z-50 flex flex-col gap-4"
                    >
                      <div className="space-y-3">
                        <div className="space-y-1">
                          <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                            {t('toolbar.engine')}
                          </label>
                          <select
                            disabled
                            className="w-full h-8 text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded px-2 outline-none disabled:opacity-80"
                          >
                            <option>{t('toolbar.typstPipeline')}</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                            {t('toolbar.format')}
                          </label>
                          <select
                            disabled
                            className="w-full h-8 text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded px-2 outline-none disabled:opacity-80"
                          >
                            <option>{t('toolbar.pdfViaTypst')}</option>
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                            {t('toolbar.profile')}
                          </label>
                          <select
                            value={selectedProfile}
                            onChange={(event) => onProfileChange(event.target.value)}
                            className="w-full h-8 text-xs bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded px-2 outline-none focus:border-indigo-500 transition-colors"
                          >
                            {profiles.length === 0 ? (
                              <option value="typst/default">{t('toolbar.defaultProfile')}</option>
                            ) : (
                              profiles.map((profile) => (
                                <option key={profile} value={profile}>
                                  {profile}
                                </option>
                              ))
                            )}
                          </select>
                        </div>

                        <div className="space-y-1">
                          <label className="text-[10px] font-medium text-zinc-500 uppercase tracking-wider">
                            {t('toolbar.outputFile')}
                          </label>
                          <div className="flex items-center gap-2 h-8 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded px-2">
                            <Folder className="w-3 h-3 text-zinc-400" />
                            <input
                              type="text"
                              value={outputFileName}
                              onChange={(event) => onOutputFileNameChange(event.target.value)}
                              className="flex-1 bg-transparent text-xs outline-none text-zinc-700 dark:text-zinc-300"
                            />
                          </div>
                        </div>
                      </div>

                      <Button
                        size="sm"
                        onClick={() => {
                          handleConvert();
                          setIsConvertMenuOpen(false);
                        }}
                        isLoading={isConverting}
                        className="w-full h-8 text-xs bg-indigo-600 text-white hover:bg-indigo-500 shadow-sm"
                      >
                        {t('toolbar.startExport')}
                      </Button>
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
