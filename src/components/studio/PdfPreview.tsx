import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronsLeft,
  ChevronsRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileQuestion,
  Loader2,
  RotateCcw,
  RotateCw,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { AnnotationMode, GlobalWorkerOptions, getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  EventBus,
  PDFFindController,
  PDFLinkService,
  PDFViewer,
} from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import type { PDFDocumentLoadingTask, PDFDocumentProxy } from 'pdfjs-dist/types/src/display/api';
import pdfWorkerUrl from 'pdfjs-dist/legacy/build/pdf.worker.mjs?url';
import { exportWorkspaceFile, isDesktopRuntime } from '../../infrastructure/runtime';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import 'pdfjs-dist/legacy/web/pdf_viewer.css';
import './pdf-preview.css';

const DEFAULT_SCALE_VALUE = 'page-width';
const MIN_SCALE = 0.25;
const MAX_SCALE = 4;
const ZOOM_STEP = 1.1;
const PERSISTENT_SCALE_VALUES = new Set(['auto', 'page-fit', 'page-width']);

const SCALE_OPTIONS = [
  { value: 'auto', labelKey: 'artifactPreview.pdfAutomaticZoom' },
  { value: 'page-width', labelKey: 'artifactPreview.pdfPageWidth' },
  { value: 'page-fit', labelKey: 'artifactPreview.pdfPageFit' },
  { value: 'page-actual', labelKey: 'artifactPreview.pdfActualSize' },
  { value: '0.5', label: '50%' },
  { value: '0.75', label: '75%' },
  { value: '1', label: '100%' },
  { value: '1.25', label: '125%' },
  { value: '1.5', label: '150%' },
  { value: '2', label: '200%' },
] as const;

