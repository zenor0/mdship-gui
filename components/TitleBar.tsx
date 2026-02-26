import React from 'react';
import { Minus, Square, X, Settings, Package, History } from 'lucide-react';

interface TitleBarProps {
  onOpenSettings: () => void;
  onToggleHistory: () => void;
  isHistoryOpen: boolean;
}

export const TitleBar: React.FC<TitleBarProps> = ({ onOpenSettings, onToggleHistory, isHistoryOpen }) => {
  return (
    <div className="h-8 bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between select-none transition-colors duration-200" style={{ WebkitAppRegion: 'drag' } as any}>
      {/* Left: Branding & Controls */}
      <div className="px-4 flex items-center gap-4 h-full no-drag" style={{ WebkitAppRegion: 'no-drag' } as any}>
         <div className="flex items-center gap-2 text-zinc-900 dark:text-zinc-100">
            <div className="w-5 h-5 bg-zinc-900 dark:bg-zinc-100 text-zinc-50 dark:text-zinc-900 rounded flex items-center justify-center">
              <Package className="w-3 h-3" />
            </div>
            <span className="text-xs font-bold tracking-tight">MDShip</span>
         </div>
         
         <div className="h-4 w-px bg-zinc-200 dark:bg-zinc-800 mx-1"></div>

         <button 
           onClick={onToggleHistory}
           className={`
             flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium transition-all
             ${isHistoryOpen 
                ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' 
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'}
           `}
         >
            <History className="w-3.5 h-3.5" />
            History
         </button>
      </div>

      {/* Right: Window Controls */}
      <div className="flex items-center h-full no-drag" style={{ WebkitAppRegion: 'no-drag' } as any}>
        <button 
          onClick={onOpenSettings}
          className="h-full px-4 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-500 dark:text-zinc-400 transition-colors flex items-center justify-center"
          title="Settings"
        >
          <Settings className="w-4 h-4" />
        </button>
        
        <button className="h-full w-12 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 dark:text-zinc-500 flex items-center justify-center transition-colors">
          <Minus className="w-4 h-4" />
        </button>
        <button className="h-full w-12 hover:bg-zinc-200 dark:hover:bg-zinc-800 text-zinc-400 dark:text-zinc-500 flex items-center justify-center transition-colors">
          <Square className="w-3 h-3" />
        </button>
        <button className="h-full w-12 hover:bg-red-500 hover:text-white text-zinc-400 dark:text-zinc-500 flex items-center justify-center transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};