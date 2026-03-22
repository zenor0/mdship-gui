import React from 'react';
import { FolderOpen, RefreshCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ManagedRuntimeTool,
  ManagedToolInstallProgress,
  formatManagedToolInstallProgressLine,
} from '../../../infrastructure/runtime';
import {
  ManagedToolInstallLocation,
  ManagedToolName,
  DesktopSettings,
} from '../../../shared/types';
import { Button } from '../../Button';
import { Badge } from '../../ui/badge';
import { Input } from '../../ui/input';
import { Progress } from '../../ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { Separator } from '../../ui/separator';
import { SettingsChangeHandler, RuntimePathSettingKey } from '../types';
import { buildOrderedManagedTools, toManagedToolName } from '../runtime-tools';

interface SettingsRuntimeTabProps {
  settings: DesktopSettings;
  managedTools: ManagedRuntimeTool[];
  isScanning: string | null;
  isScanningAll: boolean;
  isRefreshingManagedTools: boolean;
  installingToolNames: string[];
  installProgressByTool: Record<string, ManagedToolInstallProgress>;
  onChange: SettingsChangeHandler;
  onScanAll: () => Promise<void>;
  onRefreshManagedTools: () => Promise<void>;
  onPickRuntimePath: (valueKey: RuntimePathSettingKey) => Promise<void>;
  onScanPath: (valueKey: RuntimePathSettingKey) => Promise<void>;
  onPickToolInstallRoot: () => Promise<void>;
}

const getProgressPercent = (progress?: ManagedToolInstallProgress | null): number | null => {
  if (
    !progress ||
    progress.phase !== 'downloading' ||
    typeof progress.downloadedBytes !== 'number' ||
    typeof progress.totalBytes !== 'number' ||
    progress.totalBytes <= 0
  ) {
    return null;
  }

  return Math.max(0, Math.min(100, (progress.downloadedBytes / progress.totalBytes) * 100));
};

