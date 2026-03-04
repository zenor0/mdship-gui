import React, { useState, useEffect } from 'react';
import { Folder, FileText, Image, FileJson, File, ChevronRight, ChevronDown, Download, Eye, ExternalLink } from 'lucide-react';
import { ProjectFile } from '../shared/types';
import { useDialog } from './DialogProvider';
import { useTranslation } from 'react-i18next';

interface FileExplorerProps {
  files: ProjectFile[];
  selectedFileId: string | null;
  onSelectFile: (file: ProjectFile) => void;
}

const FileItem: React.FC<{ 
  file: ProjectFile; 
  level: number; 
  selectedId: string | null;
  onSelect: (f: ProjectFile) => void;
  onContextMenu: (e: React.MouseEvent, file: ProjectFile) => void;
}> = ({ file, level, selectedId, onSelect, onContextMenu }) => {
  const [isOpen, setIsOpen] = useState(true);
  const isSelected = selectedId === file.id;

  const getIcon = () => {
    if (file.type === 'folder') return isOpen ? <Folder className="w-4 h-4 text-zinc-400" /> : <Folder className="w-4 h-4 text-zinc-400" />;
    if (file.extension === 'pdf') return <FileText className="w-4 h-4 text-red-500" />;
    if (file.extension === 'md') return <File className="w-4 h-4 text-blue-500" />;
    if (file.extension === 'json') return <FileJson className="w-4 h-4 text-yellow-500" />;
    if (['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp', 'bmp'].includes(file.extension || '')) return <Image className="w-4 h-4 text-green-500" />;
    return <File className="w-4 h-4 text-zinc-400" />;
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (file.type === 'folder') {
      setIsOpen(!isOpen);
    } else {
      onSelect(file);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    onContextMenu(e, file);
  };

  return (
    <div>
      <div 
        onClick={handleClick}
        onContextMenu={handleContextMenu}
        className={`
          flex items-center gap-2 px-3 py-1.5 cursor-pointer select-none text-sm transition-colors
          ${isSelected 
             ? 'bg-zinc-200 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 font-medium' 
             : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/50'}
        `}
        style={{ paddingLeft: `${level * 12 + 12}px` }}
      >
        <span className="opacity-50 w-4 flex justify-center text-zinc-500 dark:text-zinc-400">
            {file.type === 'folder' && (
                isOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />
            )}
        </span>
        {getIcon()}
        <span className="truncate">{file.name}</span>
      </div>
      
      {file.type === 'folder' && isOpen && file.children && (
        <div>
          {file.children.map(child => (
            <FileItem 
              key={child.id} 
              file={child} 
              level={level + 1} 
              selectedId={selectedId}
              onSelect={onSelect}
              onContextMenu={onContextMenu}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const FileExplorer: React.FC<FileExplorerProps> = ({ files, selectedFileId, onSelectFile }) => {
  const { t } = useTranslation();
  const { showAlert } = useDialog();
  const [contextMenu, setContextMenu] = useState<{x: number, y: number, file: ProjectFile} | null>(null);

  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    window.addEventListener('click', handleClick);
    return () => window.removeEventListener('click', handleClick);
  }, []);

  const handleContextMenu = (e: React.MouseEvent, file: ProjectFile) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, file });
  };

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if(contextMenu) {
        await showAlert({
          title: t('explorer.downloadStartedTitle'),
          message: t('explorer.downloadStartedMessage', { name: contextMenu.file.name }),
        });
        setContextMenu(null);
    }
  };

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-1 overflow-y-auto py-2">
        {files.map(file => (
          <FileItem 
            key={file.id} 
            file={file} 
            level={0} 
            selectedId={selectedFileId}
            onSelect={onSelectFile} 
            onContextMenu={handleContextMenu}
          />
        ))}
      </div>

      {contextMenu && (
        <div 
            className="fixed z-50 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shadow-xl rounded-lg py-1 w-48 animate-in fade-in zoom-in-95 duration-100"
            style={{ top: contextMenu.y, left: contextMenu.x }}
        >
            <div className="px-3 py-1.5 border-b border-zinc-100 dark:border-zinc-700 mb-1">
                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{contextMenu.file.name}</p>
            </div>
            <button 
                onClick={() => { onSelectFile(contextMenu.file); setContextMenu(null); }}
                className="w-full text-left px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 flex items-center gap-2"
            >
                <Eye className="w-3.5 h-3.5" /> {t('explorer.openPreview')}
            </button>
            <button 
                onClick={handleDownload}
                className="w-full text-left px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 flex items-center gap-2"
            >
                <Download className="w-3.5 h-3.5" /> {t('explorer.downloadFile')}
            </button>
             <button 
                className="w-full text-left px-3 py-1.5 text-xs text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 flex items-center gap-2"
            >
                <ExternalLink className="w-3.5 h-3.5" /> {t('explorer.revealFinder')}
            </button>
        </div>
      )}
    </div>
  );
};
