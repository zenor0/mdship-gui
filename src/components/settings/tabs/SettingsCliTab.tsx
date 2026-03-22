import React from 'react';
import { FolderOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DesktopSettings } from '../../../shared/types';
import { Button } from '../../Button';
import { Input } from '../../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { Separator } from '../../ui/separator';
import { Switch } from '../../ui/switch';
import { SettingsChangeHandler } from '../types';

interface SettingsCliTabProps {
  settings: DesktopSettings;
  onChange: SettingsChangeHandler;
  onPickCliConfigPath: () => Promise<void>;
  onPickDefaultBibliography: () => Promise<void>;
  onPickDefaultTemplate: () => Promise<void>;
}

export const SettingsCliTab: React.FC<SettingsCliTabProps> = ({
  settings,
  onChange,
  onPickCliConfigPath,
  onPickDefaultBibliography,
  onPickDefaultTemplate,
}) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
      <div className="space-y-4">
        <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">
          {t('settings.cli.globalOptionsTitle')}
        </h3>

        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('settings.cli.configPath')}
          </label>
          <div className="flex gap-2">
            <Input
              type="text"
              placeholder={t('settings.cli.configPathPlaceholder')}
              value={settings.cliConfigPath}
              onChange={(event) => onChange('cliConfigPath', event.target.value)}
              className="flex-1 bg-zinc-50 font-mono dark:bg-zinc-800"
            />
            <Button
              variant="secondary"
              size="sm"
              className="px-3"
              title={t('settings.actions.browse')}
              onClick={() => void onPickCliConfigPath()}
            >
              <FolderOpen className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('settings.cli.configPathHint')}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {t('settings.cli.logLevel')}
            </label>
            <Select
              value={settings.cliLogLevel}
              onValueChange={(value) => onChange('cliLogLevel', value)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="debug">{t('settings.cli.logLevels.debug')}</SelectItem>
                <SelectItem value="info">{t('settings.cli.logLevels.info')}</SelectItem>
                <SelectItem value="warn">{t('settings.cli.logLevels.warn')}</SelectItem>
                <SelectItem value="error">{t('settings.cli.logLevels.error')}</SelectItem>
                <SelectItem value="silent">{t('settings.cli.logLevels.silent')}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              {t('settings.cli.debugMode')}
            </label>
            <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
              <span className="text-xs text-zinc-600 dark:text-zinc-300">
                {t('settings.cli.debugModeHint')}
              </span>
              <Switch
                checked={settings.cliDebugMode}
                onCheckedChange={(checked) => onChange('cliDebugMode', checked)}
              />
            </div>
          </div>
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
          {t('settings.cli.packOptionsTitle')}
        </h3>

        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('settings.cli.packParentDepth')}
          </label>
          <Input
            type="number"
            min={0}
            max={10}
            value={settings.cliPackParentDepth}
            onChange={(event) =>
              onChange(
                'cliPackParentDepth',
                Math.max(0, Math.min(10, Number(event.target.value) || 0)),
              )
            }
            className="w-full bg-zinc-50 dark:bg-zinc-800"
          />
        </div>

        <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
          <span className="text-sm text-zinc-700 dark:text-zinc-200">
            {t('settings.cli.packStrict')}
          </span>
          <Switch
            checked={settings.cliPackStrict}
            onCheckedChange={(checked) => onChange('cliPackStrict', checked)}
          />
        </div>

        <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
          <span className="text-sm text-zinc-700 dark:text-zinc-200">
            {t('settings.cli.packAllowMissing')}
          </span>
          <Switch
            checked={settings.cliPackAllowMissing}
            onCheckedChange={(checked) => onChange('cliPackAllowMissing', checked)}
          />
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
          {t('settings.cli.convertOptionsTitle')}
        </h3>

        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('settings.cli.convertPipeline')}
          </label>
          <Input
            type="text"
            value={settings.cliConvertPipeline}
            onChange={(event) => onChange('cliConvertPipeline', event.target.value)}
            className="w-full bg-zinc-50 font-mono dark:bg-zinc-800"
          />
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('settings.cli.convertPipelineHint')}
          </p>
        </div>

        <div className="flex items-center justify-between rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 dark:border-zinc-700 dark:bg-zinc-800">
          <span className="text-sm text-zinc-700 dark:text-zinc-200">
            {t('settings.cli.keepTypstIntermediate')}
          </span>
          <Switch
            checked={settings.cliKeepIntermediateTypst}
            onCheckedChange={(checked) => onChange('cliKeepIntermediateTypst', checked)}
          />
        </div>
      </div>

      <Separator />

      <div className="space-y-4">
        <h3 className="text-base font-medium text-zinc-900 dark:text-zinc-100">
          {t('settings.cli.title')}
        </h3>

        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('settings.cli.defaultBibliography')}
          </label>
          <div className="flex gap-2">
            <Input
              type="text"
              placeholder={t('settings.cli.defaultBibliographyPlaceholder')}
              value={settings.defaultBibliographyPath}
              onChange={(event) => onChange('defaultBibliographyPath', event.target.value)}
              className="flex-1 bg-zinc-50 font-mono dark:bg-zinc-800"
            />
            <Button
              variant="secondary"
              size="sm"
              className="px-3"
              title={t('settings.actions.browse')}
              onClick={() => void onPickDefaultBibliography()}
            >
              <FolderOpen className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            {t('settings.cli.defaultTemplate')}
          </label>
          <div className="flex gap-2">
            <Input
              type="text"
              placeholder={t('settings.cli.defaultTemplatePlaceholder')}
              value={settings.defaultTemplatePath}
              onChange={(event) => onChange('defaultTemplatePath', event.target.value)}
              className="flex-1 bg-zinc-50 font-mono dark:bg-zinc-800"
            />
            <Button
              variant="secondary"
              size="sm"
              className="px-3"
              title={t('settings.actions.browse')}
              onClick={() => void onPickDefaultTemplate()}
            >
              <FolderOpen className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
