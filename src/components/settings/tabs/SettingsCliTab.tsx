import React from 'react';
import { FileCode2, FolderOpen, Terminal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  getDesktopSettingAnchorId,
  getDesktopSettingSchema,
  getSettingsSectionSchema,
} from '../../../shared/settings-schema';
import { DesktopSettings } from '../../../shared/types';
import { Button } from '../../Button';
import { Input } from '../../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select';
import { Switch } from '../../ui/switch';
import {
  SettingsField,
  SettingsPage,
  SettingsPathField,
  SettingsSection,
  SettingsToggleRow,
} from '../SettingsLayout';
import { SettingsChangeHandler } from '../types';

interface SettingsCliTabProps {
  settings: DesktopSettings;
  highlightedSettingKey?: keyof DesktopSettings | null;
  onChange: SettingsChangeHandler;
  onPickCliConfigPath: () => Promise<void>;
  onPickDefaultBibliography: () => Promise<void>;
  onPickDefaultTemplate: () => Promise<void>;
}

export const SettingsCliTab: React.FC<SettingsCliTabProps> = ({
  settings,
  highlightedSettingKey = null,
  onChange,
  onPickCliConfigPath,
  onPickDefaultBibliography,
  onPickDefaultTemplate,
}) => {
  const { t } = useTranslation();
  const globalSection = getSettingsSectionSchema('cli.global');
  const packSection = getSettingsSectionSchema('cli.pack');
  const convertSection = getSettingsSectionSchema('cli.convert');
  const defaultsSection = getSettingsSectionSchema('cli.defaults');
  const configField = getDesktopSettingSchema('cliConfigPath');
  const logLevelField = getDesktopSettingSchema('cliLogLevel');
  const debugModeField = getDesktopSettingSchema('cliDebugMode');
  const packParentDepthField = getDesktopSettingSchema('cliPackParentDepth');
  const packStrictField = getDesktopSettingSchema('cliPackStrict');
  const packAllowMissingField = getDesktopSettingSchema('cliPackAllowMissing');
  const convertPipelineField = getDesktopSettingSchema('cliConvertPipeline');
  const keepTypstField = getDesktopSettingSchema('cliKeepIntermediateTypst');
  const bibliographyField = getDesktopSettingSchema('defaultBibliographyPath');
  const templateField = getDesktopSettingSchema('defaultTemplatePath');
  const isHighlighted = (key: keyof DesktopSettings): boolean => highlightedSettingKey === key;

  return (
    <SettingsPage>
      <SettingsSection
        title={globalSection.titleKey ? t(globalSection.titleKey) : undefined}
        icon={Terminal}
      >
        <SettingsPathField
          id={getDesktopSettingAnchorId('cliConfigPath')}
          label={t(configField.labelKey)}
          description={configField.descriptionKey ? t(configField.descriptionKey) : undefined}
          value={settings.cliConfigPath}
          highlighted={isHighlighted('cliConfigPath')}
          onValueChange={(value) => onChange('cliConfigPath', value)}
          placeholder={t('settings.cli.configPathPlaceholder')}
          actions={
            <Button
              variant="secondary"
              size="sm"
              title={t('settings.actions.browse')}
              onClick={() => void onPickCliConfigPath()}
            >
              <FolderOpen className="mr-2 h-4 w-4" />
              {t('settings.actions.browse')}
            </Button>
          }
        />

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <SettingsField
            id={getDesktopSettingAnchorId('cliLogLevel')}
            label={t(logLevelField.labelKey)}
            description={logLevelField.descriptionKey ? t(logLevelField.descriptionKey) : undefined}
            highlighted={isHighlighted('cliLogLevel')}
          >
            <Select
              value={settings.cliLogLevel}
              onValueChange={(value) => onChange('cliLogLevel', value)}
            >
              <SelectTrigger className="bg-zinc-50 dark:bg-zinc-900">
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
          </SettingsField>

          <SettingsToggleRow
            id={getDesktopSettingAnchorId('cliDebugMode')}
            title={t(debugModeField.labelKey)}
            description={
              debugModeField.descriptionKey ? t(debugModeField.descriptionKey) : undefined
            }
            highlighted={isHighlighted('cliDebugMode')}
            control={
              <Switch
                checked={settings.cliDebugMode}
                onCheckedChange={(checked) => onChange('cliDebugMode', checked)}
              />
            }
            className="h-full"
          />
        </div>
      </SettingsSection>

      <SettingsSection title={packSection.titleKey ? t(packSection.titleKey) : undefined}>
        <SettingsField
          id={getDesktopSettingAnchorId('cliPackParentDepth')}
          label={t(packParentDepthField.labelKey)}
          description={
            packParentDepthField.descriptionKey ? t(packParentDepthField.descriptionKey) : undefined
          }
          highlighted={isHighlighted('cliPackParentDepth')}
        >
          <Input
            type="number"
            min={packParentDepthField.min}
            max={packParentDepthField.max}
            value={settings.cliPackParentDepth}
            onChange={(event) =>
              onChange(
                'cliPackParentDepth',
                Math.max(0, Math.min(10, Number(event.target.value) || 0)),
              )
            }
            className="w-full bg-zinc-50 dark:bg-zinc-900"
          />
        </SettingsField>

        <SettingsToggleRow
          id={getDesktopSettingAnchorId('cliPackStrict')}
          title={t(packStrictField.labelKey)}
          description={
            packStrictField.descriptionKey ? t(packStrictField.descriptionKey) : undefined
          }
          highlighted={isHighlighted('cliPackStrict')}
          control={
            <Switch
              checked={settings.cliPackStrict}
              onCheckedChange={(checked) => onChange('cliPackStrict', checked)}
            />
          }
        />

        <SettingsToggleRow
          id={getDesktopSettingAnchorId('cliPackAllowMissing')}
          title={t(packAllowMissingField.labelKey)}
          description={
            packAllowMissingField.descriptionKey
              ? t(packAllowMissingField.descriptionKey)
              : undefined
          }
          highlighted={isHighlighted('cliPackAllowMissing')}
          control={
            <Switch
              checked={settings.cliPackAllowMissing}
              onCheckedChange={(checked) => onChange('cliPackAllowMissing', checked)}
            />
          }
        />
      </SettingsSection>

      <SettingsSection title={convertSection.titleKey ? t(convertSection.titleKey) : undefined}>
        <SettingsField
          id={getDesktopSettingAnchorId('cliConvertPipeline')}
          label={t(convertPipelineField.labelKey)}
          description={
            convertPipelineField.descriptionKey ? t(convertPipelineField.descriptionKey) : undefined
          }
          highlighted={isHighlighted('cliConvertPipeline')}
        >
          <Input
            type="text"
            value={settings.cliConvertPipeline}
            onChange={(event) => onChange('cliConvertPipeline', event.target.value)}
            className="w-full bg-zinc-50 font-mono dark:bg-zinc-900"
          />
        </SettingsField>

        <SettingsToggleRow
          id={getDesktopSettingAnchorId('cliKeepIntermediateTypst')}
          title={t(keepTypstField.labelKey)}
          description={keepTypstField.descriptionKey ? t(keepTypstField.descriptionKey) : undefined}
          highlighted={isHighlighted('cliKeepIntermediateTypst')}
          control={
            <Switch
              checked={settings.cliKeepIntermediateTypst}
              onCheckedChange={(checked) => onChange('cliKeepIntermediateTypst', checked)}
            />
          }
        />
      </SettingsSection>

      <SettingsSection
        title={defaultsSection.titleKey ? t(defaultsSection.titleKey) : undefined}
        icon={FileCode2}
      >
        <SettingsPathField
          id={getDesktopSettingAnchorId('defaultBibliographyPath')}
          label={t(bibliographyField.labelKey)}
          description={
            bibliographyField.descriptionKey ? t(bibliographyField.descriptionKey) : undefined
          }
          value={settings.defaultBibliographyPath}
          highlighted={isHighlighted('defaultBibliographyPath')}
          onValueChange={(value) => onChange('defaultBibliographyPath', value)}
          placeholder={t('settings.cli.defaultBibliographyPlaceholder')}
          actions={
            <Button
              variant="secondary"
              size="sm"
              title={t('settings.actions.browse')}
              onClick={() => void onPickDefaultBibliography()}
            >
              <FolderOpen className="mr-2 h-4 w-4" />
              {t('settings.actions.browse')}
            </Button>
          }
        />

        <SettingsPathField
          id={getDesktopSettingAnchorId('defaultTemplatePath')}
          label={t(templateField.labelKey)}
          description={templateField.descriptionKey ? t(templateField.descriptionKey) : undefined}
          value={settings.defaultTemplatePath}
          highlighted={isHighlighted('defaultTemplatePath')}
          onValueChange={(value) => onChange('defaultTemplatePath', value)}
          placeholder={t('settings.cli.defaultTemplatePlaceholder')}
          actions={
            <Button
              variant="secondary"
              size="sm"
              title={t('settings.actions.browse')}
              onClick={() => void onPickDefaultTemplate()}
            >
              <FolderOpen className="mr-2 h-4 w-4" />
              {t('settings.actions.browse')}
            </Button>
          }
        />
      </SettingsSection>
    </SettingsPage>
  );
};
