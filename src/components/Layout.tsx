import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { TitleBar } from './TitleBar';
import { History, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from './Button';
import { WorkspaceHistoryEntry } from '../infrastructure/runtime';
import { cn } from '../lib/utils';
import { Badge } from './ui/badge';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from './ui/empty';
import { ScrollArea } from './ui/scroll-area';
import { Skeleton } from './ui/skeleton';

interface LayoutProps {
  children: React.ReactNode;
  onNavigateHome: () => void;
  onOpenSettings: () => void;
  isHistoryOpen: boolean;
  onToggleHistory: () => void;
  historyEntries: WorkspaceHistoryEntry[];
  isHistoryLoading: boolean;
  activeWorkspaceDir?: string | null;
  onSelectHistory: (entry: WorkspaceHistoryEntry) => void;
}

const formatRelativeTimestamp = (updatedAtUnixMs: number): string => {
  const diffMinutes = Math.round((updatedAtUnixMs - Date.now()) / 60000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

  if (Math.abs(diffMinutes) < 60) {
    return formatter.format(diffMinutes, 'minute');
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 48) {
    return formatter.format(diffHours, 'hour');
  }

  const diffDays = Math.round(diffHours / 24);
  return formatter.format(diffDays, 'day');
};

const formatBytes = (sizeBytes: number): string => {
  if (sizeBytes <= 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = sizeBytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const digits = value >= 10 || unitIndex === 0 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unitIndex]}`;
};

export const Layout: React.FC<LayoutProps> = ({
  children,
  onNavigateHome,
  onOpenSettings,
  isHistoryOpen,
  onToggleHistory,
  historyEntries,
  isHistoryLoading,
  activeWorkspaceDir,
  onSelectHistory,
}) => {
  const { t } = useTranslation();

  useEffect(() => {
    if (!isHistoryOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onToggleHistory();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isHistoryOpen, onToggleHistory]);

  const handleCloseHistory = () => {
    if (isHistoryOpen) {
      onToggleHistory();
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden border border-zinc-200/80 bg-zinc-50 font-sans text-zinc-900 shadow-2xl transition-colors duration-200 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
      <TitleBar
        onNavigateHome={onNavigateHome}
        onOpenSettings={onOpenSettings}
        onToggleHistory={onToggleHistory}
        isHistoryOpen={isHistoryOpen}
      />

      <div className="relative flex flex-1 overflow-hidden">
        <main className="relative flex-1 overflow-hidden bg-zinc-50 dark:bg-zinc-950">
          {children}
        </main>

        <AnimatePresence initial={false}>
          {isHistoryOpen ? (
            <>
              <motion.button
                key="history-backdrop"
                type="button"
                aria-label={t('layout.closeHistory')}
                onClick={handleCloseHistory}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="absolute inset-0 border-0 bg-zinc-950/10 p-0 backdrop-blur-[1px] dark:bg-black/30"
              />

              <motion.aside
                key="history-panel"
                role="complementary"
                aria-label={t('layout.recentWorkspaces')}
                initial={{ x: -28, opacity: 0, filter: 'blur(10px)' }}
                animate={{ x: 0, opacity: 1, filter: 'blur(0px)' }}
                exit={{ x: -24, opacity: 0, filter: 'blur(8px)' }}
                transition={{
                  x: { type: 'spring', stiffness: 360, damping: 30, mass: 0.9 },
                  opacity: { duration: 0.18, ease: 'easeOut' },
                  filter: { duration: 0.22, ease: 'easeOut' },
                }}
                className="absolute inset-y-0 left-0 flex w-[min(22rem,calc(100%-0.75rem))] max-w-full flex-col overflow-hidden border-r border-zinc-200 bg-white/95 shadow-xl backdrop-blur-xl dark:border-zinc-800 dark:bg-zinc-900/95"
              >
                <div className="border-b border-zinc-100 bg-gradient-to-b from-zinc-50 to-white px-4 py-3 dark:border-zinc-800 dark:from-zinc-900 dark:to-zinc-900/95">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex size-8 items-center justify-center rounded-lg bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900">
                        <History className="size-4" />
                      </div>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                          {t('layout.recentWorkspaces')}
                        </span>
                        <div className="mt-1">
                          <Badge variant="secondary">{historyEntries.length}</Badge>
                        </div>
                      </div>
                    </div>

                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={handleCloseHistory}
                      className="size-8 shrink-0 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                      aria-label={t('layout.closeHistory')}
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </div>

                <ScrollArea className="flex-1">
                  <div className="p-2">
                    {isHistoryLoading ? (
                      <div className="space-y-2 px-1 py-2">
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
                        {historyEntries.map((entry) => {
                          const isActive = activeWorkspaceDir === entry.path;

                          return (
                            <button
                              key={entry.path}
                              type="button"
                              onClick={() => onSelectHistory(entry)}
                              className={cn(
                                'group flex w-full flex-col gap-1 rounded-xl border p-3 text-left transition-colors',
                                isActive
                                  ? 'border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/80'
                                  : 'border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/50',
                              )}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-100">
                                  {entry.name}
                                </span>
                                <Badge variant="outline" className="shrink-0">
                                  {formatRelativeTimestamp(entry.updatedAtUnixMs)}
                                </Badge>
                              </div>
                              <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                {entry.path}
                              </p>
                              <p className="text-[10px] text-zinc-400 dark:text-zinc-500">
                                {formatBytes(entry.sizeBytes)}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </ScrollArea>
              </motion.aside>
            </>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
};