export const SettingsRuntimeTab: React.FC<SettingsRuntimeTabProps> = ({
  settings,
  managedTools,
  isScanning,
  isScanningAll,
  isRefreshingManagedTools,
  installingToolNames,
  installProgressByTool,
  onChange,
  onScanAll,
  onRefreshManagedTools,
  onPickRuntimePath,
  onScanPath,
  onPickToolInstallRoot,
}) => {
  const { t } = useTranslation();

  const getManagedToolLabel = (name: ManagedToolName): string => {
    if (name === 'mdship') return t('settings.runtime.mdship');
    if (name === 'pandoc') return t('settings.runtime.pandoc');
    return t('settings.runtime.typst');
  };

  const orderedManagedTools = buildOrderedManagedTools(managedTools);

  const PathConfig = ({ label, valueKey }: { label: string; valueKey: RuntimePathSettingKey }) => (
    <div className="space-y-2">
      <div className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
        {label}
      </div>
      <div className="flex gap-2">
        <Input
          type="text"
          value={settings[valueKey] as string}
          onChange={(event) => onChange(valueKey, event.target.value)}
          className="flex-1 bg-zinc-50 font-mono dark:bg-zinc-800"
        />
        <Button
          variant="secondary"
          size="sm"
          className="px-3"
          title={t('settings.actions.browse')}
          onClick={() => void onPickRuntimePath(valueKey)}
        >
          <FolderOpen className="w-4 h-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          className="px-3"
          title={t('settings.actions.autoDetect')}
          onClick={() => void onScanPath(valueKey)}
          isLoading={isScanning === valueKey}
        >
          <RefreshCcw className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
          {t('settings.runtime.environment')}
        </h3>
        <Button size="sm" onClick={() => void onScanAll()} isLoading={isScanningAll}>
          <RefreshCcw className="mr-2 w-3 h-3" /> {t('settings.runtime.autoDetectAll')}
        </Button>
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('settings.runtime.installLocation')}
          </label>
          <Select
            value={settings.toolInstallLocation}
            onValueChange={(value) =>
              onChange('toolInstallLocation', value as ManagedToolInstallLocation)
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="appData">
                {t('settings.runtime.installLocations.appData')}
              </SelectItem>
              <SelectItem value="userHome">
                {t('settings.runtime.installLocations.userHome')}
              </SelectItem>
              <SelectItem value="custom">
                {t('settings.runtime.installLocations.custom')}
              </SelectItem>
            </SelectContent>
          </Select>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('settings.runtime.installLocationHint')}
          </p>
        </div>

        {settings.toolInstallLocation === 'custom' ? (
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {t('settings.runtime.customInstallRoot')}
            </label>
            <div className="flex gap-2">
              <Input
                type="text"
                value={settings.toolInstallCustomRoot}
                onChange={(event) => onChange('toolInstallCustomRoot', event.target.value)}
                placeholder={t('settings.runtime.customInstallRootPlaceholder')}
                className="flex-1 bg-zinc-50 font-mono dark:bg-zinc-800"
              />
              <Button
                variant="secondary"
                size="sm"
                className="px-3"
                title={t('settings.actions.browse')}
                onClick={() => void onPickToolInstallRoot()}
              >
                <FolderOpen className="w-4 h-4" />
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between">
          <div>
            <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {t('settings.runtime.managedToolsTitle')}
            </h4>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t('settings.runtime.managedToolsDescription')}
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void onRefreshManagedTools()}
            isLoading={isRefreshingManagedTools}
          >
            <RefreshCcw className="mr-2 w-3 h-3" />
            {t('settings.runtime.refreshManagedTools')}
          </Button>
        </div>

        <div className="space-y-3">
          {orderedManagedTools.map((tool) => {
            const toolName = toManagedToolName(tool.name) || 'mdship';
            const isInstalling = installingToolNames.includes(tool.name);
            const progress = installProgressByTool[tool.name];
            const progressPercent = getProgressPercent(progress);

            return (
              <div
                key={tool.name}
                className="rounded-lg border border-zinc-200 bg-zinc-50/80 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/60"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                        {getManagedToolLabel(toolName)}
                      </span>
                      <Badge variant={tool.installed ? 'success' : 'warning'}>
                        {tool.installed
                          ? t('settings.runtime.managedStatusInstalled')
                          : t('settings.runtime.managedStatusMissing')}
                      </Badge>
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400">{tool.repo}</div>
                    {tool.version ? (
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        {t('settings.runtime.managedVersionLabel')}: {tool.version}
                      </div>
                    ) : null}
                    {tool.binaryPath ? (
                      <div className="break-all font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                        {tool.binaryPath}
                      </div>
                    ) : null}
                    {progress ? (
                      <div className="pt-1">
                        <div
                          className={
                            progress.status === 'failed'
                              ? 'text-[11px] text-red-600 dark:text-red-400'
                              : progress.status === 'completed'
                                ? 'text-[11px] text-emerald-600 dark:text-emerald-400'
                                : 'text-[11px] text-zinc-500 dark:text-zinc-400'
                          }
                        >
                          {formatManagedToolInstallProgressLine(t, progress)}
                        </div>
                        {progress.error ? (
                          <div className="mt-1 line-clamp-2 text-[11px] text-red-600 dark:text-red-400">
                            {progress.error}
                          </div>
                        ) : null}
                        {progressPercent !== null ? (
                          <Progress className="mt-2 h-1.5" value={progressPercent} />
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <Button
                    variant={tool.installed ? 'outline' : 'primary'}
                    size="sm"
                    isLoading={isInstalling}
                    onClick={() => void onInstallManagedToolsFlow([toolName])}
                  >
                    {tool.installed
                      ? t('settings.runtime.reinstallManagedTool')
                      : t('settings.runtime.installManagedTool')}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="space-y-4">
        <PathConfig label={t('settings.runtime.mdship')} valueKey="mdshipPath" />
        <Separator className="my-4" />
        <PathConfig label={t('settings.runtime.latex')} valueKey="latexPath" />
        <PathConfig label={t('settings.runtime.typst')} valueKey="typstPath" />
        <PathConfig label={t('settings.runtime.pandoc')} valueKey="pandocPath" />
        <PathConfig label={t('settings.runtime.mermaid')} valueKey="mermaidPath" />
      </div>
    </div>
  );
};
