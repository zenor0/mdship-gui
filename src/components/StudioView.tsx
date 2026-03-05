import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AssetSelectionInput, FileAsset, ProjectFile, ViewMode, ResourceItem, DesktopSettings } from '../shared/types';
import { UploadZone } from './UploadZone';
import { CollapsibleText } from './CollapsibleText';
import {
  assertRuntimeCommandOk,
  buildConvertArgs,
  buildPackArgs,
  buildErrorAdvice,
  CommandOutput,
  createWorkspace,
  isDesktopRuntime,
  listWorkspaceFiles,
  pickAssetFolder,
  pickMarkdownFile,
  readWorkspaceTextFile,
  runCheck,
  runProfiles,
  runRuntimeCommand,
  WorkspaceFileEntry,
} from '../infrastructure/runtime';
import { AlertTriangle, FileCode, GripVertical, Image as ImageIcon, RefreshCw, Search } from 'lucide-react';
import { DebugPanel } from './studio/DebugPanel';
import { ConfigurationPanel } from './studio/ConfigurationPanel';
import { ArtifactsPanel } from './studio/ArtifactsPanel';
import { ArtifactPreview } from './studio/ArtifactPreview';
import { Toolbar } from './studio/Toolbar';
import { useTranslation } from 'react-i18next';

interface StudioViewProps {
  onShip: () => void;
  desktopSettings: DesktopSettings;
}

interface MdshipPreflightResource {
  original?: string;
  status?: string;
}

interface MdshipPreflightReport {
  success?: boolean;
  pack?: {
    document?: string;
    resources?: MdshipPreflightResource[];
  };
  missingResources?: MdshipPreflightResource[];
}

interface PreparedPackRunContext {
  workspaceDir: string;
  reportPath: string;
  packOutDir: string;
  packCwd: string;
  args: string[];
}

interface MarkdownResourceHint {
  path: string;
  lineIndex: number;
  matchText: string;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const toProjectFiles = (entries: WorkspaceFileEntry[]): ProjectFile[] =>
  entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    type: entry.type,
    extension: entry.extension || undefined,
    content: entry.content || undefined,
    children: entry.children ? toProjectFiles(entry.children) : undefined,
    path: entry.path,
    size: typeof entry.size === 'number' ? entry.size : undefined,
  }));

const flattenProjectFiles = (files: ProjectFile[]): ProjectFile[] =>
  files.flatMap((file) => [file, ...(file.children ? flattenProjectFiles(file.children) : [])]);

const slugify = (value: string): string => {
  const output = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return output || 'output';
};

const ensurePdfFileName = (value: string, fallback: string): string => {
  const trimmed = value.trim();
  const next = trimmed || fallback;
  return next.toLowerCase().endsWith('.pdf') ? next : `${next}.pdf`;
};

const normalizePath = (value: string): string => value.replace(/\\/g, '/').trim();

const dedupePaths = (paths: string[]): string[] => {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const value of paths) {
    const trimmed = value.trim();
    if (!trimmed) continue;
    const key = normalizePath(trimmed).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    output.push(trimmed);
  }
  return output;
};

const baseName = (value: string): string => {
  const normalized = normalizePath(value);
  if (!normalized) return '';
  const parts = normalized.split('/');
  return parts[parts.length - 1] || '';
};

