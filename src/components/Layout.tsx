import React from 'react';
import { TitleBar } from './TitleBar';
import { History, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from './ui/sheet';
import { Button } from './Button';
import { WorkspaceHistoryEntry } from '../infrastructure/runtime';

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

  return (
    <div className="h-full bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 flex flex-col overflow-hidden font-sans transition-colors duration-200 border border-zinc-200/80 dark:border-zinc-800 shadow-2xl">
      <TitleBar
        onNavigateHome={onNavigateHome}
        onOpenSettings={onOpenSettings}
        onToggleHistory={onToggleHistory}
        isHistoryOpen={isHistoryOpen}
      />

      <div className="flex-1 relative overflow-hidden flex">
        <Sheet
          open={isHistoryOpen}
          onOpenChange={(open) => open !== isHistoryOpen && onToggleHistory()}
        >
          <SheetContent side="left" hideClose className="w-72 p-0">
            <SheetHeader className="border-b border-zinc-100 dark:border-zinc-800 px-4 py-3">
              <div className="flex items-center justify-between">
                <SheetTitle className="flex items-center gap-2 font-semibold text-zinc-900 dark:text-zinc-100">
                  <History className="w-4 h-4" /> {t('layout.recentWorkspaces')}
                </SheetTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onToggleHistory}
                  className="h-7 w-7 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </SheetHeader>
            <div className="p-2 overflow-y-auto h-[calc(100%-53px)] space-y-2">
              {isHistoryLoading ? (
                <div className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
                  {t('layout.loadingHistory')}
                </div>
              ) : historyEntries.length === 0 ? (
                <div className="px-3 py-6 text-sm text-zinc-500 dark:text-zinc-400">
                  {t('layout.emptyHistory')}
                </div>
              ) : (
                historyEntries.map((entry) => {
                  const isActive = activeWorkspaceDir === entry.path;
                  return (
                    <button
                      key={entry.path}
                      type="button"
                      onClick={() => onSelectHistory(entry)}
                      className={`w-full text-left p-3 rounded-lg group transition-colors border ${
                        isActive
                          ? 'border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/80'
                          : 'border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/50'
                      }`}
                    >
                      <div className="flex justify-between items-start gap-3 mb-1">
                        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                          {entry.name}
                        </span>
                        <span className="text-[10px] text-zinc-400 shrink-0">
                          {formatRelativeTimestamp(entry.updatedAtUnixMs)}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                        {entry.path}
                      </p>
                      <p className="mt-1 text-[10px] text-zinc-400 dark:text-zinc-500">
                        {formatBytes(entry.sizeBytes)}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </SheetContent>
        </Sheet>

        {/* Main Content */}
        <main className="flex-1 overflow-hidden relative z-10 bg-zinc-50 dark:bg-zinc-950">
          {children}
        </main>
      </div>
    </div>
  );
};
