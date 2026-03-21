import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  File,
  FileJson,
  FileText,
  Folder,
  Image,
} from 'lucide-react';
import { toast } from 'sonner';
import { ProjectFile } from '../shared/types';
import { useTranslation } from 'react-i18next';
import { exportWorkspaceFile, isDesktopRuntime } from '../infrastructure/runtime';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from './ui/context-menu';
import { ScrollArea } from './ui/scroll-area';

interface FileExplorerProps {
  files: ProjectFile[];
  selectedFileId: string | null;
  workspaceDir?: string | null;
  onSelectFile: (file: ProjectFile) => void;
}

interface FileItemProps {
  file: ProjectFile;
  level: number;
  selectedId: string | null;
  onSelect: (file: ProjectFile) => void;
  onDownload: (file: ProjectFile) => Promise<void> | void;
}

const toAbsolutePath = (workspaceDir: string, relativePath: string): string => {
  const normalizedWorkspace = workspaceDir.replace(/[\\/]+$/, '');
  const normalizedRelative = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return `${normalizedWorkspace}/${normalizedRelative}`;
};

const getFileIcon = (file: ProjectFile, isOpen: boolean): React.ReactNode => {
  if (file.type === 'folder') {
    return <Folder className="h-4 w-4 text-zinc-400" data-open={isOpen} />;
  }
  if (file.extension === 'pdf') return <FileText className="h-4 w-4 text-red-500" />;
  if (file.extension === 'md') return <File className="h-4 w-4 text-blue-500" />;
  if (file.extension === 'json') return <FileJson className="h-4 w-4 text-yellow-500" />;
  if (['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp', 'bmp'].includes(file.extension || '')) {
    return <Image className="h-4 w-4 text-green-500" />;
  }
  return <File className="h-4 w-4 text-zinc-400" />;
};

const FileItem: React.FC<FileItemProps> = ({ file, level, selectedId, onSelect, onDownload }) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const isSelected = selectedId === file.id;
  const isFolder = file.type === 'folder';

  const handleClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (isFolder) {
      setIsOpen((current) => !current);
      return;
    }
    onSelect(file);
  };

  const handlePreview = () => {
    if (isFolder) return;
    onSelect(file);
  };

  return (
    <div>
      <ContextMenu
        onOpenChange={(open) => {
          if (open && !isFolder) {
            onSelect(file);
          }
        }}
      >
        <ContextMenuTrigger asChild>
          <div
            onClick={handleClick}
            className={[
              'grid cursor-pointer select-none grid-cols-[1rem_1rem_minmax(0,1fr)] items-center gap-2 px-3 py-1.5 text-sm transition-colors',
              isSelected
                ? 'bg-zinc-200 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/50',
            ].join(' ')}
            style={{ paddingLeft: `${level * 12 + 12}px` }}
          >
            <span className="grid h-4 w-4 shrink-0 place-items-center text-zinc-500 dark:text-zinc-400">
              {isFolder ? (
                isOpen ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )
              ) : null}
            </span>
            <span className="grid h-4 w-4 shrink-0 place-items-center">
              {getFileIcon(file, isOpen)}
            </span>
            <span className="min-w-0 truncate" title={file.name}>
              {file.name}
            </span>
          </div>
        </ContextMenuTrigger>

        <ContextMenuContent className="w-52">
          <ContextMenuLabel className="truncate">{file.name}</ContextMenuLabel>
          <ContextMenuSeparator />
          <ContextMenuItem disabled={isFolder} onSelect={handlePreview} className="gap-2">
            <Eye className="h-3.5 w-3.5" />
            {t('explorer.openPreview')}
          </ContextMenuItem>
          <ContextMenuItem
            disabled={isFolder}
            onSelect={() => {
              void onDownload(file);
            }}
            className="gap-2"
          >
            <Download className="h-3.5 w-3.5" />
            {t('explorer.downloadFile')}
          </ContextMenuItem>
          <ContextMenuItem disabled className="gap-2">
            <ExternalLink className="h-3.5 w-3.5" />
            {t('explorer.revealFinder')}
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>

      {isFolder && isOpen && file.children && (
        <div>
          {file.children.map((child) => (
            <FileItem
              key={child.id}
              file={child}
              level={level + 1}
              selectedId={selectedId}
              onSelect={onSelect}
              onDownload={onDownload}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const FileExplorer: React.FC<FileExplorerProps> = ({
  files,
  selectedFileId,
  workspaceDir,
  onSelectFile,
}) => {
  const { t } = useTranslation();

  const handleDownload = async (file: ProjectFile) => {
    if (file.type !== 'file') {
      return;
    }

    if (isDesktopRuntime() && workspaceDir) {
      try {
        const sourcePath = toAbsolutePath(workspaceDir, file.path);
        const exportedPath = await exportWorkspaceFile(sourcePath, file.name);
        if (!exportedPath) {
          toast.message(t('studio.status.exportCancelled'));
          return;
        }
        toast.success(t('studio.status.exportComplete', { name: file.name }));
      } catch (error) {
        const message = error instanceof Error ? error.message : t('studio.rawErrors.exportFailed');
        toast.error(t('studio.status.exportFailed'), {
          description: message,
        });
      }
      return;
    }

    toast.message(t('explorer.downloadStartedTitle'), {
      description: t('explorer.downloadStartedMessage', { name: file.name }),
    });
  };

  return (
    <div className="flex h-full w-full flex-col">
      <ScrollArea className="flex-1">
        <div className="py-2">
          {files.map((file) => (
            <FileItem
              key={file.id}
              file={file}
              level={0}
              selectedId={selectedFileId}
              onSelect={onSelectFile}
              onDownload={handleDownload}
            />
          ))}
        </div>
      </ScrollArea>
    </div>
  );
};
