import React from 'react';
import { ExternalLink, Github, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { getSettingsSectionSchema } from '../../../shared/settings-schema';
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
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-900 text-white shadow-2xl dark:bg-zinc-100 dark:text-zinc-900">
          <span className="text-3xl font-bold tracking-tighter">MD</span>
        </div>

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
