import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { ManagedToolInstallLocation, ManagedToolName } from '../../shared/types';
import { sanitizeTerminalOutput } from './sanitize';

export interface RuntimeStructuredError {
  source: string;
  code: string;
  kind?: string | null;
  message: string;
  suggestions?: string[];
  details?: unknown;
}

export interface CommandRequest {
  mdshipPath?: string;
  args: string[];
  cwd?: string;
  debugLogs?: boolean;
  toolInstallLocation?: ManagedToolInstallLocation;
  toolInstallCustomRoot?: string;
}

export interface ManagedToolConfig {
  installLocation?: ManagedToolInstallLocation;
  customRoot?: string;
}

export interface ManagedRuntimeTool {
  name: ManagedToolName;
  label: string;
  installed: boolean;
  version?: string | null;
  binaryPath?: string | null;
  installDir?: string | null;
  managedRoot?: string | null;
  installLocation?: ManagedToolInstallLocation | null;
  source?: string | null;
  repo: string;
}

export interface InstallManagedRuntimeToolRequest {
  name: ManagedToolName;
  config?: ManagedToolConfig;
}

export type ManagedToolInstallPhase =
  | 'preparing'
  | 'resolvingRelease'
  | 'downloading'
  | 'extracting'
  | 'activating'
  | 'completed'
  | 'failed';

export type ManagedToolInstallStatus = 'running' | 'completed' | 'failed';

export interface ManagedToolInstallProgress {
  operationId: string;
  name: ManagedToolName;
  label: string;
  repo: string;
  status: ManagedToolInstallStatus;
  phase: ManagedToolInstallPhase;
  message: string;
  version?: string | null;
  assetName?: string | null;
  installLocation?: ManagedToolInstallLocation | null;
  managedRoot?: string | null;
  downloadedBytes?: number | null;
  totalBytes?: number | null;
  error?: string | null;
}

export interface CommandOutput {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  binaryPath: string;
  args: string[];
  error?: RuntimeStructuredError | null;
}

export interface WorkspaceAssetInput {
  id: string;
  fileName: string;
  base64: string;
  relativePath?: string;
}

export interface CreateWorkspaceRequest {
  projectName?: string;
  markdownFileName: string;
  markdownContent: string;
  bibliographyFileName?: string;
  bibliographyContent?: string;
  assets: WorkspaceAssetInput[];
}

export interface WorkspaceAssetPath {
  id: string;
  fileName: string;
  path: string;
}

export interface CreateWorkspaceOutput {
  workspaceDir: string;
  inputMarkdownPath: string;
  bibliographyPath: string | null;
  assetsDir: string;
  assetPaths: WorkspaceAssetPath[];
}

export interface WorkspaceFileEntry {
  id: string;
  name: string;
  type: 'file' | 'folder';
  extension: string | null;
  content: string | null;
  children: WorkspaceFileEntry[] | null;
  path: string;
  size: number | null;
}

export interface WorkspaceHistoryEntry {
  path: string;
  name: string;
  updatedAtUnixMs: number;
  sizeBytes: number;
}

export interface WorkspaceCacheSummary {
  workspaceCount: number;
  totalBytes: number;
}

export interface CleanupWorkspaceCacheRequest {
  keepHistory: boolean;
  maxEntries?: number;
  maxTotalBytes?: number;
  preservePaths?: string[];
}

export interface CleanupWorkspaceCacheResult {
  removedPaths: string[];
  workspaceCount: number;
  totalBytes: number;
}

export interface ResolveResourcePathsRequest {
  roots: string[];
  resourcePaths: string[];
}

export interface ResolvedResourcePath {
  resourcePath: string;
  resolvedPath: string;
}

export interface PickedTextFile {
  path: string;
  fileName: string;
  content: string;
}

export interface PickedAssetFolder {
  path: string;
  folderName: string;
}

export type AppSettingsPayload = Record<string, unknown>;

const DESKTOP_ONLY_ERROR = 'is only available in Tauri runtime.';
const MAX_RUNTIME_LOG_PREVIEW = 4000;
export const MANAGED_TOOL_INSTALL_PROGRESS_EVENT = 'managed-tool-install-progress';

const truncateForLog = (value: string): string =>
  value.length > MAX_RUNTIME_LOG_PREVIEW
    ? `${value.slice(0, MAX_RUNTIME_LOG_PREVIEW)}...(truncated)`
    : value;

