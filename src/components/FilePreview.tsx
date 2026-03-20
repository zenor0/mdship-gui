import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { FileCode, FileQuestion, FolderOpen, Loader2 } from 'lucide-react';
import { readWorkspaceFileBase64, readWorkspaceTextFile } from '../infrastructure/runtime';
import { ProjectFile } from '../shared/types';
import { useTranslation } from 'react-i18next';

const LazyPdfPreview = React.lazy(async () => {
  const module = await import('./studio/PdfPreview');
  return { default: module.PdfPreview };
});

const LazyCodePreview = React.lazy(async () => {
  const module = await import('./CodePreview');
  return { default: module.CodePreview };
});

const TEXT_EXTENSIONS = new Set([
  'md',
  'markdown',
  'txt',
  'text',
  'json',
  'typ',
  'typst',
  'yaml',
  'yml',
  'bib',
  'log',
  'csv',
  'tex',
  'toml',
]);

const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'svg', 'gif', 'webp', 'bmp']);
const DOCX_EXTENSIONS = new Set(['docx']);

type PreviewKind = 'none' | 'text' | 'image' | 'pdf' | 'docx' | 'unknown';

interface FilePreviewProps {
  file: ProjectFile | null;
  workspaceDir?: string | null;
  emptyMessage?: string;
  folderMessage?: string;
  highlightedLineNumbers?: number[];
  activeLineNumber?: number | null;
  scrollToLineNumber?: number | null;
}

const EMPTY_LINE_NUMBERS: number[] = [];

const normalizeExtension = (file: ProjectFile | null): string => {
  const extension = file?.extension?.trim().toLowerCase();
  if (extension) return extension;

  const match = file?.name?.toLowerCase().match(/\.([a-z0-9]+)$/);
  return match?.[1] || '';
};

const toAbsolutePath = (workspaceDir: string, relativePath: string): string => {
  const normalizedWorkspace = workspaceDir.replace(/[\\/]+$/, '');
  const normalizedRelative = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  return `${normalizedWorkspace}/${normalizedRelative}`;
};

const inferPreviewKind = (file: ProjectFile | null, extension: string): PreviewKind => {
  if (!file || file.type !== 'file') return 'none';
  if (extension === 'pdf') return 'pdf';
  if (DOCX_EXTENSIONS.has(extension)) return 'docx';
  if (IMAGE_EXTENSIONS.has(extension)) return 'image';
  if (TEXT_EXTENSIONS.has(extension) || typeof file.content === 'string') return 'text';
  return 'unknown';
};

const getMimeType = (extension: string, kind: PreviewKind): string => {
  if (kind === 'pdf') return 'application/pdf';
  if (extension === 'svg') return 'image/svg+xml';
  if (extension === 'png') return 'image/png';
  if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
  if (extension === 'gif') return 'image/gif';
  if (extension === 'webp') return 'image/webp';
  if (extension === 'bmp') return 'image/bmp';
  return 'application/octet-stream';
};

const formatJsonSafely = (value: string): string => {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
};

const base64ToArrayBuffer = (base64Payload: string): ArrayBuffer => {
  const cleaned = base64Payload.trim();
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes.buffer;
};

const base64ToUint8Array = (base64Payload: string): Uint8Array =>
  new Uint8Array(base64ToArrayBuffer(base64Payload));

