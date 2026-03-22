import React from 'react';
import { FolderOpen, HardDrive, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getDesktopSettingAnchorId,
  getDesktopSettingSchema,
  getSettingsSectionSchema,
} from '../../../shared/settings-schema';
import { DesktopSettings } from '../../../shared/types';
import { Button } from '../../Button';
import { Progress } from '../../ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { Slider } from '../../ui/slider';
import { Switch } from '../../ui/switch';
import {
  SettingsField,
  SettingsPage,
  SettingsPathField,
  SettingsSection,
  SettingsToggleRow,
} from '../SettingsLayout';
import { SettingsChangeHandler } from '../types';

interface SettingsStorageTabProps {
  settings: DesktopSettings;
  highlightedSettingKey?: keyof DesktopSettings | null;
  cacheUsedMB: number;
  cacheLimitMB: number;
  cachePercent: number;
  cacheWorkspaceCount: number;
  isClearingCache: boolean;
  onChange: SettingsChangeHandler;
  onPickWorkspaceRoot: () => Promise<void>;
  onClearCache: () => Promise<void>;
}

export const SettingsStorageTab: React.FC<SettingsStorageTabProps> = ({
  settings,
  highlightedSettingKey = null,
  cacheUsedMB,
  cacheLimitMB,
  cachePercent,
  cacheWorkspaceCount,
  isClearingCache,
  onChange,
  onPickWorkspaceRoot,
  onClearCache,
}) => {
  const { t } = useTranslation();
  const workspaceSection = getSettingsSectionSchema('storage.workspace');
  const limitSection = getSettingsSectionSchema('storage.limit');
  const workspaceField = getDesktopSettingSchema('workspacePath');
  const historyField = getDesktopSettingSchema('keepHistory');
  const historyCountField = getDesktopSettingSchema('historyRetentionCount');
  const storageLimitField = getDesktopSettingSchema('storageLimitGB');
  const isHighlighted = (key: keyof DesktopSettings): boolean => highlightedSettingKey === key;

  return (
    <SettingsPage>
      <SettingsSection
        title={workspaceSection.titleKey ? t(workspaceSection.titleKey) : undefined}
        description={
          workspaceSection.descriptionKey ? t(workspaceSection.descriptionKey) : undefined
        }
        icon={FolderOpen}
      >
        <SettingsPathField
          id={getDesktopSettingAnchorId('workspacePath')}
          label={t(workspaceField.labelKey)}
          description={workspaceField.descriptionKey ? t(workspaceField.descriptionKey) : undefined}
          value={settings.workspacePath}
          highlighted={isHighlighted('workspacePath')}
          onValueChange={(value) => onChange('workspacePath', value)}
          actions={
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0"
              onClick={() => void onPickWorkspaceRoot()}
            >
              <FolderOpen className="mr-2 h-4 w-4" />
              {t('settings.actions.browse')}
            </Button>
          }
        />
      </SettingsSection>

      <SettingsSection>
        <SettingsToggleRow
          id={getDesktopSettingAnchorId('keepHistory')}
          title={t(historyField.labelKey)}
          description={historyField.descriptionKey ? t(historyField.descriptionKey) : undefined}
          highlighted={isHighlighted('keepHistory')}
          control={
            <Switch
              checked={settings.keepHistory}
              onCheckedChange={(checked) => onChange('keepHistory', checked)}
            />
          }
        />

        <SettingsField
          id={getDesktopSettingAnchorId('historyRetentionCount')}
          label={t(historyCountField.labelKey)}
          description={
            historyCountField.descriptionKey ? t(historyCountField.descriptionKey) : undefined
          }
          highlighted={isHighlighted('historyRetentionCount')}
          className="max-w-xs"
        >
          <Select
            disabled={!settings.keepHistory}
            value={String(settings.historyRetentionCount)}
            onValueChange={(value) => onChange('historyRetentionCount', parseInt(value, 10))}
          >
            <SelectTrigger
              aria-label={t(historyCountField.labelKey)}
              className="bg-zinc-50 dark:bg-zinc-900"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="5">{t('settings.storage.historyOptions.last5')}</SelectItem>
              <SelectItem value="10">{t('settings.storage.historyOptions.last10')}</SelectItem>
              <SelectItem value="20">{t('settings.storage.historyOptions.last20')}</SelectItem>
              <SelectItem value="50">{t('settings.storage.historyOptions.last50')}</SelectItem>
            </SelectContent>
          </Select>
        </SettingsField>
      </SettingsSection>

      <SettingsSection
        title={limitSection.titleKey ? t(limitSection.titleKey) : undefined}
        description={limitSection.descriptionKey ? t(limitSection.descriptionKey) : undefined}
        icon={HardDrive}
      >
        <SettingsField
          id={getDesktopSettingAnchorId('storageLimitGB')}
          label={t(storageLimitField.labelKey)}
          description={
            storageLimitField.descriptionKey ? t(storageLimitField.descriptionKey) : undefined
          }
          highlighted={isHighlighted('storageLimitGB')}
        >
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-zinc-950 dark:text-zinc-50">
                  {t('settings.storage.currentUsage')}
                </p>
                <p className="text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                  {t('settings.storage.cachedWorkspaceCount', {
                    count: cacheWorkspaceCount,
                  })}
                </p>
              </div>
              <span className="text-sm font-semibold tabular-nums text-zinc-950 dark:text-zinc-50">
                {settings.storageLimitGB} GB
              </span>
            </div>

            <Slider
              min={storageLimitField.min}
              max={storageLimitField.max}
              step={1}
              value={[settings.storageLimitGB]}
              onValueChange={(value) => onChange('storageLimitGB', value[0] ?? 1)}
            />

            <div className="space-y-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              <div className="flex justify-between gap-4 text-xs">
                <span className="text-zinc-500 dark:text-zinc-400">
                  {t('settings.storage.currentUsage')}
                </span>
                <span className="font-mono text-zinc-700 dark:text-zinc-300">
                  {cacheUsedMB} MB / {cacheLimitMB} MB
                </span>
              </div>
              <Progress className="h-2" value={cachePercent} />
              <Button
                variant="destructive"
                size="sm"
                onClick={() => void onClearCache()}
                isLoading={isClearingCache}
                className="w-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/40"
              >
                <Trash2 className="mr-2 h-3 w-3" />
                {t('settings.storage.clearCache')}
              </Button>
            </div>
          </div>
        </SettingsField>
      </SettingsSection>
    </SettingsPage>
  );
};
