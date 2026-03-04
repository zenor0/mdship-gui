import React, { useRef } from 'react';
import { Upload, FileType, Image, File as FileIcon, X, Plus, Folder } from 'lucide-react';
import { FileAsset } from '../shared/types';

interface UploadZoneProps {
  onMainFileSelect: (file: File) => void;
  onAssetsSelect: (files: File[]) => void;
  onAssetRemove: (id: string) => void;
  mainFile: File | null;
  assets: FileAsset[];
  disabled?: boolean;
  hideAssets?: boolean;
  hideMain?: boolean;
  title?: string;
  onClear?: () => void;
}

export const UploadZone: React.FC<UploadZoneProps> = ({ 
  onMainFileSelect, 
  onAssetsSelect,
  onAssetRemove,
  mainFile,
  assets,
  disabled = false,
  hideAssets = false,
  hideMain = false,
  title = "Assets & Resources",
  onClear
}) => {
  const mainInputRef = useRef<HTMLInputElement>(null);
  const assetInputRef = useRef<HTMLInputElement>(null);

  const handleMainChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onMainFileSelect(e.target.files[0]);
    }
  };

  const handleAssetChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      onAssetsSelect(Array.from(e.target.files));
    }
  };

  return (
    <div className={`space-y-6 ${disabled ? 'opacity-60 pointer-events-none' : ''}`}>
      {/* Main Markdown File Area */}
      {!hideMain && (
        <div 
          className={`
            relative border-2 border-dashed rounded-xl p-8 transition-all duration-200 ease-in-out text-center cursor-pointer group
            ${mainFile 
               ? 'border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/50' 
               : 'border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-500 hover:bg-zinc-50 dark:hover:bg-zinc-800/30'}
          `}
          onClick={() => !disabled && mainInputRef.current?.click()}
        >
          <input 
            type="file" 
            ref={mainInputRef} 
            className="hidden" 
            accept=".md,.markdown" 
            onChange={handleMainChange} 
            disabled={disabled}
          />
          
          {mainFile ? (
            <div className="flex flex-col items-center">
               <div className="h-12 w-12 bg-zinc-900 dark:bg-zinc-100 rounded-full flex items-center justify-center mb-3 shadow-md">
                  <FileIcon className="h-6 w-6 text-white dark:text-zinc-900" />
               </div>
               <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">{mainFile.name}</p>
               <p className="text-xs text-zinc-500 dark:text-zinc-400">{(mainFile.size / 1024).toFixed(1)} KB</p>
               <p className="mt-2 text-xs text-zinc-400 dark:text-zinc-500 group-hover:text-zinc-600 dark:group-hover:text-zinc-300 transition-colors">Click to replace</p>
            </div>
          ) : (
            <div className="flex flex-col items-center py-4">
               <div className="h-12 w-12 bg-zinc-100 dark:bg-zinc-800 rounded-full flex items-center justify-center mb-3">
                  <FileType className="h-6 w-6 text-zinc-500 dark:text-zinc-400" />
               </div>
               <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Upload Markdown Entry File</h3>
               <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-xs">Drag and drop or click to select your main <code>.md</code> file.</p>
            </div>
          )}
        </div>
      )}

      {/* Asset Files Area */}
      {!hideAssets && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
             <div className="flex items-center gap-2">
                 <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">{title}</h3>
                 <span className="text-[10px] bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded text-zinc-500 dark:text-zinc-400">{assets.length}</span>
             </div>
             <div className="flex items-center gap-2">
               {onClear && assets.length > 0 && (
                 <button 
                   onClick={onClear}
                   className="text-[10px] text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors"
                   disabled={disabled}
                 >
                   Clear
                 </button>
               )}
               <button 
                 onClick={() => !disabled && assetInputRef.current?.click()}
                 className="text-[10px] flex items-center gap-1 text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 transition-colors"
                 disabled={disabled}
               >
                 <Plus className="w-3 h-3" /> Add Files
               </button>
             </div>
          </div>
          
          <input 
            type="file" 
            ref={assetInputRef} 
            className="hidden" 
            multiple 
            onChange={handleAssetChange} 
            disabled={disabled}
          />

          {assets.length === 0 ? (
            <div 
              onClick={() => !disabled && assetInputRef.current?.click()}
              className="flex flex-col items-center justify-center p-6 border border-zinc-200 dark:border-zinc-800 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800/30 cursor-pointer transition-colors"
            >
              <Folder className="h-5 w-5 text-zinc-400 dark:text-zinc-600 mb-2" />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">No assets uploaded. (Click to add images, styles, bibtex)</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
              {assets.map((asset) => (
                <div key={asset.id} className="flex items-center p-2 rounded-md border border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm group">
                   <div className="h-8 w-8 bg-zinc-100 dark:bg-zinc-800 rounded flex items-center justify-center mr-3 flex-shrink-0">
                      <Image className="h-4 w-4 text-zinc-500 dark:text-zinc-400" />
                   </div>
                   <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-zinc-900 dark:text-zinc-100 truncate">{asset.name}</p>
                      <p className="text-[10px] text-zinc-500 dark:text-zinc-500">{(asset.size / 1024).toFixed(1)} KB</p>
                   </div>
                   <button 
                      onClick={(e) => { e.stopPropagation(); onAssetRemove(asset.id); }}
                      className="p-1 opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-red-500 transition-all"
                      disabled={disabled}
                   >
                       <X className="w-3.5 h-3.5" />
                   </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};