const quoteShellArg = (value: string): string => {
  if (!value) return "''";
  if (/^[a-zA-Z0-9_./:@%+=,-]+$/.test(value)) {
    return value;
  }
  return `'${value.replace(/'/g, `'\\''`)}'`;
};

const formatCommandLine = (binaryPath: string, args: string[]): string =>
  [binaryPath, ...args].map((item) => quoteShellArg(item)).join(' ');

const isDesktopRuntimeInternal = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }
  return Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
};

const invokeDesktop = async <T>(
  command: string,
  payload: Record<string, unknown> | undefined,
  operationName: string,
): Promise<T> => {
  if (!isDesktopRuntimeInternal()) {
    throw new Error(`${operationName} ${DESKTOP_ONLY_ERROR}`);
  }
  return invoke<T>(command, payload);
};

export const isDesktopRuntime = isDesktopRuntimeInternal;

export const detectRuntimeBinaries = async (): Promise<string[]> => {
  return detectRuntimeBinariesWithConfig();
};

export const detectRuntimeBinariesWithConfig = async (
  config?: ManagedToolConfig,
): Promise<string[]> => {
  if (!isDesktopRuntimeInternal()) {
    return [];
  }
  return invoke<string[]>('detect_mdship_binaries', {
    config: config
      ? {
          installLocation: config.installLocation || null,
          customRoot: config.customRoot?.trim() || null,
        }
      : null,
  });
};

export const listManagedRuntimeTools = async (
  config?: ManagedToolConfig,
): Promise<ManagedRuntimeTool[]> =>
  invokeDesktop<ManagedRuntimeTool[]>(
    'list_managed_runtime_tools',
    {
      config: config
        ? {
            installLocation: config.installLocation || null,
            customRoot: config.customRoot?.trim() || null,
          }
        : null,
    },
    'listManagedRuntimeTools',
  );

export const installManagedRuntimeTool = async (
  request: InstallManagedRuntimeToolRequest,
): Promise<ManagedRuntimeTool> =>
  invokeDesktop<ManagedRuntimeTool>(
    'install_managed_runtime_tool',
    {
      request: {
        name: request.name,
        config: request.config
          ? {
              installLocation: request.config.installLocation || null,
              customRoot: request.config.customRoot?.trim() || null,
            }
          : null,
      },
    },
    'installManagedRuntimeTool',
  );

export const listenManagedToolInstallProgress = async (
  handler: (progress: ManagedToolInstallProgress) => void,
): Promise<UnlistenFn> => {
  if (!isDesktopRuntimeInternal()) {
    return () => {};
  }

  return listen<ManagedToolInstallProgress>(MANAGED_TOOL_INSTALL_PROGRESS_EVENT, (event) =>
    handler(event.payload),
  );
};

export const createWorkspace = async (
  request: CreateWorkspaceRequest,
): Promise<CreateWorkspaceOutput> =>
  invokeDesktop<CreateWorkspaceOutput>('create_mdship_workspace', { request }, 'createWorkspace');

export const listWorkspaceFiles = async (rootDir: string): Promise<WorkspaceFileEntry[]> =>
  invokeDesktop<WorkspaceFileEntry[]>('list_workspace_files', { rootDir }, 'listWorkspaceFiles');

export const listWorkspaceHistory = async (): Promise<WorkspaceHistoryEntry[]> =>
  invokeDesktop<WorkspaceHistoryEntry[]>(
    'list_workspace_history',
    undefined,
    'listWorkspaceHistory',
  );

export const getWorkspaceCacheSummary = async (): Promise<WorkspaceCacheSummary> =>
  invokeDesktop<WorkspaceCacheSummary>(
    'get_workspace_cache_summary',
    undefined,
    'getWorkspaceCacheSummary',
  );

export const cleanupWorkspaceCache = async (
  request: CleanupWorkspaceCacheRequest,
): Promise<CleanupWorkspaceCacheResult> =>
  invokeDesktop<CleanupWorkspaceCacheResult>(
    'cleanup_workspace_cache',
    {
      request: {
        keepHistory: request.keepHistory,
        maxEntries: request.maxEntries ?? null,
        maxTotalBytes: request.maxTotalBytes ?? null,
        preservePaths: request.preservePaths ?? [],
      },
    },
    'cleanupWorkspaceCache',
  );

export const readWorkspaceTextFile = async (path: string): Promise<string> =>
  invokeDesktop<string>('read_workspace_text_file', { path }, 'readWorkspaceTextFile');

export const readWorkspaceFileBase64 = async (path: string): Promise<string> =>
  invokeDesktop<string>('read_workspace_file_base64', { path }, 'readWorkspaceFileBase64');

export const resolveResourcePaths = async (
  request: ResolveResourcePathsRequest,
): Promise<ResolvedResourcePath[]> =>
  invokeDesktop<ResolvedResourcePath[]>(
    'resolve_resource_paths',
    {
      request: {
        roots: request.roots,
        resourcePaths: request.resourcePaths,
      },
    },
    'resolveResourcePaths',
  );

export const pickMarkdownFile = async (): Promise<PickedTextFile | null> =>
  invokeDesktop<PickedTextFile | null>('pick_markdown_file', undefined, 'pickMarkdownFile');

export const pickAssetFolder = async (): Promise<PickedAssetFolder | null> =>
  invokeDesktop<PickedAssetFolder | null>('pick_asset_folder', undefined, 'pickAssetFolder');

export const pickDirectory = async (): Promise<string | null> =>
  invokeDesktop<string | null>('pick_directory', undefined, 'pickDirectory');

export const pickFile = async (): Promise<string | null> =>
  invokeDesktop<string | null>('pick_file', undefined, 'pickFile');

export const pickBibliographyFile = async (): Promise<string | null> =>
  invokeDesktop<string | null>('pick_bibliography_file', undefined, 'pickBibliographyFile');

export const pickCliConfigFile = async (): Promise<string | null> =>
  invokeDesktop<string | null>('pick_cli_config_file', undefined, 'pickCliConfigFile');

export const pickTemplateFile = async (): Promise<string | null> =>
  invokeDesktop<string | null>('pick_template_file', undefined, 'pickTemplateFile');

export const openMainDevtools = async (): Promise<void> =>
  invokeDesktop<void>('open_main_devtools', undefined, 'openMainDevtools');

export const getAppLogDir = async (): Promise<string> =>
  invokeDesktop<string>('get_app_log_dir', undefined, 'getAppLogDir');

export const revealAppLogDir = async (): Promise<string> =>
  invokeDesktop<string>('reveal_app_log_dir', undefined, 'revealAppLogDir');

export const loadAppSettings = async (): Promise<AppSettingsPayload | null> =>
  invokeDesktop<AppSettingsPayload | null>('load_app_settings', undefined, 'loadAppSettings');

export const saveAppSettings = async (settings: AppSettingsPayload): Promise<void> =>
  invokeDesktop<void>('save_app_settings', { settings }, 'saveAppSettings');

export const exportWorkspaceFile = async (
  path: string,
  suggestedName?: string,
  targetDir?: string,
): Promise<string | null> =>
  invokeDesktop<string | null>(
    'export_workspace_file',
    {
      path,
      suggestedName: suggestedName?.trim() || null,
      targetDir: targetDir === undefined ? null : targetDir,
    },
    'exportWorkspaceFile',
  );

export const exportWorkspaceDirectory = async (
  path: string,
  suggestedName?: string,
  targetDir?: string,
): Promise<string | null> =>
  invokeDesktop<string | null>(
    'export_workspace_directory',
    {
      path,
      suggestedName: suggestedName?.trim() || null,
      targetDir: targetDir === undefined ? null : targetDir,
    },
    'exportWorkspaceDirectory',
  );

export const runCommand = async (request: CommandRequest): Promise<CommandOutput> => {
  const resolvedBinaryPath = request.mdshipPath?.trim() || 'mdship';
  const resolvedArgs = Array.isArray(request.args) ? [...request.args] : [];
  const resolvedCwd = request.cwd?.trim() || null;
  const debugLogs = request.debugLogs === true;
  const requestedCommandLine = formatCommandLine(resolvedBinaryPath, resolvedArgs);
  const startedAt = Date.now();

  if (debugLogs) {
    console.log('[mdship] run_mdship_command invoke', {
      commandLine: requestedCommandLine,
      binaryPath: resolvedBinaryPath,
      args: resolvedArgs,
      cwd: resolvedCwd,
    });
  }

  const rawOutput = await invokeDesktop<CommandOutput>(
    'run_mdship_command',
    {
      request: {
        mdshipPath: request.mdshipPath?.trim() || null,
        args: resolvedArgs,
        cwd: resolvedCwd,
        debugLogs,
        managedToolConfig: {
          installLocation: request.toolInstallLocation || null,
          customRoot: request.toolInstallCustomRoot?.trim() || null,
        },
      },
    },
    'runCommand',
  );

  const output: CommandOutput = {
    ...rawOutput,
    stdout: sanitizeTerminalOutput(rawOutput.stdout),
    stderr: sanitizeTerminalOutput(rawOutput.stderr),
    error: rawOutput.error
      ? {
          ...rawOutput.error,
          message: sanitizeTerminalOutput(rawOutput.error.message),
          suggestions: Array.isArray(rawOutput.error.suggestions)
            ? rawOutput.error.suggestions.map((item) => sanitizeTerminalOutput(item))
            : [],
        }
      : null,
  };

  if (debugLogs) {
    const effectiveBinaryPath = output.binaryPath || resolvedBinaryPath;
    const effectiveArgs = output.args?.length ? output.args : resolvedArgs;
    console.log('[mdship] run_mdship_command result', {
      commandLine: formatCommandLine(effectiveBinaryPath, effectiveArgs),
      ok: output.ok,
      exitCode: output.exitCode,
      elapsedMs: Date.now() - startedAt,
      stdout: output.stdout ? truncateForLog(output.stdout) : null,
      stderr: output.stderr ? truncateForLog(output.stderr) : null,
      error: output.error
        ? {
            source: output.error.source,
            code: output.error.code,
            kind: output.error.kind || null,
            message: output.error.message,
          }
        : null,
    });
  }

  return output;
};

export const runJsonCommand = async <T>(
  request: CommandRequest,
): Promise<{ output: CommandOutput; data: T | null }> => {
  const output = await runCommand(request);

  if (!output.stdout.trim()) {
    return { output, data: null };
  }

  try {
    return {
      output,
      data: JSON.parse(output.stdout) as T,
    };
  } catch {
    return { output, data: null };
  }
};