const toComparablePath = (value: string): string =>
  normalizePath(value).replace(/^\.?\//, '').replace(/^\/+/, '');

const buildMarkdownResourceHints = (content: string): {
  byComparable: Map<string, MarkdownResourceHint>;
  byBaseName: Map<string, MarkdownResourceHint>;
} => {
  const mdImageRegex = /!\[.*?\]\((.*?)\)/g;
  const htmlImageRegex = /<img.*?src=["'](.*?)["']/g;
  const byComparable = new Map<string, MarkdownResourceHint>();
  const byBaseName = new Map<string, MarkdownResourceHint>();

  const registerHint = (rawPath: string, lineIndex: number, matchText: string) => {
    const path = normalizePath(rawPath);
    if (!path) return;
    const comparableKey = toComparablePath(path).toLowerCase();
    if (comparableKey && !byComparable.has(comparableKey)) {
      byComparable.set(comparableKey, { path, lineIndex, matchText });
    }
    const fileName = baseName(path).toLowerCase();
    if (fileName && !byBaseName.has(fileName)) {
      byBaseName.set(fileName, { path, lineIndex, matchText });
    }
  };

  content.split('\n').forEach((line, index) => {
    let match: RegExpExecArray | null = null;

    mdImageRegex.lastIndex = 0;
    while ((match = mdImageRegex.exec(line)) !== null) {
      registerHint(match[1], index, match[0]);
    }

    htmlImageRegex.lastIndex = 0;
    while ((match = htmlImageRegex.exec(line)) !== null) {
      registerHint(match[1], index, match[0]);
    }
  });

  return { byComparable, byBaseName };
};

const fileToBase64 = async (file: File): Promise<string> => {
  const buffer = await file.arrayBuffer();
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
};

const getNativeFilePath = (file: File | null): string | null => {
  if (!file) return null;
  const candidate = (file as File & { path?: unknown }).path;
  if (typeof candidate !== 'string') return null;
  const trimmed = candidate.trim();
  if (!trimmed || /fakepath/i.test(trimmed)) return null;
  return trimmed;
};

const getParentDirectory = (filePath: string): string | null => {
  const trimmed = filePath.trim();
  if (!trimmed) return null;

  const lastForwardSlash = trimmed.lastIndexOf('/');
  const lastBackSlash = trimmed.lastIndexOf('\\');
  const separatorIndex = Math.max(lastForwardSlash, lastBackSlash);
  if (separatorIndex < 0) return null;
  if (separatorIndex === 0) {
    return trimmed.startsWith('/') ? '/' : null;
  }

  const parent = trimmed.slice(0, separatorIndex);
  if (/^[a-zA-Z]:$/.test(parent)) {
    return `${parent}${trimmed[separatorIndex]}`;
  }
  return parent;
};

const isAbsolutePath = (value: string): boolean => /^([a-zA-Z]:[\\/]|\/)/.test(value);

const resolvePackedDocumentPath = (packOutDir: string, reportDocument?: string): string => {
  const normalizedOutDir = packOutDir.replace(/[\\/]+$/, '');
  const rawDocument = (reportDocument || '').trim();
  if (!rawDocument) {
    return `${normalizedOutDir}/document.md`;
  }
  if (isAbsolutePath(rawDocument)) {
    return rawDocument;
  }

  const normalizedDocument = normalizePath(rawDocument).replace(/^\.?\//, '');
  if (!normalizedDocument) {
    return `${normalizedOutDir}/document.md`;
  }
  return `${normalizedOutDir}/${normalizedDocument}`;
};

const resolveCommandInputPath = (cwd: string, filePath: string): string => {
  const normalizedCwd = normalizePath(cwd).replace(/\/+$/, '');
  const normalizedFilePath = normalizePath(filePath);
  if (!normalizedCwd || !normalizedFilePath) return filePath;

  const loweredCwd = normalizedCwd.toLowerCase();
  const loweredFilePath = normalizedFilePath.toLowerCase();
  if (loweredFilePath === loweredCwd) return '.';
  if (loweredFilePath.startsWith(`${loweredCwd}/`)) {
    return normalizedFilePath.slice(normalizedCwd.length + 1);
  }
  return filePath;
};

export const StudioView: React.FC<StudioViewProps> = ({ desktopSettings }) => {
  const { t } = useTranslation();
  const [mainFile, setMainFile] = useState<File | null>(null);
  const [mainFileSourcePath, setMainFileSourcePath] = useState<string | null>(null);
  const [mdContent, setMdContent] = useState<string>('');
  const [assets, setAssets] = useState<FileAsset[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [selectedResourcePath, setSelectedResourcePath] = useState<string | null>(null);

  const [leftPanelWidth, setLeftPanelWidth] = useState(30);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('edit');
  const [projectName, setProjectName] = useState<string>(() => t('studio.untitledProject'));
  const [isEditingName, setIsEditingName] = useState(false);
  const [isPacking, setIsPacking] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
  const [selectedResultFile, setSelectedResultFile] = useState<ProjectFile | null>(null);

  const [bibFile, setBibFile] = useState<File | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<string>('typst/default');
  const [profiles, setProfiles] = useState<string[]>(['typst/default']);
  const [outputFileName, setOutputFileName] = useState<string>(() => t('studio.defaultOutputFileName'));
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [isConvertMenuOpen, setIsConvertMenuOpen] = useState(false);
  const [simulateSlow, setSimulateSlow] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastError, setLastError] = useState<string | null>(null);
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [runtimeMdshipPath, setRuntimeMdshipPath] = useState<string>('');

  const [workspaceDir, setWorkspaceDir] = useState<string | null>(null);
  const [packOutDir, setPackOutDir] = useState<string | null>(null);
  const [packedDocumentPath, setPackedDocumentPath] = useState<string | null>(null);

  const bibInputRef = useRef<HTMLInputElement>(null);
  const mdPreviewRef = useRef<HTMLDivElement>(null);
  const preflightRunIdRef = useRef(0);
  const resourcesRef = useRef<ResourceItem[]>([]);
  const mdContentRef = useRef('');
  const [replacingPath, setReplacingPath] = useState<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const showLoading = isPacking || isConverting;

  const handleMainFileChange = useCallback((file: File | null) => {
    setMainFile(file);
    setMainFileSourcePath(getNativeFilePath(file));
    setResources([]);
    setSelectedResourcePath(null);
  }, []);

  const handlePickMainFileNative = useCallback(async () => {
    if (!isDesktopRuntime()) return;
    try {
      const picked = await pickMarkdownFile();
      if (!picked) return;
      const nextFile = new File([picked.content], picked.fileName, { type: 'text/markdown' });
      handleMainFileChange(nextFile);
      setMainFileSourcePath(picked.path);
      setLastError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLastError(message || 'Failed to pick markdown file.');
    }
  }, [handleMainFileChange]);

  useEffect(() => {
    if (!desktopSettings.enableDebugPanel) {
      setIsDebugOpen(false);
    }
  }, [desktopSettings.enableDebugPanel]);

  useEffect(() => {
    setRuntimeReady(false);
    setRuntimeMdshipPath('');
  }, [desktopSettings.mdshipPath, desktopSettings.cliConfigPath, desktopSettings.cliDebugMode, desktopSettings.cliLogLevel]);

  const ensureRuntimeReady = useCallback(async (): Promise<boolean> => {
    if (!isDesktopRuntime()) {
      setLastError(t('studio.runtimeWebError'));
      return false;
    }

    if (runtimeReady) {
      return true;
    }

    setStatusMessage(t('studio.status.checkingRuntime'));
    let failedOutput: CommandOutput | undefined;

    try {
      const { output, data, resolvedMdshipPath } = await runCheck({
        settings: desktopSettings,
        mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
        autoResolveBinary: true,
      });
      failedOutput = output;
      assertRuntimeCommandOk({
        context: 'check',
        output,
        binaryPath: output.binaryPath || resolvedMdshipPath,
        args: output.args,
        fallbackMessage: t('studio.rawErrors.runtimeCheckFailed'),
      });

      if (resolvedMdshipPath) {
        setRuntimeMdshipPath(resolvedMdshipPath);
      }

      setLastError(null);
      setRuntimeReady(true);
      if (data?.success === false) {
        setStatusMessage(t('studio.status.runtimeMissingDeps'));
      } else {
        setStatusMessage(t('studio.status.runtimePassed'));
      }

      return true;
    } catch (error) {
      const advice = buildErrorAdvice({
        t,
        context: 'runtime',
        error,
        output: failedOutput,
        mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
      });
      setLastError(advice.message);
      setStatusMessage(t('studio.status.runtimeFailed'));
      return false;
    }
  }, [desktopSettings, runtimeMdshipPath, runtimeReady, t]);

  const startResizing = useCallback(
    (mouseDownEvent: React.MouseEvent) => {
      mouseDownEvent.preventDefault();
      setIsDragging(true);

      const startX = mouseDownEvent.clientX;
      const startWidth = leftPanelWidth;
      const containerWidth = containerRef.current?.getBoundingClientRect().width || 0;

      const doDrag = (mouseMoveEvent: MouseEvent) => {
        if (!containerWidth) return;
        const deltaX = mouseMoveEvent.clientX - startX;
        const deltaPercent = (deltaX / containerWidth) * 100;
        const newWidth = Math.min(60, Math.max(20, startWidth + deltaPercent));
        setLeftPanelWidth(newWidth);
      };

      const stopDrag = () => {
        setIsDragging(false);
        document.removeEventListener('mousemove', doDrag);
        document.removeEventListener('mouseup', stopDrag);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
      };

      document.addEventListener('mousemove', doDrag);
      document.addEventListener('mouseup', stopDrag);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    },
    [leftPanelWidth],
  );

  useEffect(() => {
    if (!mainFile) {
      setMainFileSourcePath(null);
      setMdContent('');
      mdContentRef.current = '';
      setResources([]);
      setProjectName(t('studio.untitledProject'));
      setOutputFileName(t('studio.defaultOutputFileName'));
      return;
    }

    const name = mainFile.name.replace(/\.[^/.]+$/, '');
    setProjectName(name.charAt(0).toUpperCase() + name.slice(1));
    setOutputFileName(`${slugify(name)}.pdf`);

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      mdContentRef.current = content;
      setMdContent(content);
    };
    reader.readAsText(mainFile);
  }, [mainFile, t]);

  useEffect(() => {
    if (!isDesktopRuntime()) {
      setProfiles(['typst/default']);
      setSelectedProfile('typst/default');
      return;
    }

    let active = true;
    const loadProfiles = async () => {
      let failedOutput: CommandOutput | undefined;
      try {
        const runtimeOk = await ensureRuntimeReady();
        if (!runtimeOk) {
          if (!active) return;
          setProfiles(['typst/default']);
          setSelectedProfile('typst/default');
          return;
        }

        const { output, data, resolvedMdshipPath } = await runProfiles({
          settings: desktopSettings,
          mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
          autoResolveBinary: true,
        });
        failedOutput = output;
        assertRuntimeCommandOk({
          context: 'profiles',
          output,
          binaryPath: output.binaryPath || resolvedMdshipPath,
          args: output.args,
          fallbackMessage: t('studio.rawErrors.profilesFailed'),
        });

        if (resolvedMdshipPath) {
          setRuntimeMdshipPath(resolvedMdshipPath);
        }

        const typstProfiles = (data?.profiles || [])
          .filter((entry) => entry.format === 'typst' && entry.selector)
          .map((entry) => entry.selector as string);
        const nextProfiles = typstProfiles.length > 0 ? typstProfiles : ['typst/default'];

        if (!active) return;
        setProfiles(nextProfiles);
        setSelectedProfile((current) => (nextProfiles.includes(current) ? current : nextProfiles[0]));
      } catch (error) {
        if (!active) return;
        setProfiles(['typst/default']);
        setSelectedProfile('typst/default');
        const advice = buildErrorAdvice({
          t,
          context: 'profiles',
          error,
          output: failedOutput,
          mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
        });
        setLastError(advice.message);
      }
    };

    void loadProfiles();

    return () => {
      active = false;
    };
  }, [desktopSettings, ensureRuntimeReady, runtimeMdshipPath, t]);

  useEffect(() => {
    resourcesRef.current = resources;
  }, [resources]);

  useEffect(() => {
    mdContentRef.current = mdContent;
  }, [mdContent]);

  const refreshWorkspaceFiles = async (
    rootPath: string,
    preferredFileMatcher?: (file: ProjectFile) => boolean,
  ) => {
    const entries = await listWorkspaceFiles(rootPath);
    const mapped = toProjectFiles(entries);
    setProjectFiles(mapped);

    const allFiles = flattenProjectFiles(mapped).filter((file) => file.type === 'file');
    if (preferredFileMatcher) {
      const preferred = allFiles.find(preferredFileMatcher);
      if (preferred) {
        setSelectedResultFile(preferred);
        return;
      }
    }

    const fallback = allFiles.find((file) => file.extension === 'pdf')
      || allFiles.find((file) => file.extension === 'json')
      || allFiles[0]
      || null;
    setSelectedResultFile(fallback);
  };

  const syncResourcesFromPreflight = useCallback((report: MdshipPreflightReport | null) => {
    if (!report) return;

    const preflightResources = new Map<string, { path: string; isMissing: boolean }>();
    const hints = buildMarkdownResourceHints(mdContentRef.current);

    const registerPreflightResource = (value?: string, isMissing = false) => {
      const path = normalizePath(value || '');
      if (!path) return;
      const key = toComparablePath(path).toLowerCase();
      if (!key) return;

      const existing = preflightResources.get(key);
      if (!existing) {
        preflightResources.set(key, { path, isMissing });
        return;
      }

      if (isMissing) {
        existing.isMissing = true;
      }
    };

    for (const resource of report.pack?.resources || []) {
      registerPreflightResource(resource.original, (resource.status || '').toLowerCase() === 'missing');
    }

    for (const resource of report.missingResources || []) {
      registerPreflightResource(resource.original, true);
    }

    setResources((previous) => {
      const previousByKey = new Map<string, ResourceItem>();
      for (const resource of previous) {
        const key = toComparablePath(resource.path).toLowerCase();
        if (!key || previousByKey.has(key)) continue;
        previousByKey.set(key, resource);
      }

      const nextResources: ResourceItem[] = [];
      for (const [key, entry] of preflightResources.entries()) {
        const existing = previousByKey.get(key);
        const fileName = baseName(entry.path).toLowerCase();
        const hint = hints.byComparable.get(key) || (fileName ? hints.byBaseName.get(fileName) : undefined);
        const ignored = existing?.ignored ?? false;
        const replacementAssetId = existing?.replacementAssetId;
        nextResources.push({
          path: entry.path,
          isMissing: ignored || Boolean(replacementAssetId) ? false : entry.isMissing,
          ignored,
          lineIndex: hint?.lineIndex ?? existing?.lineIndex ?? -1,
          matchText: hint?.matchText ?? existing?.matchText ?? entry.path,
          replacementAssetId,
        });
      }

      return nextResources.sort(
        (left, right) => Number(right.isMissing) - Number(left.isMissing) || left.path.localeCompare(right.path),
      );
    });

    setSelectedResourcePath((current) => {
      if (!current) return current;
      const key = toComparablePath(current).toLowerCase();
      return preflightResources.get(key)?.path || null;
    });
  }, []);

  const readPreflightReport = useCallback(async (reportPath: string): Promise<MdshipPreflightReport | null> => {
    try {
      const rawReport = await readWorkspaceTextFile(reportPath);
      return JSON.parse(rawReport) as MdshipPreflightReport;
    } catch {
      return null;
    }
  }, []);

  const preparePackRunContext = useCallback(async (
    packOutDirName?: string,
  ): Promise<PreparedPackRunContext> => {
    if (!mainFile) {
      throw new Error('main markdown file is required before pack.');
    }

    const markdownContent = await mainFile.text();
    const bibliographyContent = bibFile ? await bibFile.text() : undefined;
    const workspaceAssets = await Promise.all(
      assets
        .filter((asset): asset is FileAsset & { file: File } => Boolean(asset.file))
        .map(async (asset) => ({
          id: asset.id,
          fileName: baseName(asset.relativePath || asset.name) || asset.name,
          relativePath: asset.relativePath,
          base64: await fileToBase64(asset.file),
        })),
    );

    const workspace = await createWorkspace({
      projectName,
      markdownFileName: mainFile.name,
      markdownContent,
      bibliographyFileName: bibFile?.name,
      bibliographyContent,
      assets: workspaceAssets,
    });

    const nextAssetMap = new Map(workspace.assetPaths.map((item) => [item.id, item]));
    const resourceSnapshot = resourcesRef.current;

    const reportPath = `${workspace.workspaceDir}/pack-preflight-report.json`;
    const trimmedPackOutDirName = (packOutDirName || '').trim().replace(/^\/+|\/+$/g, '');
    const packOutDir = trimmedPackOutDirName
      ? `${workspace.workspaceDir}/${trimmedPackOutDirName}`
      : workspace.workspaceDir;
    const markdownSourcePath = mainFileSourcePath || getNativeFilePath(mainFile) || workspace.inputMarkdownPath;
    const packCwd = getParentDirectory(markdownSourcePath) || workspace.workspaceDir;
    const bibliographySourcePath = getNativeFilePath(bibFile) || workspace.bibliographyPath;
    const resourceMaps = resourceSnapshot.flatMap((resource) => {
      if (!resource.replacementAssetId || resource.ignored) return [];
      const mapped = nextAssetMap.get(resource.replacementAssetId);
      if (!mapped) return [];
      return [{ from: resource.path, to: mapped.path }];
    });
    const folderResourcePaths = assets
      .filter((asset) => asset.kind === 'folder' && typeof asset.sourcePath === 'string')
      .map((asset) => asset.sourcePath || '');
    const resourcePaths = dedupePaths([
      ...(workspace.assetPaths.length > 0 ? [workspace.assetsDir] : []),
      ...folderResourcePaths,
      packCwd,
    ]);

    const args = buildPackArgs({
      settings: desktopSettings,
      inputMarkdownPath: markdownSourcePath,
      outDir: packOutDir,
      reportOut: reportPath,
      bibliographyPath: bibliographySourcePath,
      resourcePaths,
      resourceMaps,
    });

    return {
      workspaceDir: workspace.workspaceDir,
      reportPath,
      packOutDir,
      packCwd,
      args,
    };
  }, [
    assets,
    bibFile,
    desktopSettings,
    mainFile,
    mainFileSourcePath,
    projectName,
  ]);

  const preflightAssetsSignature = assets
    .map((asset) =>
      asset.kind === 'folder'
        ? `folder:${normalizePath(asset.sourcePath || '').toLowerCase()}`
        : `file:${asset.id}:${toComparablePath(asset.relativePath || asset.name).toLowerCase()}:${asset.size}`,
    )
    .sort()
    .join('|');

  const preflightResourceSignature = resources
    .filter((resource) => resource.ignored || Boolean(resource.replacementAssetId))
    .map((resource) =>
      `${toComparablePath(resource.path).toLowerCase()}:${resource.replacementAssetId || ''}:${resource.ignored ? '1' : '0'}`,
    )
    .sort()
    .join('|');

  useEffect(() => {
    if (!isDesktopRuntime() || !runtimeReady || !mainFile || isPacking || isConverting || viewMode !== 'edit') {
      preflightRunIdRef.current += 1;
      return;
    }

    const runId = preflightRunIdRef.current + 1;
    preflightRunIdRef.current = runId;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const prepared = await preparePackRunContext('preflight-packed');
          if (cancelled || runId !== preflightRunIdRef.current) return;

          const { output, resolvedMdshipPath } = await runRuntimeCommand({
            settings: desktopSettings,
            mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
            cwd: prepared.packCwd,
            args: prepared.args,
            autoResolveBinary: true,
          });
          if (cancelled || runId !== preflightRunIdRef.current) return;

          if (resolvedMdshipPath) {
            setRuntimeMdshipPath(resolvedMdshipPath);
          }

          const report = await readPreflightReport(prepared.reportPath);
          if (cancelled || runId !== preflightRunIdRef.current) return;

          syncResourcesFromPreflight(report);

          if (!output.ok && !report) {
            console.log('[mdship] preflight check failed without report', {
              exitCode: output.exitCode,
              args: output.args,
              cwd: prepared.packCwd,
            });
          }
        } catch (error) {
          if (cancelled || runId !== preflightRunIdRef.current) return;
          console.log('[mdship] preflight check failed during pack preparation', {
            error: error instanceof Error ? error.message : String(error),
          });
        }
      })();
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    desktopSettings,
    isConverting,
    isPacking,
    mainFile,
    preflightAssetsSignature,
    preflightResourceSignature,
    preparePackRunContext,
    readPreflightReport,
    runtimeMdshipPath,
    runtimeReady,
    syncResourcesFromPreflight,
    viewMode,
  ]);

  const handleAssetSelect = (inputs: AssetSelectionInput[]) => {
    const newAssets = inputs
      .map((input): FileAsset | null => {
        if (input.file) {
          return {
            id: Math.random().toString(36).slice(2, 11),
            name: input.file.name,
            size: input.file.size,
            type: input.file.type,
            kind: input.kind,
            relativePath: input.relativePath ? toComparablePath(input.relativePath) : undefined,
            file: input.file,
          };
        }

        if (input.kind === 'folder' && input.sourcePath) {
          const normalizedSourcePath = input.sourcePath.trim();
          if (!normalizedSourcePath) return null;
          const resolvedName =
            input.displayName?.trim() || baseName(normalizedSourcePath) || normalizedSourcePath;
          return {
            id: Math.random().toString(36).slice(2, 11),
            name: resolvedName,
            size: 0,
            type: '',
            kind: 'folder',
            sourcePath: normalizedSourcePath,
          };
        }

        return null;
      })
      .filter((asset): asset is FileAsset => Boolean(asset));

    if (newAssets.length === 0) return;
    setAssets((previous) => [...previous, ...newAssets]);
  };

  const handlePickAssetFolderNative = async () => {
    if (!isDesktopRuntime()) return;
    try {
      const pickedFolder = await pickAssetFolder();
      if (!pickedFolder) return;
      const inputs: AssetSelectionInput[] = [{
        kind: 'folder',
        sourcePath: pickedFolder.path,
        displayName: pickedFolder.folderName,
      }];
      handleAssetSelect(inputs);
      setLastError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLastError(message || 'Failed to pick asset folder.');
    }
  };

  const handleAssetRemove = (id: string) => {
    setAssets((previous) => previous.filter((asset) => asset.id !== id));
  };

  const handleReplaceResource = (resourcePath: string, assetId: string) => {
    setResources((previous) =>
      previous.map((resource) =>
        resource.path === resourcePath
          ? { ...resource, replacementAssetId: assetId, isMissing: false }
          : resource,
      ),
    );
  };

  const handleIgnoreResource = (resourcePath: string, ignored: boolean) => {
    setResources((previous) =>
      previous.map((resource) => (
        resource.path === resourcePath
          ? { ...resource, ignored, isMissing: ignored ? false : resource.isMissing }
          : resource
      )),
    );
  };

  const triggerReplace = (path: string) => {
    setReplacingPath(path);
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  };

  const handleFileReplace = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !replacingPath) return;

    const nextAsset = {
      id: Math.random().toString(36).slice(2, 11),
      name: file.name,
      size: file.size,
      type: file.type,
      kind: 'file' as const,
      file,
    };
    setAssets((previous) => [...previous, nextAsset]);
    handleReplaceResource(replacingPath, nextAsset.id);
    setReplacingPath(null);
  };

  const handleSelectResource = (resource: ResourceItem) => {
    setSelectedResourcePath(resource.path);
    if (resource.lineIndex < 0) return;
    if (mdPreviewRef.current) {
      const lineElements = mdPreviewRef.current.querySelectorAll('.md-line');
      const targetLine = lineElements[resource.lineIndex] as HTMLElement;
      if (targetLine) {
        targetLine.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  const handlePackStep = async () => {
    if (!mainFile) return;
    if (!(await ensureRuntimeReady())) {
      return;
    }

    preflightRunIdRef.current += 1;
    setLastError(null);
    setIsPacking(true);
    setStatusMessage(t('studio.status.preparingWorkspace'));
    let failedOutput: CommandOutput | undefined;

    try {
      if (simulateSlow) {
        await delay(600);
      }

      const prepared = await preparePackRunContext();

      setStatusMessage(t('studio.status.runningPack'));
      const { output, resolvedMdshipPath } = await runRuntimeCommand({
        settings: desktopSettings,
        mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
        cwd: prepared.packCwd,
        args: prepared.args,
        autoResolveBinary: true,
      });
      failedOutput = output;
      if (resolvedMdshipPath) {
        setRuntimeMdshipPath(resolvedMdshipPath);
      }

      const report = await readPreflightReport(prepared.reportPath);
      syncResourcesFromPreflight(report);

      const resolvedPackedDocumentPath = resolvePackedDocumentPath(prepared.packOutDir, report?.pack?.document);
      setWorkspaceDir(prepared.workspaceDir);
      setPackOutDir(prepared.packOutDir);
      setPackedDocumentPath(resolvedPackedDocumentPath);

      await refreshWorkspaceFiles(prepared.workspaceDir);

      if (report?.success === false) {
        const missing = (report.missingResources || [])
          .map((item) => item.original)
          .filter((value): value is string => Boolean(value));
        if (missing.length > 0) {
          throw new Error(t('studio.rawErrors.missingResources', { list: missing.join(', ') }));
        }
      }

      if (!output.ok || report?.success === false) {
        assertRuntimeCommandOk({
          context: 'pack',
          output,
          binaryPath: output.binaryPath || resolvedMdshipPath,
          args: output.args,
          cwd: prepared.packCwd,
          fallbackMessage: t('studio.rawErrors.packFailed'),
        });
        throw new Error(t('studio.rawErrors.packFailed'));
      }

      setViewMode('preview');
      setStatusMessage(t('studio.status.packReady'));
    } catch (error) {
      const advice = buildErrorAdvice({
        t,
        context: 'pack',
        error,
        output: failedOutput,
        mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
      });
      setLastError(advice.message);
      setStatusMessage(t('studio.status.packFailed'));
    } finally {
      setIsPacking(false);
    }
  };

  const handleConvert = async () => {
    if (!workspaceDir || !packOutDir || !packedDocumentPath) {
      setLastError(t('studio.packFirstError'));
      return;
    }
    if (!(await ensureRuntimeReady())) {
      return;
    }

    const safeOutputName = ensurePdfFileName(outputFileName, `${slugify(projectName)}.pdf`);
    const base = safeOutputName.replace(/\.pdf$/i, '');
    const safeBase = slugify(base);
    const typOutputPath = `${workspaceDir}/${safeBase}.typ`;
    const pdfOutputPath = `${workspaceDir}/${safeBase}.pdf`;

    setLastError(null);
    setIsConverting(true);
    setStatusMessage(t('studio.status.runningConvert'));
    let failedOutput: CommandOutput | undefined;

    try {
      if (simulateSlow) {
        await delay(600);
      }

      const convertCwd = packOutDir;
      const convertInputPath = resolveCommandInputPath(convertCwd, packedDocumentPath);
      const args = buildConvertArgs({
        settings: desktopSettings,
        inputPath: convertInputPath,
        profile: selectedProfile,
        typOutputPath,
        pdfOutputPath,
        resourcePaths: [convertCwd],
      });

      const { output, resolvedMdshipPath } = await runRuntimeCommand({
        settings: desktopSettings,
        mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
        cwd: convertCwd,
        args,
        autoResolveBinary: true,
      });
      failedOutput = output;
      if (resolvedMdshipPath) {
        setRuntimeMdshipPath(resolvedMdshipPath);
      }

      assertRuntimeCommandOk({
        context: 'convert',
        output,
        binaryPath: output.binaryPath || resolvedMdshipPath,
        args: output.args,
        cwd: convertCwd,
        fallbackMessage: t('studio.rawErrors.convertFailed'),
      });

      await refreshWorkspaceFiles(
        workspaceDir,
        (file) => file.extension === 'pdf' && normalizePath(file.path).endsWith(`/${safeBase}.pdf`),
      );
      setStatusMessage(t('studio.status.convertComplete', { name: safeOutputName }));
    } catch (error) {
      const advice = buildErrorAdvice({
        t,
        context: 'convert',
        error,
        output: failedOutput,
        mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
      });
      setLastError(advice.message);
      setStatusMessage(t('studio.status.convertFailed'));
    } finally {
      setIsConverting(false);
    }
  };

  const handleViewSwitch = async (targetMode: ViewMode) => {
    if (targetMode === viewMode) return;
    if (targetMode === 'preview') {
      await handlePackStep();
      return;
    }
    setViewMode('edit');
  };

  const handleReset = () => {
    preflightRunIdRef.current += 1;
    setViewMode('edit');
    handleMainFileChange(null);
    setBibFile(null);
    setAssets([]);
    setProjectFiles([]);
    setResources([]);
    setMdContent('');
    setProjectName(t('studio.untitledProject'));
    setSelectedResultFile(null);
    setOutputFileName(t('studio.defaultOutputFileName'));
    setWorkspaceDir(null);
    setPackOutDir(null);
    setPackedDocumentPath(null);
    setRuntimeReady(false);
    setRuntimeMdshipPath('');
    setLastError(null);
    setStatusMessage('');
  };

  const handleBibSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) setBibFile(file);
  };

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-black font-sans text-zinc-900 dark:text-zinc-100 overflow-hidden flex flex-col">
      {desktopSettings.enableDebugPanel && (
        <DebugPanel
          isDebugOpen={isDebugOpen}
          setIsDebugOpen={setIsDebugOpen}
          viewMode={viewMode}
          setViewMode={setViewMode}
          isPacking={isPacking}
          setIsPacking={setIsPacking}
          simulateSlow={simulateSlow}
          setSimulateSlow={setSimulateSlow}
          setResources={setResources}
          setMainFile={handleMainFileChange}
        />
      )}

      <input type="file" ref={replaceInputRef} className="hidden" onChange={handleFileReplace} />

      <input type="file" ref={bibInputRef} className="hidden" accept=".bib" onChange={handleBibSelect} />

      <div className="flex-1 relative overflow-hidden flex flex-col">
        <AnimatePresence mode="wait">
          {!mainFile ? (
            <motion.div
              key="upload"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95, filter: 'blur(10px)' }}
              transition={{ duration: 0.3 }}
              className="flex-1 flex flex-col items-center justify-center p-8"
            >
              <div className="w-full max-w-md space-y-8">
                <div className="text-center space-y-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                    {t('studio.importProject')}
                  </h1>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    {t('studio.uploadPrompt')}
                  </p>
                </div>

                <UploadZone
                  mainFile={null}
                  onMainFileSelect={handleMainFileChange}
                  onMainFileSelectNative={isDesktopRuntime() ? handlePickMainFileNative : undefined}
                  assets={[]}
                  onAssetsSelect={() => {}}
                  onAssetRemove={() => {}}
                  hideAssets
                />
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="workspace"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="flex-1 flex flex-col h-full"
            >
              <Toolbar
                projectName={projectName}
                setProjectName={setProjectName}
                isEditingName={isEditingName}
                setIsEditingName={setIsEditingName}
                viewMode={viewMode}
                handleReset={handleReset}
                handleViewSwitch={handleViewSwitch}
                isPacking={isPacking}
                mainFile={mainFile}
                resources={resources}
                isConverting={isConverting}
                handleConvert={handleConvert}
                isConvertMenuOpen={isConvertMenuOpen}
                setIsConvertMenuOpen={setIsConvertMenuOpen}
                profiles={profiles}
                selectedProfile={selectedProfile}
                onProfileChange={setSelectedProfile}
                outputFileName={outputFileName}
                onOutputFileNameChange={setOutputFileName}
              />

              <div className="flex-1 overflow-hidden flex" ref={containerRef}>
                <div
                  style={{ width: `${leftPanelWidth}%`, perspective: '1200px' }}
                  className="bg-zinc-50/50 dark:bg-zinc-900/50 flex flex-col min-w-[250px] relative z-20"
                >
                  <motion.div
                    className="w-full h-full relative"
                    animate={{
                      scale: showLoading ? 0.85 : 1,
                      borderRadius: showLoading ? 16 : 0,
                      rotateY: viewMode === 'preview' ? 180 : 0,
                      borderWidth: showLoading ? 1 : 0,
                      borderColor: showLoading ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0)',
                      boxShadow: showLoading ? '0 25px 50px -12px rgba(0, 0, 0, 0.25)' : 'none',
                    }}
                    transition={{
                      rotateY: { duration: 0.6, ease: [0.16, 1, 0.3, 1] },
                      scale: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
                      borderRadius: { duration: 0.4 },
                      borderWidth: { duration: 0.4 },
                      borderColor: { duration: 0.4 },
                      boxShadow: { duration: 0.4 },
                    }}
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    <ConfigurationPanel
                      mainFile={mainFile}
                      setMainFile={handleMainFileChange}
                      bibFile={bibFile}
                      setBibFile={setBibFile}
                      bibInputRef={bibInputRef}
                      resources={resources}
                      selectedResourcePath={selectedResourcePath}
                      handleSelectResource={handleSelectResource}
                      assets={assets}
                      handleAssetSelect={handleAssetSelect}
                      onFolderSelectNative={isDesktopRuntime() ? handlePickAssetFolderNative : undefined}
                      handleAssetRemove={handleAssetRemove}
                      setAssets={setAssets}
                      triggerReplace={triggerReplace}
                      handleIgnoreResource={handleIgnoreResource}
                      showLoading={showLoading}
                    />

                    <ArtifactsPanel
                      projectFiles={projectFiles}
                      selectedResultFile={selectedResultFile}
                      setSelectedResultFile={setSelectedResultFile}
                      showLoading={showLoading}
                    />
                  </motion.div>

                  <AnimatePresence>
                    {showLoading && (
                      <motion.div
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.3 }}
                        className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none"
                      >
                        <div className="bg-white/10 dark:bg-black/40 backdrop-blur-md rounded-2xl p-6 shadow-2xl border border-white/20 dark:border-white/10 flex flex-col items-center gap-4 min-w-[170px]">
                          <div className="relative">
                            <div className="absolute inset-0 bg-indigo-500 blur-xl opacity-20 animate-pulse" />
                            <RefreshCw className="w-8 h-8 text-indigo-500 dark:text-indigo-400 animate-spin relative z-10" />
                          </div>
                          <div className="text-center">
                            <span className="text-sm font-semibold text-zinc-900 dark:text-white block">
                              {isConverting ? t('studio.converting') : t('studio.packing')}
                            </span>
                            <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mt-1">
                              {statusMessage || t('studio.runningMdship')}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                <div
                  className="w-px relative bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-400 dark:hover:bg-zinc-600 transition-colors cursor-col-resize z-10 flex items-center justify-center group"
                  onMouseDown={startResizing}
                >
                  <div className="absolute inset-y-0 -left-2 -right-2 bg-transparent z-20" />
                  <div className="absolute w-4 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shadow-sm pointer-events-none">
                    <GripVertical className="w-3 h-3 text-zinc-400" />
                  </div>
                </div>

                <div className="flex-1 bg-white dark:bg-zinc-950 flex flex-col min-w-0">
                  <div className="h-10 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between px-4 bg-zinc-50/30 dark:bg-zinc-900/30">
                    <div className="flex items-center gap-2">
                      {viewMode === 'edit' ? (
                        <>
                          <Search className="w-3.5 h-3.5 text-zinc-400" />
                          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                            {t('studio.sourcePreview')}
                          </span>
                        </>
                      ) : (
                        <>
                          <FileCode className="w-3.5 h-3.5 text-zinc-400" />
                          <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                            {selectedResultFile ? selectedResultFile.name : t('studio.outputPreview')}
                          </span>
                        </>
                      )}
                    </div>
                    {viewMode === 'edit' && selectedResourcePath && (
                      <span className="text-[10px] text-indigo-500 flex items-center gap-1 bg-indigo-50 dark:bg-indigo-900/20 px-2 py-0.5 rounded-full">
                        <ImageIcon className="w-3 h-3" />
                        {t('studio.highlightingSelection')}
                      </span>
                    )}
                  </div>

                  {(statusMessage || lastError) && (
                    <div className="border-b border-zinc-100 dark:border-zinc-800 px-4 py-2 text-xs">
                      {lastError ? (
                        <div className="flex items-start gap-2 text-red-600 dark:text-red-400">
                          <AlertTriangle className="w-3.5 h-3.5 mt-0.5" />
                          <CollapsibleText
                            text={lastError}
                            className="flex-1"
                            textClassName="whitespace-pre-wrap break-words"
                            detailsContentClassName="max-h-64 overflow-y-auto pr-2 font-mono text-[11px]"
                            collapsedMaxChars={900}
                            collapsedMaxLines={10}
                          />
                        </div>
                      ) : (
                        <span className="text-zinc-500 dark:text-zinc-400">{statusMessage}</span>
                      )}
                    </div>
                  )}

                  <div className="flex-1 overflow-hidden relative">
                    {viewMode === 'edit' ? (
                      <div
                        ref={mdPreviewRef}
                        className="w-full h-full overflow-y-auto p-8 font-mono text-sm leading-relaxed text-zinc-800 dark:text-zinc-300 selection:bg-indigo-100 dark:selection:bg-indigo-900/30"
                      >
                        {mdContent.split('\n').map((line, index) => {
                          const isSelected =
                            selectedResourcePath
                            && resources.some(
                              (resource) =>
                                resource.path === selectedResourcePath && resource.lineIndex === index,
                            );
                          return (
                            <div
                              key={index}
                              className={`md-line px-4 py-0.5 -mx-4 rounded flex group transition-colors duration-200 ${
                                isSelected
                                  ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-900 dark:text-indigo-100 ring-1 ring-indigo-200 dark:ring-indigo-500/20'
                                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                              }`}
                            >
                              <span className="w-8 shrink-0 text-zinc-300 dark:text-zinc-700 select-none text-right pr-4 text-xs pt-0.5 font-mono opacity-50">
                                {index + 1}
                              </span>
                              <span className="whitespace-pre-wrap break-words flex-1">{line || ' '}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <ArtifactPreview file={selectedResultFile} workspaceDir={workspaceDir} />
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
