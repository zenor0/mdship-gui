import React from 'react';
import { ExternalLink, Github, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getSettingsSectionSchema } from '../../../shared/settings-schema';
import { AppIcon } from '../../AppIcon';
import { Button } from '../../Button';
import { SettingsActions, SettingsPage, SettingsSection } from '../SettingsLayout';

export const SettingsAboutTab: React.FC = () => {
  const { t } = useTranslation();
  const aboutSection = getSettingsSectionSchema('about.info');

  return (
    <SettingsPage className="flex min-h-full flex-col justify-center">
      <SettingsSection
        title={aboutSection.titleKey ? t(aboutSection.titleKey) : undefined}
        description={aboutSection.descriptionKey ? t(aboutSection.descriptionKey) : undefined}
        icon={Info}
        className="text-center"
      >
        <AppIcon className="mx-auto size-20 rounded-xl shadow-2xl" alt={t('common.appName')} />

        <SettingsActions className="justify-center">
          <Button variant="outline" size="sm">
            {t('settings.about.checkUpdates')}
          </Button>
          <Button variant="secondary" size="sm">
            <Github className="mr-2 h-4 w-4" />
            {t('settings.about.github')}
          </Button>
        </SettingsActions>

        <div className="space-y-2 text-xs text-zinc-500 dark:text-zinc-400">
          <p>{t('settings.about.designedFor')}</p>
          <p>{t('settings.about.copyright')}</p>
          <a
            href="#"
            className="inline-flex items-center justify-center gap-1 transition-colors hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            {t('settings.about.license')}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </SettingsSection>
    </SettingsPage>
  );
};
