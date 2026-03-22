import React from 'react';
import { Cpu, FolderOpen, RefreshCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ManagedRuntimeTool,
  ManagedToolInstallProgress,
  formatManagedToolInstallProgressLine,
} from '../../../infrastructure/runtime';
import {
  getDesktopSettingAnchorId,
  getDesktopSettingSchema,
  getSettingsSectionSchema,
} from '../../../shared/settings-schema';
import {
  DesktopSettings,
  ManagedToolInstallLocation,
  ManagedToolName,
} from '../../../shared/types';
import { Button } from '../../Button';
import { Badge } from '../../ui/badge';
import { Progress } from '../../ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import {
  SettingsActions,
  SettingsField,
  SettingsList,
  SettingsPage,
  SettingsPathField,
  SettingsSection,
} from '../SettingsLayout';
import { buildOrderedManagedTools, toManagedToolName } from '../runtime-tools';
import { RuntimePathSettingKey, SettingsChangeHandler } from '../types';

interface SettingsRuntimeTabProps {
  settings: DesktopSettings;
  highlightedSettingKey?: keyof DesktopSettings | null;
  managedTools: ManagedRuntimeTool[];
  isScanning: string | null;
  isScanningAll: boolean;
  isRefreshingManagedTools: boolean;
  installingToolNames: string[];
  installProgressByTool: Record<string, ManagedToolInstallProgress>;
  onChange: SettingsChangeHandler;
  onScanAll: () => Promise<void>;
  onRefreshManagedTools: () => Promise<void>;
  onInstallManagedToolsFlow: (toolNames: ManagedToolName[]) => Promise<boolean>;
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
  highlightedSettingKey = null,
  managedTools,
  isScanning,
  isScanningAll,
  isRefreshingManagedTools,
  installingToolNames,
  installProgressByTool,
  onChange,
  onScanAll,
  onRefreshManagedTools,
  onInstallManagedToolsFlow,
  onPickRuntimePath,
  onScanPath,
  onPickToolInstallRoot,
}) => {
  const { t } = useTranslation();
  const environmentSection = getSettingsSectionSchema('runtime.environment');
  const managedToolsSection = getSettingsSectionSchema('runtime.managedTools');
  const installLocationField = getDesktopSettingSchema('toolInstallLocation');
  const customRootField = getDesktopSettingSchema('toolInstallCustomRoot');
  const mdshipField = getDesktopSettingSchema('mdshipPath');
  const latexField = getDesktopSettingSchema('latexPath');
  const typstField = getDesktopSettingSchema('typstPath');
  const pandocField = getDesktopSettingSchema('pandocPath');
  const mermaidField = getDesktopSettingSchema('mermaidPath');
  const isHighlighted = (key: keyof DesktopSettings): boolean => highlightedSettingKey === key;
  const isCustomInstallRoot = settings.toolInstallLocation === 'custom';

  const getManagedToolLabel = (name: ManagedToolName): string => {
    if (name === 'mdship') return t('settings.runtime.mdship');
    if (name === 'pandoc') return t('settings.runtime.pandoc');
    return t('settings.runtime.typst');
  };

  const orderedManagedTools = buildOrderedManagedTools(managedTools);

  const renderPathActions = (valueKey: RuntimePathSettingKey, enableAutoDetect = true) => (
    <SettingsActions className="gap-2">
      <Button
        variant="secondary"
        size="sm"
        title={t('settings.actions.browse')}
        onClick={() => void onPickRuntimePath(valueKey)}
      >
        <FolderOpen className="mr-2 h-4 w-4" />
        {t('settings.actions.browse')}
      </Button>
      {enableAutoDetect ? (
        <Button
          variant="outline"
          size="sm"
          title={t('settings.actions.autoDetect')}
          onClick={() => void onScanPath(valueKey)}
          isLoading={isScanning === valueKey}
        >
          <RefreshCcw className="mr-2 h-4 w-4" />
          {t('settings.actions.autoDetect')}
        </Button>
      ) : null}
    </SettingsActions>
  );

  return (
    <SettingsPage>
      <SettingsSection
        title={environmentSection.titleKey ? t(environmentSection.titleKey) : undefined}
        icon={Cpu}
        action={
          <Button size="sm" onClick={() => void onScanAll()} isLoading={isScanningAll}>
            <RefreshCcw className="mr-2 h-3 w-3" />
            {t('settings.runtime.autoDetectAll')}
          </Button>
        }
      >
        <SettingsField
          id={getDesktopSettingAnchorId('toolInstallLocation')}
          label={t(installLocationField.labelKey)}
          description={
            installLocationField.descriptionKey ? t(installLocationField.descriptionKey) : undefined
          }
          highlighted={isHighlighted('toolInstallLocation')}
        >
          <Select
            value={settings.toolInstallLocation}
            onValueChange={(value) =>
              onChange('toolInstallLocation', value as ManagedToolInstallLocation)
            }
          >
            <SelectTrigger className="bg-zinc-50 dark:bg-zinc-900">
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
        </SettingsField>

        <SettingsPathField
          id={getDesktopSettingAnchorId('toolInstallCustomRoot')}
          label={t(customRootField.labelKey)}
          description={
            customRootField.descriptionKey ? t(customRootField.descriptionKey) : undefined
          }
          value={settings.toolInstallCustomRoot}
          highlighted={isHighlighted('toolInstallCustomRoot')}
          onValueChange={(value) => onChange('toolInstallCustomRoot', value)}
          placeholder={t('settings.runtime.customInstallRootPlaceholder')}
          disabled={!isCustomInstallRoot}
          actions={
            <Button
              variant="secondary"
              size="sm"
              title={t('settings.actions.browse')}
              disabled={!isCustomInstallRoot}
              onClick={() => void onPickToolInstallRoot()}
            >
              <FolderOpen className="mr-2 h-4 w-4" />
              {t('settings.actions.browse')}
            </Button>
          }
        />

        <div className="space-y-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
          <SettingsPathField
            id={getDesktopSettingAnchorId('mdshipPath')}
            label={t(mdshipField.labelKey)}
            description={mdshipField.descriptionKey ? t(mdshipField.descriptionKey) : undefined}
            value={settings.mdshipPath}
            highlighted={isHighlighted('mdshipPath')}
            onValueChange={(value) => onChange('mdshipPath', value)}
            actions={renderPathActions('mdshipPath')}
          />
          <SettingsPathField
            id={getDesktopSettingAnchorId('latexPath')}
            label={t(latexField.labelKey)}
            description={latexField.descriptionKey ? t(latexField.descriptionKey) : undefined}
            value={settings.latexPath}
            highlighted={isHighlighted('latexPath')}
            onValueChange={(value) => onChange('latexPath', value)}
            actions={renderPathActions('latexPath', false)}
          />
          <SettingsPathField
            id={getDesktopSettingAnchorId('typstPath')}
            label={t(typstField.labelKey)}
            description={typstField.descriptionKey ? t(typstField.descriptionKey) : undefined}
            value={settings.typstPath}
            highlighted={isHighlighted('typstPath')}
            onValueChange={(value) => onChange('typstPath', value)}
            actions={renderPathActions('typstPath')}
          />
          <SettingsPathField
            id={getDesktopSettingAnchorId('pandocPath')}
            label={t(pandocField.labelKey)}
            description={pandocField.descriptionKey ? t(pandocField.descriptionKey) : undefined}
            value={settings.pandocPath}
            highlighted={isHighlighted('pandocPath')}
            onValueChange={(value) => onChange('pandocPath', value)}
            actions={renderPathActions('pandocPath')}
          />
          <SettingsPathField
            id={getDesktopSettingAnchorId('mermaidPath')}
            label={t(mermaidField.labelKey)}
            description={mermaidField.descriptionKey ? t(mermaidField.descriptionKey) : undefined}
            value={settings.mermaidPath}
            highlighted={isHighlighted('mermaidPath')}
            onValueChange={(value) => onChange('mermaidPath', value)}
            actions={renderPathActions('mermaidPath')}
          />
        </div>
      </SettingsSection>

      <SettingsSection
        title={managedToolsSection.titleKey ? t(managedToolsSection.titleKey) : undefined}
        description={
          managedToolsSection.descriptionKey ? t(managedToolsSection.descriptionKey) : undefined
        }
        action={
          <Button
            variant="outline"
            size="sm"
            onClick={() => void onRefreshManagedTools()}
            isLoading={isRefreshingManagedTools}
          >
            <RefreshCcw className="mr-2 h-3 w-3" />
            {t('settings.runtime.refreshManagedTools')}
          </Button>
        }
      >
        <SettingsList>
          {orderedManagedTools.map((tool) => {
            const toolName = toManagedToolName(tool.name) || 'mdship';
            const isInstalling = installingToolNames.includes(tool.name);
            const progress = installProgressByTool[tool.name];
            const progressPercent = getProgressPercent(progress);

            return (
              <div key={tool.name} className="py-4 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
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
        </SettingsList>
      </SettingsSection>
    </SettingsPage>
  );
};
