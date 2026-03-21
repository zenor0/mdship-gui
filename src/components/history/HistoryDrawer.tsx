import React from 'react';
import { History, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { WorkspaceHistoryEntry } from '../../infrastructure/runtime';
import { Button } from '../Button';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from '../ui/drawer';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../ui/empty';
import { ScrollArea } from '../ui/scroll-area';
import { Skeleton } from '../ui/skeleton';
import { HistoryDrawerItem } from './HistoryDrawerItem';

interface HistoryDrawerProps {
  container: HTMLElement | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  historyEntries: WorkspaceHistoryEntry[];
  isHistoryLoading: boolean;
  activeWorkspaceDir?: string | null;
  onSelectHistory: (entry: WorkspaceHistoryEntry) => void;
}

export const HistoryDrawer: React.FC<HistoryDrawerProps> = ({
  container,
  open,
  onOpenChange,
  historyEntries,
  isHistoryLoading,
  activeWorkspaceDir,
  onSelectHistory,
}) => {
  const { t } = useTranslation();

  return (
    <Drawer open={open} onOpenChange={onOpenChange} direction="left" container={container}>
      <DrawerContent className="w-[min(22rem,calc(100%-0.75rem))] max-w-full overflow-hidden rounded-none">
        <DrawerHeader className="border-b border-zinc-100 px-4 py-3 text-left dark:border-zinc-800">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900">
                <History className="size-4" />
              </div>
              <div className="flex min-w-0 flex-col gap-0.5">
                <DrawerTitle className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  {t('layout.recentWorkspaces')}
                </DrawerTitle>
                <DrawerDescription className="text-xs text-zinc-500 dark:text-zinc-400">
                  {t('layout.historyCount', { count: historyEntries.length })}
                </DrawerDescription>
              </div>
            </div>

            <DrawerClose asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-8 shrink-0 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                aria-label={t('layout.closeHistory')}
              >
                <X className="size-4" />
              </Button>
            </DrawerClose>
          </div>
        </DrawerHeader>

        <ScrollArea className="flex-1">
          <div className="p-2 pr-3">
            {isHistoryLoading ? (
              <div className="flex flex-col gap-2 px-1 py-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="rounded-xl border border-zinc-200/80 bg-white/80 p-3 dark:border-zinc-800 dark:bg-zinc-900/60"
                  >
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="mt-3 h-3 w-full" />
                    <Skeleton className="mt-2 h-3 w-1/3" />
                  </div>
                ))}
              </div>
            ) : historyEntries.length === 0 ? (
              <Empty className="border-none bg-transparent shadow-none">
                <EmptyHeader>
                  <EmptyMedia>
                    <History className="size-5" />
                  </EmptyMedia>
                  <EmptyTitle>{t('layout.recentWorkspaces')}</EmptyTitle>
                  <EmptyDescription>{t('layout.emptyHistory')}</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <div className="flex flex-col gap-2">
                {historyEntries.map((entry) => (
                  <HistoryDrawerItem
                    key={entry.path}
                    entry={entry}
                    isActive={activeWorkspaceDir === entry.path}
                    onSelect={onSelectHistory}
                  />
                ))}
              </div>
            )}
          </div>
        </ScrollArea>
      </DrawerContent>
    </Drawer>
  );
};
