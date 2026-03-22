import React from 'react';
import { FolderOpen, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DesktopSettings } from '../../../shared/types';
import { Button } from '../../Button';
import { Input } from '../../ui/input';
import { Progress } from '../../ui/progress';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { Slider } from '../../ui/slider';
import { Switch } from '../../ui/switch';
import { SettingsChangeHandler } from '../types';

interface SettingsStorageTabProps {
  settings: DesktopSettings;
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

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
      <div>
        <h3 className="mb-1 text-lg font-medium text-zinc-900 dark:text-zinc-100">
          {t('settings.storage.workspaceTitle')}
        </h3>
        <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
          {t('settings.storage.workspaceDescription')}
        </p>

        <div className="flex gap-2">
          <Input
            type="text"
            value={settings.workspacePath}
            onChange={(event) => onChange('workspacePath', event.target.value)}
            className="flex-1 bg-zinc-50 font-mono text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300"
          />
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0"
            onClick={() => void onPickWorkspaceRoot()}
          >
            <FolderOpen className="mr-2 w-4 h-4" /> {t('settings.actions.browse')}
          </Button>
        </div>
      </div>

      <div className="space-y-6 border-t border-zinc-100 pt-6 dark:border-zinc-800">
        <div>
          <div className="mb-2 flex items-center justify-between">
            <h4 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {t('settings.storage.historyRetention')}
            </h4>
            <Switch
              checked={settings.keepHistory}
              onCheckedChange={(checked) => onChange('keepHistory', checked)}
            />
          </div>

          <Select
            disabled={!settings.keepHistory}
            value={String(settings.historyRetentionCount)}
            onValueChange={(value) => onChange('historyRetentionCount', parseInt(value, 10))}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="5">{t('settings.storage.historyOptions.last5')}</SelectItem>
              <SelectItem value="10">{t('settings.storage.historyOptions.last10')}</SelectItem>
              <SelectItem value="20">{t('settings.storage.historyOptions.last20')}</SelectItem>
              <SelectItem value="50">{t('settings.storage.historyOptions.last50')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                {t('settings.storage.storageLimit')}
              </span>
              <p className="text-xs text-zinc-500">
                {t('settings.storage.storageLimitDescription')}
              </p>
            </div>
            <span className="text-sm font-mono font-bold text-zinc-900 dark:text-zinc-100">
              {settings.storageLimitGB} GB
            </span>
          </div>

          <Slider
            min={1}
            max={20}
            step={1}
            value={[settings.storageLimitGB]}
            onValueChange={(value) => onChange('storageLimitGB', value[0] ?? 1)}
          />

          <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-800/50">
            <div className="mb-2 flex justify-between text-xs">
              <span className="text-zinc-500">{t('settings.storage.currentUsage')}</span>
              <span className="font-mono text-zinc-700 dark:text-zinc-300">
                {cacheUsedMB} MB / {cacheLimitMB} MB
              </span>
            </div>
            <div className="mb-3 text-[11px] text-zinc-500 dark:text-zinc-400">
              {t('settings.storage.cachedWorkspaceCount', {
                count: cacheWorkspaceCount,
              })}
            </div>
            <Progress className="mb-4 h-2" value={cachePercent} />
            <Button
              variant="destructive"
              size="sm"
              onClick={() => void onClearCache()}
              isLoading={isClearingCache}
              className="w-full border border-red-200 bg-red-50 text-red-600 hover:bg-red-100 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-400 dark:hover:bg-red-900/40"
            >
              <Trash2 className="mr-2 w-3 h-3" />
              {t('settings.storage.clearCache')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