export const FilePreview: React.FC<FilePreviewProps> = ({
  file,
  workspaceDir = null,
  emptyMessage,
  folderMessage,
  highlightedLineNumbers = EMPTY_LINE_NUMBERS,
  activeLineNumber = null,
  scrollToLineNumber = null,
}) => {
  const { t } = useTranslation();
  const extension = useMemo(() => normalizeExtension(file), [file]);
  const kind = useMemo(() => inferPreviewKind(file, extension), [file, extension]);
  const absolutePath = useMemo(() => {
    if (!file || file.type !== 'file' || !workspaceDir) {
      return null;
    }
    return toAbsolutePath(workspaceDir, file.path);
  }, [file, workspaceDir]);

  const [textContent, setTextContent] = useState<string | null>(null);
  const [pdfData, setPdfData] = useState<Uint8Array | null>(null);
  const [binaryObjectUrl, setBinaryObjectUrl] = useState<string | null>(null);
  const [docxHtml, setDocxHtml] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const binaryObjectUrlRef = useRef<string | null>(null);

  const resetBinaryObjectUrl = () => {
    if (binaryObjectUrlRef.current) {
      URL.revokeObjectURL(binaryObjectUrlRef.current);
      binaryObjectUrlRef.current = null;
    }
    setBinaryObjectUrl(null);
  };

  useEffect(
    () => () => {
      if (binaryObjectUrlRef.current) {
        URL.revokeObjectURL(binaryObjectUrlRef.current);
        binaryObjectUrlRef.current = null;
      }
    },
    [],
  );

  useEffect(() => {
    let isCancelled = false;

    const loadPreview = async () => {
      setTextContent(null);
      setPdfData(null);
      resetBinaryObjectUrl();
      setDocxHtml(null);
      setError(null);
      setIsLoading(false);

      if (!file || file.type !== 'file') return;

      const needsWorkspacePath =
        kind === 'pdf' ||
        kind === 'docx' ||
        kind === 'image' ||
        (kind === 'text' && typeof file.content !== 'string');
      if (needsWorkspacePath && !absolutePath) {
        setError(t('artifactPreview.workspaceMissing'));
        return;
      }

      if (kind === 'text') {
        if (typeof file.content === 'string') {
          setTextContent(file.content);
          return;
        }
        if (!absolutePath) return;

        setIsLoading(true);
        try {
          const content = await readWorkspaceTextFile(absolutePath);
          if (!isCancelled) {
            setTextContent(content);
          }
        } catch (loadError) {
          if (!isCancelled) {
            setError(
              loadError instanceof Error ? loadError.message : t('artifactPreview.loadTextFailed'),
            );
          }
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
        return;
      }

      if (kind === 'pdf') {
        if (!absolutePath) return;

        setIsLoading(true);
        try {
          const base64Payload = await readWorkspaceFileBase64(absolutePath);
          if (!isCancelled) {
            setPdfData(base64ToUint8Array(base64Payload));
          }
        } catch (loadError) {
          if (!isCancelled) {
            setError(
              loadError instanceof Error ? loadError.message : t('artifactPreview.loadFileFailed'),
            );
          }
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
        return;
      }

      if (kind === 'image') {
        if (!absolutePath) return;

        setIsLoading(true);
        try {
          const base64Payload = await readWorkspaceFileBase64(absolutePath);
          const mimeType = getMimeType(extension, kind);
          const binaryBuffer = base64ToArrayBuffer(base64Payload);
          const objectUrl = URL.createObjectURL(new Blob([binaryBuffer], { type: mimeType }));
          if (!isCancelled) {
            if (binaryObjectUrlRef.current) {
              URL.revokeObjectURL(binaryObjectUrlRef.current);
            }
            binaryObjectUrlRef.current = objectUrl;
            setBinaryObjectUrl(objectUrl);
          } else {
            URL.revokeObjectURL(objectUrl);
          }
        } catch (loadError) {
          if (!isCancelled) {
            setError(
              loadError instanceof Error ? loadError.message : t('artifactPreview.loadFileFailed'),
            );
          }
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
        return;
      }

      if (kind === 'docx') {
        if (!absolutePath) return;

        setIsLoading(true);
        try {
          const base64Payload = await readWorkspaceFileBase64(absolutePath);
          const arrayBuffer = base64ToArrayBuffer(base64Payload);
          const mammothModule = await import('mammoth');
          const convertToHtml =
            (mammothModule as { convertToHtml?: unknown }).convertToHtml ||
            (mammothModule as { default?: { convertToHtml?: unknown } }).default?.convertToHtml;
          if (typeof convertToHtml !== 'function') {
            throw new Error('DOCX preview engine is unavailable.');
          }
          const result = await convertToHtml({ arrayBuffer });
          if (!isCancelled) {
            setDocxHtml(result.value || '');
          }
        } catch (loadError) {
          if (!isCancelled) {
            setError(
              loadError instanceof Error ? loadError.message : t('artifactPreview.loadFileFailed'),
            );
          }
        } finally {
          if (!isCancelled) {
            setIsLoading(false);
          }
        }
      }
    };

    void loadPreview();

    return () => {
      isCancelled = true;
    };
  }, [absolutePath, extension, file, kind, t]);

  const resolvedText = useMemo(() => {
    const rawText = textContent ?? file?.content ?? '';
    if (!rawText) return '';
    return extension === 'json' ? formatJsonSafely(rawText) : rawText;
  }, [extension, file?.content, textContent]);

  if (!file) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-zinc-400 dark:text-zinc-500 bg-zinc-50/50 dark:bg-zinc-950">
        <div className="w-16 h-16 bg-zinc-200 dark:bg-zinc-800 rounded-full flex items-center justify-center mb-4">
          <FileCode className="w-8 h-8 opacity-50" />
        </div>
        <p className="text-sm">{emptyMessage || t('artifactPreview.selectFromPanel')}</p>
      </div>
    );
  }

  if (file.type === 'folder') {
    return (
      <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-zinc-950">
        <FolderOpen className="w-12 h-12 mb-3 opacity-30" />
        <p className="text-sm">{folderMessage || t('artifactPreview.selectFile')}</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-zinc-950">
        <Loader2 className="w-6 h-6 animate-spin mb-3" />
        <p className="text-sm">{t('artifactPreview.loading')}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-red-600 dark:text-red-400 bg-zinc-50/50 dark:bg-zinc-950 px-6 text-center">
        <FileQuestion className="w-12 h-12 mb-3 opacity-40" />
        <p className="text-sm font-medium">{t('artifactPreview.failedTitle')}</p>
        <p className="text-xs mt-2 whitespace-pre-wrap break-words opacity-90">{error}</p>
      </div>
    );
  }

  if (kind === 'pdf' && pdfData) {
    return (
      <Suspense
        fallback={
          <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-zinc-950">
            <Loader2 className="w-6 h-6 animate-spin mb-3" />
            <p className="text-sm">{t('artifactPreview.pdfLoading')}</p>
          </div>
        }
      >
        <LazyPdfPreview
          key={file.path}
          data={pdfData}
          fileName={file.name}
          sourcePath={absolutePath}
        />
      </Suspense>
    );
  }

  if (kind === 'image' && binaryObjectUrl) {
    return (
      <div className="w-full h-full bg-zinc-100 dark:bg-zinc-950 p-4 overflow-auto">
        <div
          className="w-full h-full rounded-lg border border-zinc-200 dark:border-zinc-800 flex items-center justify-center"
          style={{
            backgroundImage:
              'linear-gradient(45deg, rgba(148, 163, 184, 0.15) 25%, transparent 25%), linear-gradient(-45deg, rgba(148, 163, 184, 0.15) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148, 163, 184, 0.15) 75%), linear-gradient(-45deg, transparent 75%, rgba(148, 163, 184, 0.15) 75%)',
            backgroundSize: '20px 20px',
            backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0px',
          }}
        >
          <img
            src={binaryObjectUrl}
            alt={file.name}
            className="max-w-full max-h-full object-contain"
          />
        </div>
      </div>
    );
  }

  if (kind === 'text') {
    const codePreviewContent = resolvedText || t('artifactPreview.emptyFile');
    const codePreviewExtension = resolvedText ? extension : 'txt';

    return (
      <div className="h-full flex flex-col bg-white dark:bg-zinc-900">
        <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
          <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">{file.path}</span>
          <span className="text-[10px] font-semibold tracking-wide uppercase text-zinc-400 dark:text-zinc-500">
            {extension || t('artifactPreview.textType')}
          </span>
        </div>
        <Suspense
          fallback={
            <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 bg-white dark:bg-zinc-900">
              <Loader2 className="w-6 h-6 animate-spin mb-3" />
              <p className="text-sm">{t('artifactPreview.loading')}</p>
            </div>
          }
        >
          <LazyCodePreview
            content={codePreviewContent}
            extension={codePreviewExtension}
            highlightedLineNumbers={highlightedLineNumbers}
            activeLineNumber={activeLineNumber}
            scrollToLineNumber={scrollToLineNumber}
          />
        </Suspense>
      </div>
    );
  }

  if (kind === 'docx' && docxHtml) {
    return (
      <div className="h-full flex flex-col bg-white dark:bg-zinc-900">
        <div className="flex items-center justify-between px-4 py-2 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950">
          <span className="text-xs font-mono text-zinc-500 dark:text-zinc-400">{file.path}</span>
          <span className="text-[10px] font-semibold tracking-wide uppercase text-zinc-400 dark:text-zinc-500">
            DOCX
          </span>
        </div>
        <div className="flex-1 overflow-auto p-6">
          <article
            className="max-w-none text-sm leading-relaxed text-zinc-700 dark:text-zinc-200 [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:mb-4 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mb-3 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mb-2 [&_p]:mb-3 [&_ul]:list-disc [&_ol]:list-decimal [&_ul]:pl-6 [&_ol]:pl-6 [&_li]:mb-1 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-zinc-200 dark:[&_td]:border-zinc-700 [&_td]:p-2 [&_th]:border [&_th]:border-zinc-200 dark:[&_th]:border-zinc-700 [&_th]:p-2 [&_blockquote]:border-l-2 [&_blockquote]:border-zinc-300 dark:[&_blockquote]:border-zinc-700 [&_blockquote]:pl-3 [&_blockquote]:italic"
            dangerouslySetInnerHTML={{ __html: docxHtml }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col items-center justify-center text-zinc-500 dark:text-zinc-400 bg-zinc-50/50 dark:bg-zinc-950">
      <FileQuestion className="w-12 h-12 mb-3 opacity-30" />
      <p className="text-sm">{t('artifactPreview.unsupportedType')}</p>
    </div>
  );
};
