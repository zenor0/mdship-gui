import React from 'react';
import { ArrowUpRight, Cpu, HardDrive, Info, Monitor, Search, Terminal } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SETTINGS_TAB_SCHEMA } from '../../shared/settings-schema';
import { Input } from '../ui/input';
import { TabsList, TabsTrigger } from '../ui/tabs';
import { SettingsSidebarProps } from './types';

export const SettingsSidebar: React.FC<SettingsSidebarProps> = ({
  searchQuery,
  onSearchQueryChange,
  onSearchKeyDown,
  isSearchOpen,
  searchResults,
  onSelectSearchResult,
  onHeaderMouseDown,
}) => {
  const { t } = useTranslation();

  const primaryTabs = SETTINGS_TAB_SCHEMA.filter((tab) => tab.id !== 'about').map((tab) => ({
    value: tab.id,
    label: t(tab.labelKey),
    icon:
      tab.id === 'general'
        ? Monitor
        : tab.id === 'storage'
          ? HardDrive
          : tab.id === 'runtime'
            ? Cpu
            : Terminal,
  }));

  const secondaryTabs = SETTINGS_TAB_SCHEMA.filter((tab) => tab.id === 'about').map((tab) => ({
    value: tab.id,
    label: t(tab.labelKey),
    icon: Info,
  }));

  return (
    <div className="flex w-64 flex-col border-r border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div
        className="border-b border-zinc-200 px-6 py-5 dark:border-zinc-800"
        onMouseDown={onHeaderMouseDown}
      >
        <h2 className="text-xl font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          {t('settings.title')}
        </h2>
      </div>

      <nav className="relative flex h-full flex-1 flex-col overflow-hidden px-4 py-4">
        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
          <Input
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            onKeyDown={onSearchKeyDown}
            placeholder={t('settings.search.placeholder')}
            className="h-10 rounded-xl border-zinc-200 bg-white pl-10 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
          />

          {isSearchOpen ? (
            <div className="absolute inset-x-0 top-full z-30 mt-2 overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900">
              {searchResults.length > 0 ? (
                <div className="max-h-72 overflow-y-auto">
                  {searchResults.map((result) => (
                    <button
                      key={result.key}
                      type="button"
                      onClick={() => onSelectSearchResult(result.key)}
                      className="flex w-full items-start justify-between gap-3 border-b border-zinc-100 px-4 py-3 text-left transition-colors last:border-b-0 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-950"
                    >
                      <div className="min-w-0">
                        {result.sectionTitle ? (
                          <div className="text-[11px] text-zinc-400 dark:text-zinc-500">
                            {result.sectionTitle}
                          </div>
                        ) : null}
                        <div className="mt-0.5 text-sm font-medium text-zinc-950 dark:text-zinc-50">
                          {result.label}
                        </div>
                        {result.description ? (
                          <p className="mt-1 text-xs leading-5 text-zinc-500 dark:text-zinc-400">
                            {result.description}
                          </p>
                        ) : null}
                      </div>
                      <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    </button>
                  ))}
                </div>
              ) : (
                <div className="px-4 py-4 text-sm text-zinc-500 dark:text-zinc-400">
                  {t('settings.search.noResults')}
                </div>
              )}
            </div>
          ) : null}
        </div>

        <TabsList
          orientation="vertical"
          className="flex h-auto w-full flex-col items-stretch gap-1 bg-transparent p-0"
        >
          {primaryTabs.map((tab) => {
            const Icon = tab.icon;

            return (
              <TabsTrigger
                key={tab.value}
                value={tab.value}
                className="justify-start gap-3 px-4 py-3 text-sm"
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </TabsTrigger>
            );
          })}
        </TabsList>

        <div className="flex-1" />

        <div className="mt-4 border-t border-zinc-200 pt-4 dark:border-zinc-800">
          <TabsList
            orientation="vertical"
            className="flex h-auto w-full flex-col items-stretch gap-1 bg-transparent p-0"
          >
            {secondaryTabs.map((tab) => {
              const Icon = tab.icon;

              return (
                <TabsTrigger
                  key={tab.value}
                  value={tab.value}
                  className="justify-start gap-3 px-4 py-3 text-sm"
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </div>
      </nav>
    </div>
  );
};
