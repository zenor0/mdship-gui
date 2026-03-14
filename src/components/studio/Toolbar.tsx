import React from 'react';
import { Box, RotateCcw, ArrowRight, ArrowLeft, ChevronDown, Folder } from 'lucide-react';
import { Button } from '../Button';
import { ConvertTarget, ViewMode, ResourceItem } from '../../shared/types';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import { Label } from '../ui/label';
import { Switch } from '../ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Input } from '../ui/input';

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
  convertTarget: ConvertTarget;
  onConvertTargetChange: (value: ConvertTarget) => void;
  profiles: string[];
  selectedProfile: string;
  onProfileChange: (value: string) => void;
  outputFileName: string;
  onOutputFileNameChange: (value: string) => void;
  exportWithDialog: boolean;
  onExportWithDialogChange: (value: boolean) => void;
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
  convertTarget,
  onConvertTargetChange,
  profiles,
  selectedProfile,
  onProfileChange,
  outputFileName,
  onOutputFileNameChange,
  exportWithDialog,
  onExportWithDialogChange,
}) => {
  const { t } = useTranslation();
  const supportsProfile = convertTarget === 'pdf' || convertTarget === 'docx';
  const profileEnabled = supportsProfile && profiles.length > 0;
  const isFolderExport = convertTarget === 'packaged-folder';
  const startButtonLabel = isFolderExport
    ? t('toolbar.exportPackagedFolder')
    : t('toolbar.startExport');
  const targetLabelMap: Record<ConvertTarget, string> = {
    pdf: t('toolbar.targetPdf'),
    docx: t('toolbar.targetDocx'),
    html: t('toolbar.targetHtml'),
    epub: t('toolbar.targetEpub'),
    'packaged-folder': t('toolbar.targetPackagedFolder'),
  };
  const currentTargetLabel = targetLabelMap[convertTarget];

  return (
    <div className="h-12 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between px-4 bg-white dark:bg-zinc-950 shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
          <Box className="w-4 h-4" />
        </div>
        <div>
          {isEditingName ? (
            <Input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              onBlur={() => setIsEditingName(false)}
              onKeyDown={(e) => e.key === 'Enter' && setIsEditingName(false)}
              className="h-7 w-40 border-0 border-b rounded-none px-0 py-0.5 text-sm font-semibold bg-transparent focus-visible:ring-0 focus-visible:border-zinc-900 dark:focus-visible:border-zinc-100"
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
          <div className="grid h-9 grid-cols-[2.25rem_minmax(0,16rem)] items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => handleViewSwitch('edit')}
              disabled={isPacking}
              className="h-full w-full p-0 !px-0 !py-0 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
              title={t('toolbar.backConfigure')}
            >
              <ArrowLeft className="w-4 h-4" />
            </Button>

            <div className="relative h-full">
              <DropdownMenu open={isConvertMenuOpen} onOpenChange={setIsConvertMenuOpen}>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    disabled={isConverting}
                    className={`h-full w-full items-center justify-between px-3 border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800 shadow-sm ${
                      isConvertMenuOpen
                        ? 'rounded-b-none border-b-transparent shadow-none ring-2 ring-indigo-500/20'
                        : 'rounded-md'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2 leading-none">
                      <span className="shrink-0 text-[10px] uppercase tracking-wide text-zinc-500 dark:text-zinc-400">
                        {isConverting ? t('toolbar.converting') : t('toolbar.convert')}
                      </span>
                      <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-100">
                        {currentTargetLabel}
                      </span>
                    </span>
                    <ChevronDown
                      className={`w-3 h-3 shrink-0 transition-transform ${isConvertMenuOpen ? 'rotate-180' : ''}`}
                    />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  sideOffset={0}
                  className="w-64 rounded-t-none border-t-0 p-4 shadow-lg"
                >
                  <DropdownMenuLabel className="px-0 pb-2">
                    {t('toolbar.convert')}
                  </DropdownMenuLabel>

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <Label className="text-[10px]">{t('toolbar.exportTarget')}</Label>
                      <Select
                        value={convertTarget}
                        onValueChange={(value) => onConvertTargetChange(value as ConvertTarget)}
                      >
                        <SelectTrigger className="h-8 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="pdf">{t('toolbar.targetPdf')}</SelectItem>
                          <SelectItem value="docx">{t('toolbar.targetDocx')}</SelectItem>
                          <SelectItem value="html">{t('toolbar.targetHtml')}</SelectItem>
                          <SelectItem value="epub">{t('toolbar.targetEpub')}</SelectItem>
                          <SelectItem value="packaged-folder">
                            {t('toolbar.targetPackagedFolder')}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1">
                      <Label className="text-[10px]">{t('toolbar.profile')}</Label>
                      {profileEnabled ? (
                        <Select
                          value={selectedProfile || undefined}
                          onValueChange={onProfileChange}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder={t('toolbar.defaultProfile')} />
                          </SelectTrigger>
                          <SelectContent>
                            {profiles.map((profile) => (
                              <SelectItem key={profile} value={profile}>
                                {profile}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      ) : (
                        <Input
                          disabled
                          value={
                            supportsProfile
                              ? t('toolbar.noProfileAvailable')
                              : t('toolbar.profileNotRequired')
                          }
                          className="h-8 text-xs"
                        />
                      )}
                    </div>

                    {isFolderExport ? (
                      <div className="rounded-md border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/40 px-3 py-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                        {t('toolbar.packagedFolderHint')}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <Label className="text-[10px]">{t('toolbar.outputFile')}</Label>
                        <div className="relative">
                          <Folder className="w-3 h-3 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <Input
                            type="text"
                            value={outputFileName}
                            onChange={(event) => onOutputFileNameChange(event.target.value)}
                            className="h-8 text-xs pl-8"
                          />
                        </div>
                      </div>
                    )}

                    <div className="rounded-md border border-zinc-200 dark:border-zinc-700 px-3 py-2 flex items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-[11px] text-zinc-700 dark:text-zinc-300">
                          {t('toolbar.askExportPath')}
                        </p>
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400">
                          {t('toolbar.askExportPathHint')}
                        </p>
                      </div>
                      <Switch
                        checked={exportWithDialog}
                        onCheckedChange={onExportWithDialogChange}
                        aria-label={t('toolbar.askExportPath')}
                      />
                    </div>
                  </div>

                  <Button
                    size="sm"
                    onClick={() => {
                      handleConvert();
                      setIsConvertMenuOpen(false);
                    }}
                    isLoading={isConverting}
                    className="w-full h-8 text-xs bg-indigo-600 text-white hover:bg-indigo-500 shadow-sm mt-4"
                  >
                    {startButtonLabel}
                  </Button>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
