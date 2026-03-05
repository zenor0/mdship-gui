import React, { useState } from 'react';
import { Folder, FileText, Image, FileJson, File, ChevronRight, ChevronDown, Download, Eye, ExternalLink } from 'lucide-react';
import { ProjectFile } from '../shared/types';
import { useDialog } from './DialogProvider';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from './ui/dropdown-menu';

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

  const handleContextMenu = (e: React.MouseEvent, file: ProjectFile) => {
    e.preventDefault();
    e.stopPropagation();
    setContextMenu({ x: e.clientX, y: e.clientY, file });
  };

  const handleDownload = async (file: ProjectFile) => {
    await showAlert({
      title: t('explorer.downloadStartedTitle'),
      message: t('explorer.downloadStartedMessage', { name: file.name }),
    });
    setContextMenu(null);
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

      <DropdownMenu open={Boolean(contextMenu)} onOpenChange={(open) => !open && setContextMenu(null)}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-hidden
            tabIndex={-1}
            style={{
              position: 'fixed',
              left: contextMenu?.x ?? -9999,
              top: contextMenu?.y ?? -9999,
              width: 1,
              height: 1,
              opacity: 0,
              pointerEvents: 'none',
            }}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="right" className="w-48">
          <DropdownMenuLabel className="truncate">{contextMenu?.file.name ?? ''}</DropdownMenuLabel>
          <DropdownMenuItem
            onSelect={() => {
              if (!contextMenu) return;
              onSelectFile(contextMenu.file);
              setContextMenu(null);
            }}
            className="gap-2"
          >
            <Eye className="w-3.5 h-3.5" /> {t('explorer.openPreview')}
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              if (!contextMenu) return;
              void handleDownload(contextMenu.file);
            }}
            className="gap-2"
          >
            <Download className="w-3.5 h-3.5" /> {t('explorer.downloadFile')}
          </DropdownMenuItem>
          <DropdownMenuItem className="gap-2">
            <ExternalLink className="w-3.5 h-3.5" /> {t('explorer.revealFinder')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
};
