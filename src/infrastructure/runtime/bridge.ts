import { invoke } from '@tauri-apps/api/core';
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

export interface PickedTextFile {
  path: string;
  fileName: string;
  content: string;
}

export interface PickedAssetFolder {
  path: string;
  folderName: string;
}

const DESKTOP_ONLY_ERROR = 'is only available in Tauri runtime.';
const MAX_RUNTIME_LOG_PREVIEW = 4000;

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
  if (!isDesktopRuntimeInternal()) {
    return [];
  }
  return invoke<string[]>('detect_mdship_binaries');
};

export const createWorkspace = async (
  request: CreateWorkspaceRequest,
): Promise<CreateWorkspaceOutput> =>
  invokeDesktop<CreateWorkspaceOutput>('create_mdship_workspace', { request }, 'createWorkspace');

export const listWorkspaceFiles = async (rootDir: string): Promise<WorkspaceFileEntry[]> =>
  invokeDesktop<WorkspaceFileEntry[]>('list_workspace_files', { rootDir }, 'listWorkspaceFiles');

export const readWorkspaceTextFile = async (path: string): Promise<string> =>
  invokeDesktop<string>('read_workspace_text_file', { path }, 'readWorkspaceTextFile');

export const readWorkspaceFileBase64 = async (path: string): Promise<string> =>
  invokeDesktop<string>('read_workspace_file_base64', { path }, 'readWorkspaceFileBase64');

export const pickMarkdownFile = async (): Promise<PickedTextFile | null> =>
  invokeDesktop<PickedTextFile | null>('pick_markdown_file', undefined, 'pickMarkdownFile');

export const pickAssetFolder = async (): Promise<PickedAssetFolder | null> =>
  invokeDesktop<PickedAssetFolder | null>('pick_asset_folder', undefined, 'pickAssetFolder');

export const openMainDevtools = async (): Promise<void> =>
  invokeDesktop<void>('open_main_devtools', undefined, 'openMainDevtools');

export const getAppLogDir = async (): Promise<string> =>
  invokeDesktop<string>('get_app_log_dir', undefined, 'getAppLogDir');

export const revealAppLogDir = async (): Promise<string> =>
  invokeDesktop<string>('reveal_app_log_dir', undefined, 'revealAppLogDir');

export const exportWorkspaceFile = async (
  path: string,
  suggestedName?: string,
): Promise<string | null> =>
  invokeDesktop<string | null>(
    'export_workspace_file',
    { path, suggestedName: suggestedName?.trim() || null },
    'exportWorkspaceFile',
  );

export const exportWorkspaceDirectory = async (
  path: string,
  suggestedName?: string,
): Promise<string | null> =>
  invokeDesktop<string | null>(
    'export_workspace_directory',
    { path, suggestedName: suggestedName?.trim() || null },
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
