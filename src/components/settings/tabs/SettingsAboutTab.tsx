import React from 'react';
import { ExternalLink, Github } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '../../Button';

export const SettingsAboutTab: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div className="flex h-full flex-col items-center justify-center space-y-6 text-center animate-in fade-in slide-in-from-right-4 duration-300">
      <div className="mb-2 flex h-20 w-20 items-center justify-center rounded-2xl bg-zinc-900 text-white shadow-2xl dark:bg-zinc-100 dark:text-zinc-900">
        <span className="text-3xl font-bold tracking-tighter">MD</span>
      </div>

      <div>
        <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          {t('settings.about.product')}
        </h2>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">{t('settings.about.version')}</p>
      </div>

      <div className="flex gap-4">
        <Button variant="outline" size="sm">
          {t('settings.about.checkUpdates')}
        </Button>
        <Button variant="secondary" size="sm">
          <Github className="mr-2 w-4 h-4" /> {t('settings.about.github')}
        </Button>
      </div>

      <div className="my-6 w-full border-t border-zinc-100 dark:border-zinc-800" />

      <div className="space-y-2 text-xs text-zinc-400 dark:text-zinc-500">
        <p>{t('settings.about.designedFor')}</p>
        <p>{t('settings.about.copyright')}</p>
        <a
          href="#"
          className="flex items-center justify-center gap-1 transition-colors hover:text-zinc-600 dark:hover:text-zinc-300"
        >
          {t('settings.about.license')} <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
};
