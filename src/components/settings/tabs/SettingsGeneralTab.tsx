import React from 'react';
import { FolderOpen, Laptop, Moon, Palette, RotateCcw, Sun, Terminal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getDesktopSettingAnchorId,
  getDesktopSettingSchema,
  getSettingsSectionSchema,
} from '../../../shared/settings-schema';
import { DesktopSettings } from '../../../shared/types';
import { cn } from '../../../lib/utils';
import { Button } from '../../Button';
import { RadioGroup, RadioGroupItem } from '../../ui/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { Switch } from '../../ui/switch';
import {
  SettingsActions,
  SettingsField,
  SettingsPage,
  SettingsSection,
  SettingsToggleRow,
} from '../SettingsLayout';
import { SettingsChangeHandler } from '../types';

interface SettingsGeneralTabProps {
  settings: DesktopSettings;
  highlightedSettingKey?: keyof DesktopSettings | null;
  onChange: SettingsChangeHandler;
  isOpeningDevtools: boolean;
  isOpeningLogDir: boolean;
  onOpenDevtools: () => Promise<void>;
  onOpenLogDir: () => Promise<void>;
  onRestoreDefaults: () => Promise<void>;
}

export const SettingsGeneralTab: React.FC<SettingsGeneralTabProps> = ({
  settings,
  highlightedSettingKey = null,
  onChange,
  isOpeningDevtools,
  isOpeningLogDir,
  onOpenDevtools,
  onOpenLogDir,
  onRestoreDefaults,
}) => {
  const { t } = useTranslation();
  const appearanceSection = getSettingsSectionSchema('general.appearance');
  const developerSection = getSettingsSectionSchema('general.developer');
  const dangerSection = getSettingsSectionSchema('general.danger');
  const themeField = getDesktopSettingSchema('theme');
  const languageField = getDesktopSettingSchema('language');
  const debugPanelField = getDesktopSettingSchema('enableDebugPanel');
  const runtimeLogsField = getDesktopSettingSchema('enableRuntimeCommandLogs');
  const isHighlighted = (key: keyof DesktopSettings): boolean => highlightedSettingKey === key;

  return (
    <SettingsPage>
      <SettingsSection
        title={appearanceSection.titleKey ? t(appearanceSection.titleKey) : undefined}
        icon={Palette}
      >
        <SettingsField
          id={getDesktopSettingAnchorId('theme')}
          label={t(themeField.labelKey)}
          description={themeField.descriptionKey ? t(themeField.descriptionKey) : undefined}
          highlighted={isHighlighted('theme')}
        >
          <RadioGroup
            value={settings.theme}
            onValueChange={(value) => onChange('theme', value as DesktopSettings['theme'])}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {[
              { id: 'light', label: t('settings.general.themes.light'), icon: Sun },
              { id: 'dark', label: t('settings.general.themes.dark'), icon: Moon },
              { id: 'system', label: t('settings.general.themes.system'), icon: Laptop },
            ].map((item) => {
              const isSelected = settings.theme === item.id;
              const Icon = item.icon;

              return (
                <label
                  key={item.id}
                  htmlFor={`theme-${item.id}`}
                  className={cn(
                    'flex min-h-32 cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border px-4 py-5 text-center transition-colors',
                    isSelected
                      ? 'border-zinc-900 bg-zinc-900 text-zinc-50 shadow-sm dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border-zinc-200 bg-zinc-50/80 text-zinc-600 hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:bg-zinc-900',
                  )}
                >
                  <RadioGroupItem id={`theme-${item.id}`} value={item.id} className="sr-only" />
                  <Icon className="h-6 w-6" />
                  <span className="text-sm font-medium">{item.label}</span>
                </label>
              );
            })}
          </RadioGroup>
        </SettingsField>

        <SettingsField
          id={getDesktopSettingAnchorId('language')}
          label={t(languageField.labelKey)}
          description={languageField.descriptionKey ? t(languageField.descriptionKey) : undefined}
          highlighted={isHighlighted('language')}
        >
          <Select value={settings.language} onValueChange={(value) => onChange('language', value)}>
            <SelectTrigger className="h-10 bg-zinc-50 dark:bg-zinc-900">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="system">{t('settings.general.languageOptions.system')}</SelectItem>
              <SelectItem value="en">{t('settings.general.languageOptions.en')}</SelectItem>
              <SelectItem value="zh">{t('settings.general.languageOptions.zh')}</SelectItem>
              <SelectItem value="ja">{t('settings.general.languageOptions.ja')}</SelectItem>
            </SelectContent>
          </Select>
        </SettingsField>
      </SettingsSection>

      <SettingsSection
        title={developerSection.titleKey ? t(developerSection.titleKey) : undefined}
        description={
          developerSection.descriptionKey ? t(developerSection.descriptionKey) : undefined
        }
        icon={Terminal}
      >
        <SettingsToggleRow
          id={getDesktopSettingAnchorId('enableDebugPanel')}
          title={t(debugPanelField.labelKey)}
          description={
            debugPanelField.descriptionKey ? t(debugPanelField.descriptionKey) : undefined
          }
          highlighted={isHighlighted('enableDebugPanel')}
          control={
            <Switch
              checked={settings.enableDebugPanel}
              onCheckedChange={(checked) => onChange('enableDebugPanel', checked)}
            />
          }
        />

        <SettingsToggleRow
          id={getDesktopSettingAnchorId('enableRuntimeCommandLogs')}
          title={t(runtimeLogsField.labelKey)}
          description={
            runtimeLogsField.descriptionKey ? t(runtimeLogsField.descriptionKey) : undefined
          }
          highlighted={isHighlighted('enableRuntimeCommandLogs')}
          control={
            <Switch
              checked={settings.enableRuntimeCommandLogs}
              onCheckedChange={(checked) => onChange('enableRuntimeCommandLogs', checked)}
            />
          }
        />

        <SettingsField
          label={t('settings.general.debugTools')}
          description={t('settings.general.debugToolsDescription')}
        >
          <SettingsActions>
            <Button
              type="button"
              variant="outline"
              onClick={() => void onOpenDevtools()}
              disabled={isOpeningDevtools}
              className="min-w-[12rem] justify-center"
            >
              <Terminal className="mr-2 h-4 w-4" />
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
              <FolderOpen className="mr-2 h-4 w-4" />
              {isOpeningLogDir
                ? t('settings.general.openingLogFolder')
                : t('settings.general.openLogFolder')}
            </Button>
          </SettingsActions>
        </SettingsField>
      </SettingsSection>

      <SettingsSection
        title={dangerSection.titleKey ? t(dangerSection.titleKey) : undefined}
        description={dangerSection.descriptionKey ? t(dangerSection.descriptionKey) : undefined}
        icon={RotateCcw}
        tone="danger"
        className="text-center"
        contentClassName="flex justify-center"
      >
        <Button
          variant="destructive"
          onClick={() => void onRestoreDefaults()}
          className="min-w-[13rem] justify-center"
        >
          <RotateCcw className="mr-2 h-4 w-4" />
          {t('settings.general.restoreDefaults')}
        </Button>
      </SettingsSection>
    </SettingsPage>
  );
};
