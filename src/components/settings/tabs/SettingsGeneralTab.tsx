import React from 'react';
import { FolderOpen, Globe, Laptop, Moon, Palette, RotateCcw, Sun, Terminal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DesktopSettings } from '../../../shared/types';
import { cn } from '../../../lib/utils';
import { Button } from '../../Button';
import { Label } from '../../ui/label';
import { RadioGroup, RadioGroupItem } from '../../ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { Switch } from '../../ui/switch';
import { SettingsChangeHandler } from '../types';

interface SettingsGeneralTabProps {
  settings: DesktopSettings;
  onChange: SettingsChangeHandler;
  isOpeningDevtools: boolean;
  isOpeningLogDir: boolean;
  onOpenDevtools: () => Promise<void>;
  onOpenLogDir: () => Promise<void>;
  onRestoreDefaults: () => Promise<void>;
}

export const SettingsGeneralTab: React.FC<SettingsGeneralTabProps> = ({
  settings,
  onChange,
  isOpeningDevtools,
  isOpeningLogDir,
  onOpenDevtools,
  onOpenLogDir,
  onRestoreDefaults,
}) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
      <div>
        <h3 className="mb-4 flex items-center gap-2 text-lg font-medium text-zinc-900 dark:text-zinc-100">
          <Palette className="w-5 h-5" /> {t('settings.general.appearance')}
        </h3>
        <RadioGroup
          value={settings.theme}
          onValueChange={(value) => onChange('theme', value as DesktopSettings['theme'])}
          className="grid grid-cols-3 gap-4"
        >
          {[
            { id: 'light', label: t('settings.general.themes.light'), icon: Sun },
            { id: 'dark', label: t('settings.general.themes.dark'), icon: Moon },
            { id: 'system', label: t('settings.general.themes.system'), icon: Laptop },
          ].map((item) => {
            const isSelected = settings.theme === item.id;
            const Icon = item.icon;

            return (
              <Label
                key={item.id}
                htmlFor={`theme-${item.id}`}
                className={cn(
                  'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 py-4 transition-all',
                  isSelected
                    ? 'border-zinc-900 bg-zinc-50 text-zinc-900 dark:border-zinc-100 dark:bg-zinc-800 dark:text-zinc-100'
                    : 'border-zinc-200 bg-white text-zinc-500 hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-800/50',
                )}
              >
                <RadioGroupItem id={`theme-${item.id}`} value={item.id} className="sr-only" />
                <Icon className={cn('w-6 h-6', isSelected && 'fill-current')} />
                <span className="text-sm font-medium">{item.label}</span>
              </Label>
            );
          })}
        </RadioGroup>
      </div>

      <div className="border-t border-zinc-100 pt-6 dark:border-zinc-800">
        <h3 className="mb-4 flex items-center gap-2 text-lg font-medium text-zinc-900 dark:text-zinc-100">
          <Globe className="w-5 h-5" /> {t('settings.general.language')}
        </h3>
        <Select value={settings.language} onValueChange={(value) => onChange('language', value)}>
          <SelectTrigger className="h-10 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="system">{t('settings.general.languageOptions.system')}</SelectItem>
            <SelectItem value="en">{t('settings.general.languageOptions.en')}</SelectItem>
            <SelectItem value="zh">{t('settings.general.languageOptions.zh')}</SelectItem>
            <SelectItem value="ja">{t('settings.general.languageOptions.ja')}</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="border-t border-zinc-100 pt-6 dark:border-zinc-800">
        <h3 className="mb-2 text-lg font-medium text-zinc-900 dark:text-zinc-100">
          {t('settings.general.developerOptions')}
        </h3>
        <p className="mb-4 text-sm text-zinc-500 dark:text-zinc-400">
          {t('settings.general.developerDescription')}
        </p>

        <div className="flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {t('settings.general.debugPanel')}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t('settings.general.debugPanelDescription')}
            </p>
          </div>
          <Switch
            checked={settings.enableDebugPanel}
            onCheckedChange={(checked) => onChange('enableDebugPanel', checked)}
          />
        </div>

        <div className="mt-3 flex items-center justify-between rounded-xl border border-zinc-200 bg-white px-4 py-3 dark:border-zinc-800 dark:bg-zinc-900">
          <div>
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {t('settings.general.runtimeCommandLogs')}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t('settings.general.runtimeCommandLogsDescription')}
            </p>
          </div>
          <Switch
            checked={settings.enableRuntimeCommandLogs}
            onCheckedChange={(checked) => onChange('enableRuntimeCommandLogs', checked)}
          />
        </div>

        <div className="mt-3 rounded-xl border border-zinc-200 bg-white px-4 py-4 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="mb-4">
            <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
              {t('settings.general.debugTools')}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {t('settings.general.debugToolsDescription')}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => void onOpenDevtools()}
              disabled={isOpeningDevtools}
              className="min-w-[12rem] justify-center"
            >
              <Terminal className="mr-2 w-4 h-4" />
              {isOpeningDevtools
                ? t('settings.general.openingDevtools')
                : t('settings.general.openDevtools')}
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void onOpenLogDir()}
              disabled={isOpeningLogDir}
              className="min-w-[12rem] justify-center"
            >
              <FolderOpen className="mr-2 w-4 h-4" />
              {isOpeningLogDir
                ? t('settings.general.openingLogFolder')
                : t('settings.general.openLogFolder')}
            </Button>
          </div>
        </div>
      </div>

      <div className="border-t border-zinc-100 pt-8 dark:border-zinc-800">
        <div className="rounded-xl border border-red-100 bg-red-50 p-6 dark:border-red-900/30 dark:bg-red-900/10">
          <h4 className="mb-1 text-sm font-semibold text-red-700 dark:text-red-400">
            {t('settings.general.dangerZone')}
          </h4>
          <p className="mb-4 text-xs text-red-600/70 dark:text-red-400/70">
            {t('settings.general.dangerZoneDescription')}
          </p>
          <Button
            variant="destructive"
            onClick={() => void onRestoreDefaults()}
            className="w-full justify-center"
          >
            <RotateCcw className="mr-2 w-4 h-4" /> {t('settings.general.restoreDefaults')}
          </Button>
        </div>
      </div>
    </div>
  );
};
