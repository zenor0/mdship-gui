import { Dispatch, SetStateAction, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import {
  AssetSelectionInput,
  ConvertTarget,
  DesktopSettings,
  FileAsset,
  ManagedToolName,
  ProjectFile,
  ResourceItem,
  ViewMode,
} from '../../shared/types';
import {
  assertRuntimeCommandOk,
  buildManagedToolInstallFailureMessage,
  buildConvertArgs,
  buildErrorAdvice,
  buildPackArgs,
  clearResolvedBinaryCache,
  CommandOutput,
  createWorkspace,
  formatManagedToolInstallProgressLine,
  installManagedTool,
  exportWorkspaceDirectory,
  exportWorkspaceFile,
  isDesktopRuntime,
  listenManagedToolInstallProgress,
  listWorkspaceFiles,
  ManagedToolInstallProgress,
  pickAssetFolder,
  pickMarkdownFile,
  readWorkspaceTextFile,
  runCheck,
  runProfiles,
  runRuntimeCommand,
  WorkspaceFileEntry,
} from '../../infrastructure/runtime';

interface MdshipPreflightResource {
  original?: string;
  status?: string;
}

interface MdshipPreflightReport {
  success?: boolean;
  document?: string;
  resources?: MdshipPreflightResource[];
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
  comparablePath: string;
  segments: string[];
  lineIndex: number;
  matchText: string;
}

interface UseStudioWorkflowOptions {
  desktopSettings: DesktopSettings;
  t: TFunction;
  showConfirm: (options: {
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
  }) => Promise<boolean>;
}

interface UseStudioWorkflowResult {
  mainFile: File | null;
  mdContent: string;
  assets: FileAsset[];
  resources: ResourceItem[];
  selectedResourcePath: string | null;
  viewMode: ViewMode;
  projectName: string;
  isPacking: boolean;
  isConverting: boolean;
  projectFiles: ProjectFile[];
  selectedResultFile: ProjectFile | null;
  bibFile: File | null;
  convertTarget: ConvertTarget;
  selectedProfile: string;
  profiles: string[];
  outputFileName: string;
  exportWithDialog: boolean;
  simulateSlow: boolean;
  statusMessage: string;
  lastError: string | null;
  workspaceDir: string | null;
  showLoading: boolean;
  setViewMode: Dispatch<SetStateAction<ViewMode>>;
  setIsPacking: Dispatch<SetStateAction<boolean>>;
  setSimulateSlow: Dispatch<SetStateAction<boolean>>;
  setResources: Dispatch<SetStateAction<ResourceItem[]>>;
  setProjectName: Dispatch<SetStateAction<string>>;
  setConvertTarget: Dispatch<SetStateAction<ConvertTarget>>;
  setSelectedProfile: Dispatch<SetStateAction<string>>;
  setOutputFileName: Dispatch<SetStateAction<string>>;
  setExportWithDialog: Dispatch<SetStateAction<boolean>>;
  setSelectedResultFile: Dispatch<SetStateAction<ProjectFile | null>>;
  setBibFile: Dispatch<SetStateAction<File | null>>;
  setAssets: Dispatch<SetStateAction<FileAsset[]>>;
  setSelectedResourcePath: Dispatch<SetStateAction<string | null>>;
  handleMainFileChange: (file: File | null) => void;
  handlePickMainFileNative: () => Promise<void>;
  handleAssetSelect: (inputs: AssetSelectionInput[]) => void;
  handlePickAssetFolderNative: () => Promise<void>;
  handleAssetRemove: (id: string) => void;
  handleReplaceResource: (resourcePath: string, assetId: string) => void;
  handleIgnoreResource: (resourcePath: string, ignored: boolean) => void;
  handleConvert: () => Promise<void>;
  handleViewSwitch: (targetMode: ViewMode) => Promise<void>;
  handleReset: () => void;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface RuntimeProfileEntry {
  selector: string;
  format: string;
}

const DEFAULT_TYPST_PROFILE = 'typst/default';
const DEFAULT_OUTPUT_BASENAME = 'output';
const DEFAULT_PACKAGED_FOLDER_NAME = 'packed-output';
const TARGET_EXTENSION_MAP: Record<Exclude<ConvertTarget, 'packaged-folder'>, string> = {
  pdf: 'pdf',
  docx: 'docx',
  html: 'html',
  epub: 'epub',
};

const toManagedToolName = (value: string): ManagedToolName | null => {
  const normalized = value.trim().toLowerCase();
  if (normalized === 'mdship') return 'mdship';
  if (normalized === 'pandoc') return 'pandoc';
  if (normalized === 'typst') return 'typst';
  return null;
};

const getManagedToolLabel = (t: TFunction, name: ManagedToolName): string => {
  if (name === 'mdship') return t('settings.runtime.mdship');
  if (name === 'pandoc') return t('settings.runtime.pandoc');
  return t('settings.runtime.typst');
};

const getProfileFormatByTarget = (target: ConvertTarget): string | null => {
  if (target === 'pdf') return 'typst';
  if (target === 'docx') return 'word';
  return null;
};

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
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return output || 'output';
};

const ensureFileNameExtension = (value: string, fallback: string, extension: string): string => {
  const trimmed = value.trim();
  const next = trimmed || fallback;
  const normalizedExtension = extension.toLowerCase().replace(/^\./, '');
  const extensionPattern = new RegExp(`\\.${normalizedExtension}$`, 'i');
  return extensionPattern.test(next) ? next : `${next}.${normalizedExtension}`;
};

const replaceFileNameExtension = (
  value: string,
  extension: string,
  fallbackBaseName: string,
): string => {
  const trimmed = value.trim();
  const normalizedExtension = extension.toLowerCase().replace(/^\./, '');
  const base = (trimmed || fallbackBaseName).replace(/\.[a-z0-9]+$/i, '');
  return `${base || fallbackBaseName}.${normalizedExtension}`;
};

const normalizePath = (value: string): string => value.replace(/\\/g, '/').trim();

const collapsePathSegments = (value: string): string => {
  const normalized = normalizePath(value);
  if (!normalized) return '';

  const hasDrivePrefix = /^[a-zA-Z]:\//.test(normalized);
  const drivePrefix = hasDrivePrefix ? normalized.slice(0, 2) : '';
  const absolute = normalized.startsWith('/') || hasDrivePrefix;
  const segments: string[] = [];

  for (const rawSegment of normalized.replace(/^[a-zA-Z]:\//, '').split('/')) {
    const segment = rawSegment.trim();
    if (!segment || segment === '.') {
      continue;
    }

    if (segment === '..') {
      const previous = segments[segments.length - 1];
      if (previous && previous !== '..') {
        segments.pop();
      } else if (!absolute) {
        segments.push(segment);
      }
      continue;
    }

    segments.push(segment);
  }

  const joined = segments.join('/');
  if (hasDrivePrefix) {
    return joined ? `${drivePrefix}/${joined}` : `${drivePrefix}/`;
  }
  if (absolute) {
    return joined ? `/${joined}` : '/';
  }
  return joined;
};

const toPathSegments = (value: string): string[] =>
  collapsePathSegments(value)
    .split('/')
    .map((segment) => segment.trim())
    .filter(Boolean);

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

const toComparablePath = (value: string): string => collapsePathSegments(value).replace(/^\/+/, '');

const isExternalResourcePath = (value: string): boolean =>
  /^[a-z][a-z0-9+.-]*:/i.test(value) && !/^[a-z]:\//i.test(value);

const decodePathIfEncoded = (value: string): string => {
  if (!/%[0-9a-f]{2}/i.test(value)) {
    return value;
  }
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

const extractMarkdownDestination = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('<')) {
    const closingIndex = trimmed.indexOf('>');
    if (closingIndex > 0) {
      return trimmed.slice(1, closingIndex).trim();
    }
  }

  const titleSeparatorIndex = trimmed.search(/\s+(?=(?:"[^"]*"|'[^']*'|\([^)]*\))\s*$)/);
  if (titleSeparatorIndex >= 0) {
    return trimmed.slice(0, titleSeparatorIndex).trim();
  }

  return trimmed;
};

const normalizeResourceReference = (value: string): string => {
  const trimmed = extractMarkdownDestination(value).trim();
  if (!trimmed) return '';

  const decoded = decodePathIfEncoded(trimmed.replace(/^['"]|['"]$/g, ''));
  const normalized = collapsePathSegments(
    decoded
      .replace(/^file:(\/\/)?/i, '')
      .replace(/[?#].*$/, '')
      .replace(/^<+|>+$/g, ''),
  )
    .replace(/[?#].*$/, '')
    .replace(/^<+|>+$/g, '')
    .trim();
  if (!normalized || isExternalResourcePath(normalized)) {
    return '';
  }
  return normalized;
};

const MARKDOWN_LINK_OPENER_REGEX = /!?\[[^\]]*]\(/g;

const collectMarkdownLinkTargets = (
  line: string,
): Array<{ rawPath: string; matchText: string }> => {
  const matches: Array<{ rawPath: string; matchText: string }> = [];
  let openerMatch: RegExpExecArray | null = null;

  MARKDOWN_LINK_OPENER_REGEX.lastIndex = 0;
  while ((openerMatch = MARKDOWN_LINK_OPENER_REGEX.exec(line)) !== null) {
    const destinationStart = MARKDOWN_LINK_OPENER_REGEX.lastIndex;
    let cursor = destinationStart;
    let depth = 1;
    let escaped = false;

    while (cursor < line.length) {
      const character = line[cursor];
      if (escaped) {
        escaped = false;
        cursor += 1;
        continue;
      }
      if (character === '\\') {
        escaped = true;
        cursor += 1;
        continue;
      }
      if (character === '(') {
        depth += 1;
      } else if (character === ')') {
        depth -= 1;
        if (depth === 0) {
          break;
        }
      }
      cursor += 1;
    }

    if (depth !== 0) {
      continue;
    }

    matches.push({
      rawPath: line.slice(destinationStart, cursor),
      matchText: line.slice(openerMatch.index, cursor + 1),
    });
    MARKDOWN_LINK_OPENER_REGEX.lastIndex = cursor + 1;
  }

  return matches;
};

const buildMarkdownResourceHints = (
  content: string,
): {
  all: MarkdownResourceHint[];
  byComparable: Map<string, MarkdownResourceHint>;
  byBaseName: Map<string, MarkdownResourceHint[]>;
} => {
  const markdownRefDefinitionRegex = /^\s*\[[^\]]+]\s*:\s*(.+?)\s*$/g;
  const htmlResourceRegex =
    /<(?:img|source|video|audio|a|link|object|embed)[^>]*?(?:src|href|data)=["'](.*?)["']/gi;
  const all: MarkdownResourceHint[] = [];
  const byComparable = new Map<string, MarkdownResourceHint>();
  const byBaseName = new Map<string, MarkdownResourceHint[]>();

  const registerHint = (rawPath: string, lineIndex: number, matchText: string) => {
    const path = normalizeResourceReference(rawPath);
    if (!path) return;
    const comparablePath = toComparablePath(path);
    const comparableKey = comparablePath.toLowerCase();
    const hint: MarkdownResourceHint = {
      path,
      comparablePath,
      segments: toPathSegments(comparablePath),
      lineIndex,
      matchText,
    };

    all.push(hint);

    if (comparableKey && !byComparable.has(comparableKey)) {
      byComparable.set(comparableKey, hint);
    }

    const fileName = baseName(path).toLowerCase();
    if (fileName) {
      const hintsForName = byBaseName.get(fileName) || [];
      hintsForName.push(hint);
      byBaseName.set(fileName, hintsForName);
    }
  };

  content.split('\n').forEach((line, index) => {
    for (const match of collectMarkdownLinkTargets(line)) {
      registerHint(match.rawPath, index, match.matchText);
    }

    let match: RegExpExecArray | null = null;

    markdownRefDefinitionRegex.lastIndex = 0;
    while ((match = markdownRefDefinitionRegex.exec(line)) !== null) {
      registerHint(match[1], index, match[0]);
    }

    htmlResourceRegex.lastIndex = 0;
    while ((match = htmlResourceRegex.exec(line)) !== null) {
      registerHint(match[1], index, match[0]);
    }
  });

  return { all, byComparable, byBaseName };
};

const countCommonTrailingSegments = (left: string[], right: string[]): number => {
  let leftIndex = left.length - 1;
  let rightIndex = right.length - 1;
  let score = 0;

  while (leftIndex >= 0 && rightIndex >= 0) {
    if (left[leftIndex].toLowerCase() !== right[rightIndex].toLowerCase()) {
      break;
    }
    score += 1;
    leftIndex -= 1;
    rightIndex -= 1;
  }

  return score;
};

const findBestMarkdownResourceHint = (
  resourcePath: string,
  hints: ReturnType<typeof buildMarkdownResourceHints>,
): MarkdownResourceHint | undefined => {
  const normalizedPath = normalizeResourceReference(resourcePath);
  if (!normalizedPath) return undefined;

  const comparablePath = toComparablePath(normalizedPath);
  const comparableKey = comparablePath.toLowerCase();
  const exact = hints.byComparable.get(comparableKey);
  if (exact) {
    return exact;
  }

  const fileName = baseName(normalizedPath).toLowerCase();
  if (!fileName) {
    return undefined;
  }

  const candidates = hints.byBaseName.get(fileName) || [];
  if (candidates.length === 0) {
    return undefined;
  }

  const resourceSegments = toPathSegments(comparablePath);
  let bestCandidate: MarkdownResourceHint | undefined;
  let bestScore = -1;
  let hasTie = false;

  for (const candidate of candidates) {
    const score = countCommonTrailingSegments(resourceSegments, candidate.segments);
    if (score > bestScore) {
      bestCandidate = candidate;
      bestScore = score;
      hasTie = false;
      continue;
    }

    if (score === bestScore) {
      hasTie = true;
    }
  }

  if (!bestCandidate) {
    return undefined;
  }

  if (bestScore > 1) {
    return bestCandidate;
  }

  if (bestScore === 1 && !hasTie) {
    return bestCandidate;
  }

  return undefined;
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

const getPreflightDocument = (
  report: MdshipPreflightReport | null | undefined,
): string | undefined => {
  const nested = report?.pack?.document?.trim();
  if (nested) return nested;
  const direct = report?.document?.trim();
  return direct || undefined;
};

const getPreflightResources = (
  report: MdshipPreflightReport | null | undefined,
): MdshipPreflightResource[] => {
  const nested = Array.isArray(report?.pack?.resources) ? report?.pack?.resources : [];
  if (nested.length > 0) return nested;
  return Array.isArray(report?.resources) ? report?.resources : [];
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

export const useStudioWorkflow = ({
  desktopSettings,
  t,
  showConfirm,
}: UseStudioWorkflowOptions): UseStudioWorkflowResult => {
  const [mainFile, setMainFile] = useState<File | null>(null);
  const [mainFileSourcePath, setMainFileSourcePath] = useState<string | null>(null);
  const [mdContent, setMdContent] = useState<string>('');
  const [assets, setAssets] = useState<FileAsset[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [selectedResourcePath, setSelectedResourcePath] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<ViewMode>('edit');
  const [projectName, setProjectName] = useState<string>(() => t('studio.untitledProject'));
  const [isPacking, setIsPacking] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
  const [selectedResultFile, setSelectedResultFile] = useState<ProjectFile | null>(null);

  const [bibFile, setBibFile] = useState<File | null>(null);
  const [convertTarget, setConvertTarget] = useState<ConvertTarget>('pdf');
  const [selectedProfile, setSelectedProfile] = useState<string>(DEFAULT_TYPST_PROFILE);
  const [profileCatalog, setProfileCatalog] = useState<RuntimeProfileEntry[]>([
    { selector: DEFAULT_TYPST_PROFILE, format: 'typst' },
  ]);
  const [outputFileName, setOutputFileName] = useState<string>(() =>
    t('studio.defaultOutputFileName'),
  );
  const [exportWithDialog, setExportWithDialog] = useState(false);
  const [simulateSlow, setSimulateSlow] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [lastError, setLastError] = useState<string | null>(null);
  const [runtimeReady, setRuntimeReady] = useState(false);
  const [runtimeMdshipPath, setRuntimeMdshipPath] = useState<string>('');

  const [workspaceDir, setWorkspaceDir] = useState<string | null>(null);
  const [packOutDir, setPackOutDir] = useState<string | null>(null);
  const [packedDocumentPath, setPackedDocumentPath] = useState<string | null>(null);

  const preflightRunIdRef = useRef(0);
  const preflightInFlightRef = useRef(false);
  const preflightQueuedRef = useRef(false);
  const isMountedRef = useRef(true);
  const installingRuntimeToolsRef = useRef(false);
  const installProgressByToolRef = useRef<Record<string, ManagedToolInstallProgress>>({});
  const resourcesRef = useRef<ResourceItem[]>([]);
  const mdContentRef = useRef('');
  const [preflightRevision, setPreflightRevision] = useState(0);

  const showLoading = isPacking || isConverting;
  const currentProfileFormat = getProfileFormatByTarget(convertTarget);

  useEffect(
    () => () => {
      isMountedRef.current = false;
    },
    [],
  );

  useEffect(() => {
    if (!isDesktopRuntime()) {
      return;
    }

    let active = true;
    let unlisten: (() => void) | undefined;

    void listenManagedToolInstallProgress((progress) => {
      if (!active) {
        return;
      }

      installProgressByToolRef.current = {
        ...installProgressByToolRef.current,
        [progress.name]: progress,
      };

      if (!installingRuntimeToolsRef.current) {
        return;
      }

      setStatusMessage(formatManagedToolInstallProgressLine(t, progress));
      if (progress.status === 'failed' && progress.error) {
        setLastError(
          buildManagedToolInstallFailureMessage({
            t,
            progress,
            fallbackMessage: progress.error,
          }),
        );
      }
    }).then((dispose) => {
      unlisten = dispose;
    });

    return () => {
      active = false;
      if (unlisten) {
        unlisten();
      }
    };
  }, [t]);

  const profiles = useMemo(() => {
    if (!currentProfileFormat) {
      return [];
    }

    const matched = profileCatalog
      .filter((entry) => entry.format === currentProfileFormat && entry.selector)
      .map((entry) => entry.selector);
    const deduped = Array.from(new Set(matched));

    if (deduped.length > 0) {
      return deduped;
    }
    if (currentProfileFormat === 'typst') {
      return [DEFAULT_TYPST_PROFILE];
    }
    return [];
  }, [currentProfileFormat, profileCatalog]);

  const handleMainFileChange = useCallback((file: File | null) => {
    setMainFile(file);
    setMainFileSourcePath(getNativeFilePath(file));
    setResources([]);
    setSelectedResourcePath(null);
  }, []);

  useEffect(() => {
    if (profiles.length === 0) {
      setSelectedProfile('');
      return;
    }

    setSelectedProfile((current) => (profiles.includes(current) ? current : profiles[0]));
  }, [profiles]);

  useEffect(() => {
    if (convertTarget === 'packaged-folder') {
      return;
    }

    const extension = TARGET_EXTENSION_MAP[convertTarget];
    setOutputFileName((current) =>
      replaceFileNameExtension(current, extension, DEFAULT_OUTPUT_BASENAME),
    );
  }, [convertTarget]);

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
    clearResolvedBinaryCache();
    preflightRunIdRef.current += 1;
    preflightQueuedRef.current = false;
    setRuntimeReady(false);
    setRuntimeMdshipPath('');
  }, [
    desktopSettings.mdshipPath,
    desktopSettings.cliConfigPath,
    desktopSettings.cliDebugMode,
    desktopSettings.cliLogLevel,
    desktopSettings.toolInstallLocation,
    desktopSettings.toolInstallCustomRoot,
  ]);

  const installManagedDependencies = useCallback(
    async (toolNames: ManagedToolName[]): Promise<boolean> => {
      const uniqueNames = Array.from(new Set(toolNames));
      if (uniqueNames.length === 0) {
        return false;
      }
      for (const name of uniqueNames) {
        delete installProgressByToolRef.current[name];
      }
      const displayNames = uniqueNames.map((name) => getManagedToolLabel(t, name)).join(', ');

      const confirmed = await showConfirm({
        title: t('studio.runtimeInstallPromptTitle'),
        message: t('studio.runtimeInstallPromptMessage', {
          names: displayNames,
        }),
        confirmText: t('studio.runtimeInstallPromptConfirm'),
        cancelText: t('common.cancel'),
      });

      if (!confirmed) {
        return false;
      }

      setStatusMessage(
        t('studio.status.installingRuntime', {
          names: displayNames,
        }),
      );
      installingRuntimeToolsRef.current = true;

      try {
        for (const name of uniqueNames) {
          await installManagedTool({
            settings: desktopSettings,
            name,
          });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        const matchingProgress = uniqueNames
          .map((name) => installProgressByToolRef.current[name])
          .find((item) => item?.status === 'failed');
        setLastError(
          buildManagedToolInstallFailureMessage({
            t,
            progress: matchingProgress,
            fallbackMessage: message || t('studio.rawErrors.runtimeInstallFailed'),
          }),
        );
        return false;
      } finally {
        installingRuntimeToolsRef.current = false;
      }

      clearResolvedBinaryCache();
      setRuntimeReady(false);
      return true;
    },
    [desktopSettings, showConfirm, t],
  );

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

      const installableMissingDependencies = Array.from(
        new Set(
          (data?.dependencies || [])
            .filter((item) => item.status !== 'ok')
            .map((item) => toManagedToolName(item.name))
            .filter((item): item is ManagedToolName => Boolean(item)),
        ),
      );

      if (installableMissingDependencies.length > 0) {
        const installed = await installManagedDependencies(installableMissingDependencies);
        if (installed) {
          return ensureRuntimeReady();
        }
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
      const shouldOfferMdshipInstall =
        (typeof error === 'object' &&
          error !== null &&
          (('runtimeKind' in error &&
            (error as { runtimeKind?: unknown }).runtimeKind === 'binaryMissing') ||
            ('runtimeCode' in error &&
              (error as { runtimeCode?: unknown }).runtimeCode === 'BRIDGE_BINARY_NOT_FOUND'))) ||
        (error instanceof Error && /mdship|binary candidate/i.test(error.message));

      const installed = shouldOfferMdshipInstall
        ? await installManagedDependencies(['mdship'])
        : false;
      if (installed) {
        return ensureRuntimeReady();
      }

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
  }, [desktopSettings, installManagedDependencies, runtimeMdshipPath, runtimeReady, t]);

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
    const extension =
      convertTarget === 'packaged-folder' ? 'pdf' : TARGET_EXTENSION_MAP[convertTarget];
    setOutputFileName(`${slugify(name)}.${extension}`);

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      mdContentRef.current = content;
      setMdContent(content);
    };
    reader.readAsText(mainFile);
  }, [convertTarget, mainFile, t]);

  useEffect(() => {
    if (!isDesktopRuntime()) {
      setProfileCatalog([{ selector: DEFAULT_TYPST_PROFILE, format: 'typst' }]);
      return;
    }

    let active = true;
    const loadProfiles = async () => {
      let failedOutput: CommandOutput | undefined;
      try {
        const runtimeOk = await ensureRuntimeReady();
        if (!runtimeOk) {
          if (!active) return;
          setProfileCatalog([{ selector: DEFAULT_TYPST_PROFILE, format: 'typst' }]);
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

        if (!active) return;
        const nextProfiles = (data?.profiles || [])
          .map((entry) => {
            const selector = (entry.selector || '').trim();
            if (!selector) return null;
            return {
              selector,
              format: (entry.format || '').trim().toLowerCase(),
            };
          })
          .filter((entry): entry is RuntimeProfileEntry => Boolean(entry));
        setProfileCatalog(
          nextProfiles.length > 0
            ? nextProfiles
            : [{ selector: DEFAULT_TYPST_PROFILE, format: 'typst' }],
        );
      } catch (error) {
        if (!active) return;
        setProfileCatalog([{ selector: DEFAULT_TYPST_PROFILE, format: 'typst' }]);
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

  const refreshWorkspaceFiles = useCallback(
    async (rootPath: string, preferredFileMatcher?: (file: ProjectFile) => boolean) => {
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

      const fallback =
        allFiles.find((file) => file.extension === 'pdf') ||
        allFiles.find((file) => file.extension === 'json') ||
        allFiles[0] ||
        null;
      setSelectedResultFile(fallback);
    },
    [],
  );

  const syncResourcesFromPreflight = useCallback((report: MdshipPreflightReport | null) => {
    if (!report) return;

    const hints = buildMarkdownResourceHints(mdContentRef.current);
    const preflightResources = new Map<
      string,
      {
        path: string;
        isMissing: boolean;
        hint?: MarkdownResourceHint;
      }
    >();

    const registerPreflightResource = (value?: string, isMissing = false) => {
      const path = normalizeResourceReference(value || '');
      if (!path) return;
      const hint = findBestMarkdownResourceHint(path, hints);
      const key = (hint?.comparablePath || toComparablePath(path)).toLowerCase();
      if (!key) return;

      const existing = preflightResources.get(key);
      if (!existing) {
        preflightResources.set(key, {
          path: hint?.path || path,
          isMissing,
          hint,
        });
        return;
      }

      if (isMissing) {
        existing.isMissing = true;
      }

      if (!existing.hint && hint) {
        existing.hint = hint;
      }
    };

    for (const resource of getPreflightResources(report)) {
      registerPreflightResource(
        resource.original,
        (resource.status || '').toLowerCase() === 'missing',
      );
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
        const hint = entry.hint || findBestMarkdownResourceHint(entry.path, hints);
        const existing =
          previousByKey.get(key) ||
          (hint ? previousByKey.get(hint.comparablePath.toLowerCase()) : undefined);
        const ignored = existing?.ignored ?? false;
        const replacementAssetId = existing?.replacementAssetId;
        nextResources.push({
          path: hint?.path || existing?.path || entry.path,
          isMissing: ignored || Boolean(replacementAssetId) ? false : entry.isMissing,
          ignored,
          lineIndex: hint?.lineIndex ?? existing?.lineIndex ?? -1,
          matchText: hint?.matchText ?? existing?.matchText ?? entry.path,
          replacementAssetId,
        });
      }

      return nextResources.sort(
        (left, right) =>
          Number(right.isMissing) - Number(left.isMissing) || left.path.localeCompare(right.path),
      );
    });

    setSelectedResourcePath((current) => {
      if (!current) return current;
      const key = toComparablePath(current).toLowerCase();
      return preflightResources.get(key)?.path || null;
    });
  }, []);

  const readPreflightReport = useCallback(
    async (reportPath: string): Promise<MdshipPreflightReport | null> => {
      try {
        const rawReport = await readWorkspaceTextFile(reportPath);
        return JSON.parse(rawReport) as MdshipPreflightReport;
      } catch {
        return null;
      }
    },
    [],
  );

  const preparePackRunContext = useCallback(
    async (packOutDirName?: string): Promise<PreparedPackRunContext> => {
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
      const nextPackOutDir = trimmedPackOutDirName
        ? `${workspace.workspaceDir}/${trimmedPackOutDirName}`
        : workspace.workspaceDir;
      const markdownSourcePath =
        mainFileSourcePath || getNativeFilePath(mainFile) || workspace.inputMarkdownPath;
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
        outDir: nextPackOutDir,
        reportOut: reportPath,
        bibliographyPath: bibliographySourcePath,
        resourcePaths,
        resourceMaps,
      });

      return {
        workspaceDir: workspace.workspaceDir,
        reportPath,
        packOutDir: nextPackOutDir,
        packCwd,
        args,
      };
    },
    [assets, bibFile, desktopSettings, mainFile, mainFileSourcePath, projectName],
  );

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
    .map(
      (resource) =>
        `${toComparablePath(resource.path).toLowerCase()}:${resource.replacementAssetId || ''}:${resource.ignored ? '1' : '0'}`,
    )
    .sort()
    .join('|');

  useEffect(() => {
    if (
      !isDesktopRuntime() ||
      !runtimeReady ||
      !mainFile ||
      isPacking ||
      isConverting ||
      viewMode !== 'edit'
    ) {
      preflightRunIdRef.current += 1;
      preflightQueuedRef.current = false;
      return;
    }

    if (preflightInFlightRef.current) {
      preflightQueuedRef.current = true;
      return;
    }

    const runId = preflightRunIdRef.current + 1;
    preflightRunIdRef.current = runId;
    let cancelled = false;
    let started = false;

    const timer = window.setTimeout(() => {
      started = true;
      preflightInFlightRef.current = true;
      preflightQueuedRef.current = false;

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
        } finally {
          preflightInFlightRef.current = false;
          if (preflightQueuedRef.current && isMountedRef.current) {
            preflightQueuedRef.current = false;
            setPreflightRevision((value) => value + 1);
          }
        }
      })();
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (started) {
        preflightQueuedRef.current = true;
      }
    };
  }, [
    desktopSettings,
    isConverting,
    isPacking,
    mainFile,
    preflightAssetsSignature,
    preflightResourceSignature,
    preparePackRunContext,
    preflightRevision,
    readPreflightReport,
    runtimeMdshipPath,
    runtimeReady,
    syncResourcesFromPreflight,
    viewMode,
  ]);

  const handleAssetSelect = useCallback((inputs: AssetSelectionInput[]) => {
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
  }, []);

  const handlePickAssetFolderNative = useCallback(async () => {
    if (!isDesktopRuntime()) return;
    try {
      const pickedFolder = await pickAssetFolder();
      if (!pickedFolder) return;
      const inputs: AssetSelectionInput[] = [
        {
          kind: 'folder',
          sourcePath: pickedFolder.path,
          displayName: pickedFolder.folderName,
        },
      ];
      handleAssetSelect(inputs);
      setLastError(null);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setLastError(message || 'Failed to pick asset folder.');
    }
  }, [handleAssetSelect]);

  const handleAssetRemove = useCallback((id: string) => {
    setAssets((previous) => previous.filter((asset) => asset.id !== id));
  }, []);

  const handleReplaceResource = useCallback((resourcePath: string, assetId: string) => {
    setResources((previous) =>
      previous.map((resource) =>
        resource.path === resourcePath
          ? { ...resource, replacementAssetId: assetId, isMissing: false }
          : resource,
      ),
    );
  }, []);

  const handleIgnoreResource = useCallback((resourcePath: string, ignored: boolean) => {
    setResources((previous) =>
      previous.map((resource) =>
        resource.path === resourcePath
          ? { ...resource, ignored, isMissing: ignored ? false : resource.isMissing }
          : resource,
      ),
    );
  }, []);

  const handlePackStep = useCallback(async () => {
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

      const resolvedPackedDocumentPath = resolvePackedDocumentPath(
        prepared.packOutDir,
        getPreflightDocument(report),
      );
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
  }, [
    desktopSettings,
    ensureRuntimeReady,
    mainFile,
    preparePackRunContext,
    readPreflightReport,
    refreshWorkspaceFiles,
    runtimeMdshipPath,
    simulateSlow,
    syncResourcesFromPreflight,
    t,
  ]);

  const handleConvert = useCallback(async () => {
    if (!workspaceDir || !packOutDir || !packedDocumentPath) {
      setLastError(t('studio.packFirstError'));
      return;
    }
    if (!(await ensureRuntimeReady())) {
      return;
    }

    setLastError(null);
    setIsConverting(true);
    let failedOutput: CommandOutput | undefined;
    let exportPhase = false;

    try {
      if (simulateSlow) {
        await delay(600);
      }

      if (convertTarget === 'packaged-folder') {
        if (!exportWithDialog) {
          setStatusMessage(t('studio.status.exportFolderComplete', { path: packOutDir }));
          return;
        }

        exportPhase = true;
        setStatusMessage(t('studio.status.exportingPackagedFolder'));
        const suggestedFolderName = `${slugify(projectName || DEFAULT_PACKAGED_FOLDER_NAME)}-packed`;
        const exportedFolderPath = await exportWorkspaceDirectory(packOutDir, suggestedFolderName);
        if (!exportedFolderPath) {
          setStatusMessage(t('studio.status.exportCancelled'));
          return;
        }
        setStatusMessage(t('studio.status.exportFolderComplete', { path: exportedFolderPath }));
        return;
      }

      const targetExtension = TARGET_EXTENSION_MAP[convertTarget];
      const safeOutputName = ensureFileNameExtension(
        outputFileName,
        `${slugify(projectName)}.${targetExtension}`,
        targetExtension,
      );
      const base = safeOutputName.replace(/\.[a-z0-9]+$/i, '');
      const safeBase = slugify(base);
      const outputPath = `${packOutDir}/${safeBase}.${targetExtension}`;
      const typOutputPath = convertTarget === 'pdf' ? `${packOutDir}/${safeBase}.typ` : undefined;

      setStatusMessage(t('studio.status.runningConvert'));
      const convertCwd = packOutDir;
      const convertInputPath = resolveCommandInputPath(convertCwd, packedDocumentPath);
      const args = buildConvertArgs({
        settings: desktopSettings,
        inputPath: convertInputPath,
        format: convertTarget,
        profile: selectedProfile || undefined,
        outputPath,
        typOutputPath,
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
        (file) =>
          file.extension === targetExtension &&
          normalizePath(file.path).endsWith(`/${safeBase}.${targetExtension}`),
      );
      if (!exportWithDialog) {
        setStatusMessage(
          t('studio.status.convertCompleteAt', { name: safeOutputName, path: outputPath }),
        );
        return;
      }

      exportPhase = true;
      setStatusMessage(t('studio.status.exportingFile'));
      const exportedFilePath = await exportWorkspaceFile(outputPath, safeOutputName);
      if (!exportedFilePath) {
        setStatusMessage(t('studio.status.exportCancelled'));
        return;
      }
      setStatusMessage(t('studio.status.exportComplete', { name: safeOutputName }));
    } catch (error) {
      if (failedOutput && !exportPhase) {
        const advice = buildErrorAdvice({
          t,
          context: 'convert',
          error,
          output: failedOutput,
          mdshipPath: runtimeMdshipPath || desktopSettings.mdshipPath,
        });
        setLastError(advice.message);
        setStatusMessage(t('studio.status.convertFailed'));
      } else {
        const message = error instanceof Error ? error.message : t('studio.rawErrors.exportFailed');
        setLastError(message || t('studio.rawErrors.exportFailed'));
        setStatusMessage(t('studio.status.exportFailed'));
      }
    } finally {
      setIsConverting(false);
    }
  }, [
    convertTarget,
    desktopSettings,
    ensureRuntimeReady,
    outputFileName,
    packOutDir,
    packedDocumentPath,
    projectName,
    refreshWorkspaceFiles,
    runtimeMdshipPath,
    selectedProfile,
    exportWithDialog,
    simulateSlow,
    t,
    workspaceDir,
  ]);

  const handleViewSwitch = useCallback(
    async (targetMode: ViewMode) => {
      if (targetMode === viewMode) return;
      if (targetMode === 'preview') {
        await handlePackStep();
        return;
      }
      setViewMode('edit');
    },
    [handlePackStep, viewMode],
  );

  const handleReset = useCallback(() => {
    preflightRunIdRef.current += 1;
    setViewMode('edit');
    handleMainFileChange(null);
    setBibFile(null);
    setAssets([]);
    setProjectFiles([]);
    setResources([]);
    setMdContent('');
    setProjectName(t('studio.untitledProject'));
    setConvertTarget('pdf');
    setSelectedProfile(DEFAULT_TYPST_PROFILE);
    setProfileCatalog([{ selector: DEFAULT_TYPST_PROFILE, format: 'typst' }]);
    setExportWithDialog(false);
    setSelectedResultFile(null);
    setOutputFileName(t('studio.defaultOutputFileName'));
    setWorkspaceDir(null);
    setPackOutDir(null);
    setPackedDocumentPath(null);
    setRuntimeReady(false);
    setRuntimeMdshipPath('');
    setLastError(null);
    setStatusMessage('');
  }, [handleMainFileChange, t]);

  return {
    mainFile,
    mdContent,
    assets,
    resources,
    selectedResourcePath,
    viewMode,
    projectName,
    isPacking,
    isConverting,
    projectFiles,
    selectedResultFile,
    bibFile,
    convertTarget,
    selectedProfile,
    profiles,
    outputFileName,
    exportWithDialog,
    simulateSlow,
    statusMessage,
    lastError,
    workspaceDir,
    showLoading,
    setViewMode,
    setIsPacking,
    setSimulateSlow,
    setResources,
    setProjectName,
    setConvertTarget,
    setSelectedProfile,
    setOutputFileName,
    setExportWithDialog,
    setSelectedResultFile,
    setBibFile,
    setAssets,
    setSelectedResourcePath,
    handleMainFileChange,
    handlePickMainFileNative,
    handleAssetSelect,
    handlePickAssetFolderNative,
    handleAssetRemove,
    handleReplaceResource,
    handleIgnoreResource,
    handleConvert,
    handleViewSwitch,
    handleReset,
  };
};
