import React from 'react';
import { Cpu, HardDrive, Info, Monitor, Terminal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TabsList, TabsTrigger } from '../ui/tabs';

export const SettingsSidebar: React.FC = () => {
  const { t } = useTranslation();

  return (
    <div className="flex w-64 flex-col border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950/50">
      <div className="p-6 pb-2">
        <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {t('settings.title')}
        </h2>
      </div>

      <nav className="flex h-full flex-1 flex-col overflow-hidden px-3 py-4">
        <TabsList
          orientation="vertical"
          className="flex h-auto w-full flex-col items-stretch gap-1 bg-transparent p-0"
        >
          <TabsTrigger value="general" className="justify-start gap-3 px-3 py-2.5">
            <Monitor className="w-4 h-4" /> {t('settings.tabs.general')}
          </TabsTrigger>
          <TabsTrigger value="storage" className="justify-start gap-3 px-3 py-2.5">
            <HardDrive className="w-4 h-4" /> {t('settings.tabs.storage')}
          </TabsTrigger>
          <TabsTrigger value="runtime" className="justify-start gap-3 px-3 py-2.5">
            <Cpu className="w-4 h-4" /> {t('settings.tabs.runtime')}
          </TabsTrigger>
          <TabsTrigger value="cli" className="justify-start gap-3 px-3 py-2.5">
            <Terminal className="w-4 h-4" /> {t('settings.tabs.cli')}
          </TabsTrigger>
        </TabsList>

        <div className="flex-1" />

        <div className="mt-2 border-t border-zinc-200 pt-2 dark:border-zinc-800">
          <TabsList
            orientation="vertical"
            className="flex h-auto w-full flex-col items-stretch bg-transparent p-0"
          >
            <TabsTrigger value="about" className="justify-start gap-3 px-3 py-2.5">
              <Info className="w-4 h-4" /> {t('settings.tabs.about')}
            </TabsTrigger>
          </TabsList>
        </div>
      </nav>
    </div>
  );
};
