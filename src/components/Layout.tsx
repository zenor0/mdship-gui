import React from 'react';
import { TitleBar } from './TitleBar';
import { History, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from './ui/sheet';
import { Button } from './Button';

interface LayoutProps {
  children: React.ReactNode;
  onNavigateHome: () => void;
  onOpenSettings: () => void;
  isHistoryOpen: boolean;
  onToggleHistory: () => void;
}

export const Layout: React.FC<LayoutProps> = ({
  children,
  onNavigateHome,
  onOpenSettings,
  isHistoryOpen,
  onToggleHistory,
}) => {
  const { t } = useTranslation();
  const historyItems = [1, 2, 3, 4, 5];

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
                  <History className="w-4 h-4" /> {t('layout.recentPackages')}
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
              {historyItems.map((i) => (
                <div
                  key={i}
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('load-history-demo'));
                    onToggleHistory();
                  }}
                  className="p-3 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/50 cursor-pointer group transition-colors"
                >
                  <div className="flex justify-between items-start mb-1">
                    <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      {t('layout.demoProjectName', { count: i })}
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      {t('layout.hoursAgo', { count: i })}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {t('layout.demoProjectPath', { count: i })}
                  </p>
                </div>
              ))}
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