const baseUrl = import.meta.env.BASE_URL.endsWith('/')
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`;
const pdfJsAssetBase = `${baseUrl}pdfjs-assets/`;

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfPreviewProps {
  data: Uint8Array;
  fileName: string;
  sourcePath?: string | null;
}

interface ToolbarButtonProps {
  active?: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
}

const buildClassName = (...parts: Array<string | false | null | undefined>): string =>
  parts.filter(Boolean).join(' ');

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(Math.max(value, minimum), maximum);

const formatScaleNumericValue = (value: number): string => {
  const normalized = Math.round(value * 100) / 100;
  return normalized
    .toString()
    .replace(/\.0+$/, '')
    .replace(/(\.\d*?)0+$/, '$1');
};

const resolveScaleValue = (scale: number, presetValue?: string): string => {
  if (presetValue) {
    return presetValue;
  }

  const matchedOption = SCALE_OPTIONS.find((option) => {
    const parsed = Number(option.value);
    return Number.isFinite(parsed) && Math.abs(parsed - scale) < 0.001;
  });
  if (matchedOption) {
    return matchedOption.value;
  }

  return formatScaleNumericValue(scale);
};

const TOOLBAR_ICON_BUTTON_CLASS =
  'h-7 w-7 shrink-0 border-zinc-200 bg-white/85 text-zinc-700 shadow-none hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950/85 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-zinc-50';

const TOOLBAR_SEPARATOR_CLASS = 'mx-0.5 h-4 w-px bg-zinc-200 dark:bg-zinc-800';

const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  active = false,
  disabled = false,
  label,
  onClick,
  children,
  className,
}) => (
  <Button
    type="button"
    aria-label={label}
    title={label}
    disabled={disabled}
    onClick={onClick}
    variant={active ? 'primary' : 'outline'}
    size="icon"
    className={cn(
      'h-7 w-7 shrink-0 rounded-md',
      active
        ? 'bg-zinc-900 text-zinc-50 hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200'
        : TOOLBAR_ICON_BUTTON_CLASS,
      className,
    )}
  >
    {children}
  </Button>
);

export const PdfPreview: React.FC<PdfPreviewProps> = ({ data, fileName, sourcePath }) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const findInputRef = useRef<HTMLInputElement | null>(null);
  const pdfViewerRef = useRef<PDFViewer | null>(null);
  const eventBusRef = useRef<EventBus | null>(null);
  const linkServiceRef = useRef<PDFLinkService | null>(null);
  const findControllerRef = useRef<PDFFindController | null>(null);
  const loadingTaskRef = useRef<PDFDocumentLoadingTask | null>(null);
  const pdfDocumentRef = useRef<PDFDocumentProxy | null>(null);
  const selectedScaleRef = useRef<string>(DEFAULT_SCALE_VALUE);

  const [isViewerReady, setIsViewerReady] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [pagesCount, setPagesCount] = useState(0);
  const [scale, setScale] = useState(1);
  const [scaleValue, setScaleValue] = useState<string>(DEFAULT_SCALE_VALUE);
  const [isFindOpen, setIsFindOpen] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  const displayScaleValue = useMemo(() => {
    const matchedOption = SCALE_OPTIONS.find((option) => option.value === scaleValue);
    return matchedOption ? matchedOption.value : 'custom';
  }, [scaleValue]);

  const displayScaleLabel = useMemo(() => `${Math.round(scale * 100)}%`, [scale]);

  const disposeDocument = () => {
    const nullDocument = null as unknown as PDFDocumentProxy;
    const loadingTask = loadingTaskRef.current;
    const pdfDocument = pdfDocumentRef.current;

    loadingTaskRef.current = null;
    pdfDocumentRef.current = null;

    pdfViewerRef.current?.setDocument(nullDocument);
    pdfViewerRef.current?.cleanup();
    linkServiceRef.current?.setDocument(nullDocument);
    findControllerRef.current?.setDocument(nullDocument);

    if (loadingTask) {
      void loadingTask.destroy().catch(() => undefined);
    }
    if (pdfDocument) {
      void pdfDocument.destroy().catch(() => undefined);
    }
  };

  const applyScaleValue = (nextScaleValue: string) => {
    const viewer = pdfViewerRef.current;
    if (!viewer) {
      return;
    }

    selectedScaleRef.current = nextScaleValue;
    viewer.currentScaleValue = nextScaleValue;
  };

  const applyZoomStep = (direction: -1 | 1) => {
    const viewer = pdfViewerRef.current;
    if (!viewer) {
      return;
    }

    const currentScale = viewer.currentScale || scale;
    const nextScale = clamp(
      direction > 0 ? currentScale * ZOOM_STEP : currentScale / ZOOM_STEP,
      MIN_SCALE,
      MAX_SCALE,
    );
    applyScaleValue(formatScaleNumericValue(nextScale));
  };

  const setCurrentPage = (nextPage: number) => {
    const viewer = pdfViewerRef.current;
    if (!viewer || pagesCount <= 0) {
      return;
    }

    const resolvedPage = clamp(nextPage, 1, pagesCount);
    viewer.currentPageNumber = resolvedPage;
    setPageInput(String(resolvedPage));
  };

  const rotatePages = (direction: -1 | 1) => {
    const viewer = pdfViewerRef.current;
    if (!viewer || pagesCount <= 0) {
      return;
    }

    const nextRotation = ((((viewer.pagesRotation || 0) + direction * 90) % 360) + 360) % 360;
    viewer.pagesRotation = nextRotation;
  };

  const commitPageInput = () => {
    if (pagesCount <= 0) {
      return;
    }

    const parsedPage = Number.parseInt(pageInput, 10);
    const nextPage = Number.isFinite(parsedPage) ? clamp(parsedPage, 1, pagesCount) : pageNumber;

    setCurrentPage(nextPage);
  };

  const dispatchFind = (again: boolean, findPrevious: boolean) => {
    const eventBus = eventBusRef.current;
    const trimmedQuery = findQuery.trim();
    if (!eventBus || !trimmedQuery) {
      return;
    }

    eventBus.dispatch('find', {
      source: 'pdf-preview',
      type: again ? 'again' : '',
      query: trimmedQuery,
      phraseSearch: true,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      matchDiacritics: false,
      findPrevious,
    });
  };

  const handleDownload = async () => {
    if (pagesCount === 0 || isExporting) {
      return;
    }

    if (isDesktopRuntime() && sourcePath) {
      setIsExporting(true);
      try {
        const exportedPath = await exportWorkspaceFile(sourcePath, fileName);
        if (!exportedPath) {
          toast.message(t('studio.status.exportCancelled'));
          return;
        }
        toast.success(t('studio.status.exportComplete', { name: fileName }));
        return;
      } catch (error) {
        const message = error instanceof Error ? error.message : t('studio.rawErrors.exportFailed');
        toast.error(t('studio.status.exportFailed'), {
          description: message,
        });
        return;
      } finally {
        setIsExporting(false);
      }
    }

    const blob = new Blob([data], { type: 'application/pdf' });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 0);
  };

  useEffect(() => {
    if (!containerRef.current || !viewerRef.current) {
      return;
    }

    const eventBus = new EventBus();
    const linkService = new PDFLinkService({ eventBus });
    const findController = new PDFFindController({ eventBus, linkService });
    const viewer = new PDFViewer({
      container: containerRef.current,
      viewer: viewerRef.current,
      eventBus,
      linkService,
      findController,
      textLayerMode: 1,
      annotationMode: AnnotationMode.ENABLE_FORMS,
      enablePermissions: true,
      enableAutoLinking: true,
    });

    const handlePagesInit = () => {
      applyScaleValue(selectedScaleRef.current);
      setIsLoading(false);
    };

    const handlePageChanging = (event: { pageNumber: number }) => {
      setPageNumber(event.pageNumber);
      setPageInput(String(event.pageNumber));
    };

    const handleScaleChanging = (event: { scale: number; presetValue?: string }) => {
      const nextScaleValue = resolveScaleValue(event.scale, event.presetValue);
      setScale(event.scale);
      setScaleValue(nextScaleValue);
      if (event.presetValue) {
        selectedScaleRef.current = event.presetValue;
      }
    };

    eventBus.on('pagesinit', handlePagesInit);
    eventBus.on('pagechanging', handlePageChanging);
    eventBus.on('scalechanging', handleScaleChanging);

    linkService.setViewer(viewer);
    pdfViewerRef.current = viewer;
    eventBusRef.current = eventBus;
    linkServiceRef.current = linkService;
    findControllerRef.current = findController;
    setIsViewerReady(true);

    const resizeObserver = new ResizeObserver(() => {
      if (PERSISTENT_SCALE_VALUES.has(selectedScaleRef.current)) {
        applyScaleValue(selectedScaleRef.current);
      }
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      eventBus.off('pagesinit', handlePagesInit);
      eventBus.off('pagechanging', handlePageChanging);
      eventBus.off('scalechanging', handleScaleChanging);
      disposeDocument();
      pdfViewerRef.current = null;
      eventBusRef.current = null;
      linkServiceRef.current = null;
      findControllerRef.current = null;
      setIsViewerReady(false);
    };
  }, []);

  useEffect(() => {
    if (!isViewerReady) {
      return;
    }

    disposeDocument();
    setError(null);
    setIsLoading(true);
    setPagesCount(0);
    setPageNumber(1);
    setPageInput('1');
    setScale(1);
    setScaleValue(DEFAULT_SCALE_VALUE);
    selectedScaleRef.current = DEFAULT_SCALE_VALUE;

    const loadingTask = getDocument({
      data,
      cMapUrl: `${pdfJsAssetBase}cmaps/`,
      cMapPacked: true,
      iccUrl: `${pdfJsAssetBase}iccs/`,
      standardFontDataUrl: `${pdfJsAssetBase}standard_fonts/`,
      wasmUrl: `${pdfJsAssetBase}wasm/`,
      enableXfa: true,
      isEvalSupported: false,
      useSystemFonts: true,
    });

    loadingTaskRef.current = loadingTask;

    void loadingTask.promise
      .then((pdfDocument) => {
        if (loadingTaskRef.current !== loadingTask) {
          void pdfDocument.destroy().catch(() => undefined);
          return;
        }

        const viewer = pdfViewerRef.current;
        const linkService = linkServiceRef.current;
        const findController = findControllerRef.current;
        if (!viewer || !linkService || !findController) {
          void pdfDocument.destroy().catch(() => undefined);
          return;
        }

        pdfDocumentRef.current = pdfDocument;
        setPagesCount(pdfDocument.numPages);
        viewer.setDocument(pdfDocument);
        linkService.setDocument(pdfDocument);
        findController.setDocument(pdfDocument);
      })
      .catch((loadError: unknown) => {
        if (loadingTaskRef.current !== loadingTask) {
          return;
        }

        setIsLoading(false);
        setError(
          loadError instanceof Error ? loadError.message : t('artifactPreview.pdfLoadFailed'),
        );
      });

    return () => {
      if (loadingTaskRef.current === loadingTask) {
        disposeDocument();
      }
    };
  }, [data, isViewerReady, t]);

  useEffect(() => {
    if (!isFindOpen) {
      eventBusRef.current?.dispatch('findbarclose', { source: 'pdf-preview' });
      return;
    }

    const focusTimer = window.setTimeout(() => {
      findInputRef.current?.focus();
      findInputRef.current?.select();
    }, 0);

    return () => {
      window.clearTimeout(focusTimer);
    };
  }, [isFindOpen]);

  if (error) {
    return (
      <div className="pdfPreviewPlaceholder pdfPreviewPlaceholderError">
        <FileQuestion className="h-12 w-12 opacity-50" />
        <div className="text-sm font-medium">{t('artifactPreview.failedTitle')}</div>
        <div className="max-w-md text-xs whitespace-pre-wrap break-words opacity-90">{error}</div>
      </div>
    );
  }

  return (
    <div className="pdfPreviewShell">
      <div className="border-b border-zinc-200/80 bg-white/90 backdrop-blur-sm dark:border-zinc-800 dark:bg-zinc-950/90">
        <div className="flex flex-wrap items-center gap-1.5 px-3 py-2">
          <ToolbarButton
            active={isFindOpen}
            label={t('artifactPreview.pdfSearch')}
            onClick={() => setIsFindOpen((previous) => !previous)}
          >
            <Search className="h-3.5 w-3.5" />
          </ToolbarButton>

          <div className={TOOLBAR_SEPARATOR_CLASS} />

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <ToolbarButton
              disabled={pageNumber <= 1 || pagesCount === 0}
              label={t('artifactPreview.pdfFirstPage')}
              onClick={() => setCurrentPage(1)}
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              disabled={pageNumber <= 1 || pagesCount === 0}
              label={t('artifactPreview.pdfPreviousPage')}
              onClick={() => setCurrentPage(pageNumber - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </ToolbarButton>
            <Input
              className="h-7 w-12 rounded-md border-zinc-200 bg-white px-2 text-center text-[11px] font-semibold shadow-none dark:border-zinc-700 dark:bg-zinc-950"
              aria-label={t('artifactPreview.pdfPage')}
              inputMode="numeric"
              value={pageInput}
              disabled={pagesCount === 0}
              onBlur={commitPageInput}
              onChange={(event) => setPageInput(event.target.value.replace(/[^\d]/g, ''))}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  commitPageInput();
                }
              }}
            />
            <span className="min-w-[2.75rem] px-0.5 text-center text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              {t('artifactPreview.pdfPageCount', { count: pagesCount })}
            </span>
            <ToolbarButton
              disabled={pageNumber >= pagesCount || pagesCount === 0}
              label={t('artifactPreview.pdfNextPage')}
              onClick={() => setCurrentPage(pageNumber + 1)}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              disabled={pageNumber >= pagesCount || pagesCount === 0}
              label={t('artifactPreview.pdfLastPage')}
              onClick={() => setCurrentPage(pagesCount)}
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </ToolbarButton>

            <div className={TOOLBAR_SEPARATOR_CLASS} />

            <ToolbarButton
              disabled={pagesCount === 0}
              label={t('artifactPreview.pdfZoomOut')}
              onClick={() => applyZoomStep(-1)}
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </ToolbarButton>
            <Select
              disabled={pagesCount === 0}
              value={displayScaleValue}
              onValueChange={applyScaleValue}
            >
              <SelectTrigger
                aria-label={t('artifactPreview.pdfZoom')}
                className="h-7 w-[7.5rem] rounded-md border-zinc-200 bg-white px-2.5 text-[11px] shadow-none dark:border-zinc-700 dark:bg-zinc-950"
              >
                <SelectValue placeholder={displayScaleLabel} />
              </SelectTrigger>
              <SelectContent>
                {displayScaleValue === 'custom' ? (
                  <SelectItem value="custom">{displayScaleLabel}</SelectItem>
                ) : null}
                {SCALE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {'labelKey' in option ? t(option.labelKey) : option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ToolbarButton
              disabled={pagesCount === 0}
              label={t('artifactPreview.pdfZoomIn')}
              onClick={() => applyZoomStep(1)}
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </ToolbarButton>

            <div className={TOOLBAR_SEPARATOR_CLASS} />

            <ToolbarButton
              disabled={pagesCount === 0}
              label={t('artifactPreview.pdfRotateCounterclockwise')}
              onClick={() => rotatePages(-1)}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </ToolbarButton>
            <ToolbarButton
              disabled={pagesCount === 0}
              label={t('artifactPreview.pdfRotateClockwise')}
              onClick={() => rotatePages(1)}
            >
              <RotateCw className="h-3.5 w-3.5" />
            </ToolbarButton>

            <div className={TOOLBAR_SEPARATOR_CLASS} />

            <Button
              type="button"
              variant="outline"
              disabled={pagesCount === 0 || isExporting}
              aria-label={t('artifactPreview.pdfDownload')}
              title={t('artifactPreview.pdfDownload')}
              className="h-7 w-7 shrink-0 rounded-md border-zinc-200 bg-white/85 p-0 text-zinc-700 shadow-none hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950/85 dark:text-zinc-200 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
              onClick={() => {
                void handleDownload();
              }}
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </div>
      </div>

      {isFindOpen ? (
        <form
          className="border-b border-zinc-200/80 bg-zinc-50/90 px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900/70"
          onSubmit={(event) => {
            event.preventDefault();
            dispatchFind(false, false);
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <Input
              ref={findInputRef}
              className="h-8 min-w-[14rem] flex-1 rounded-md border-zinc-200 bg-white px-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              aria-label={t('artifactPreview.pdfSearch')}
              placeholder={t('artifactPreview.pdfSearchPlaceholder')}
              value={findQuery}
              onChange={(event) => setFindQuery(event.target.value)}
            />
            <Button
              type="button"
              variant="outline"
              disabled={!findQuery.trim()}
              aria-label={t('artifactPreview.pdfPreviousMatch')}
              title={t('artifactPreview.pdfPreviousMatch')}
              className="h-8 rounded-md border-zinc-200 bg-white px-2.5 text-xs font-medium shadow-none hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-800"
              onClick={() => dispatchFind(true, true)}
            >
              <ChevronUp className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!findQuery.trim()}
              aria-label={t('artifactPreview.pdfNextMatch')}
              title={t('artifactPreview.pdfNextMatch')}
              className="h-8 rounded-md border-zinc-200 bg-white px-2.5 text-xs font-medium shadow-none hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:bg-zinc-800"
              onClick={() => dispatchFind(true, false)}
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              aria-label={t('artifactPreview.pdfCloseSearch')}
              title={t('artifactPreview.pdfCloseSearch')}
              className="h-8 rounded-md px-2.5 text-xs text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-zinc-50"
              onClick={() => setIsFindOpen(false)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </form>
      ) : null}

      <div className="pdfPreviewViewport">
        <div
          ref={containerRef}
          className={buildClassName(
            'pdfPreviewViewerContainer',
            isLoading && 'pointer-events-none',
          )}
        >
          <div ref={viewerRef} className="pdfViewer" />
        </div>
        {isLoading ? (
          <div className="pdfPreviewPlaceholder">
            <Loader2 className="h-6 w-6 animate-spin" />
            <div className="text-sm">{t('artifactPreview.pdfLoading')}</div>
          </div>
        ) : null}
      </div>
    </div>
  );
};
