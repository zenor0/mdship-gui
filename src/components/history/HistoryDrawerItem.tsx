import React from 'react';
import { WorkspaceHistoryEntry } from '../../infrastructure/runtime';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { formatHistoryRelativeTimestamp, formatHistorySize } from './history-format';

interface HistoryDrawerItemProps {
  entry: WorkspaceHistoryEntry;
  isActive: boolean;
  onSelect: (entry: WorkspaceHistoryEntry) => void;
}

export const HistoryDrawerItem: React.FC<HistoryDrawerItemProps> = ({
  entry,
  isActive,
  onSelect,
}) => {
  return (
    <button
      type="button"
      onClick={() => onSelect(entry)}
      className={cn(
        'group flex w-full min-w-0 flex-col gap-2 overflow-hidden rounded-xl border p-3 text-left transition-colors',
        isActive
          ? 'border-zinc-300 bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800/80'
          : 'border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800/50',
      )}
    >
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p
            className="line-clamp-2 break-words text-sm font-medium leading-5 text-zinc-900 dark:text-zinc-100"
            title={entry.name}
          >
            {entry.name}
          </p>
        </div>
        <Badge variant="outline" className="max-w-28 shrink-0 truncate">
          {formatHistoryRelativeTimestamp(entry.updatedAtUnixMs)}
        </Badge>
      </div>

      <p
        className="line-clamp-2 break-all text-xs leading-5 text-zinc-500 dark:text-zinc-400"
        title={entry.path}
      >
        {entry.path}
      </p>

      <div className="flex min-w-0 items-center">
        <p className="truncate text-[10px] text-zinc-400 dark:text-zinc-500">
          {formatHistorySize(entry.sizeBytes)}
        </p>
      </div>
    </button>
  );
};
