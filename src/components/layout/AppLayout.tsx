import React, { useState } from 'react';
import { TitleBar } from './TitleBar';

export interface AppLayoutProps {
  children: React.ReactNode;
  onNavigateHome: () => void;
  onOpenSettings: () => void;
  isHistoryOpen: boolean;
  onToggleHistory: () => void;
  renderContentOverlay?: (container: HTMLDivElement | null) => React.ReactNode;
}

export const AppLayout: React.FC<AppLayoutProps> = ({
  children,
  onNavigateHome,
  onOpenSettings,
  isHistoryOpen,
  onToggleHistory,
  renderContentOverlay,
}) => {
  const [contentOverlayContainer, setContentOverlayContainer] = useState<HTMLDivElement | null>(
    null,
  );

  return (
    <div className="flex h-full flex-col overflow-hidden border border-zinc-200/80 bg-zinc-50 font-sans text-zinc-900 shadow-2xl transition-colors duration-200 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-100">
      <TitleBar
        onNavigateHome={onNavigateHome}
        onOpenSettings={onOpenSettings}
        onToggleHistory={onToggleHistory}
        isHistoryOpen={isHistoryOpen}
      />

      <div ref={setContentOverlayContainer} className="relative flex flex-1 overflow-hidden">
        <main className="relative flex-1 overflow-hidden bg-zinc-50 dark:bg-zinc-950">
          {children}
        </main>
        {renderContentOverlay?.(contentOverlayContainer)}
      </div>
    </div>
  );
};
