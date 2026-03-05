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

export const runCommand = async (request: CommandRequest): Promise<CommandOutput> => {
  const output = await invokeDesktop<CommandOutput>(
    'run_mdship_command',
    {
      request: {
        mdshipPath: request.mdshipPath?.trim() || null,
        args: request.args,
        cwd: request.cwd?.trim() || null,
      },
    },
    'runCommand',
  );

  return {
    ...output,
    stdout: sanitizeTerminalOutput(output.stdout),
    stderr: sanitizeTerminalOutput(output.stderr),
    error: output.error
      ? {
          ...output.error,
          message: sanitizeTerminalOutput(output.error.message),
          suggestions: Array.isArray(output.error.suggestions)
            ? output.error.suggestions.map((item) => sanitizeTerminalOutput(item))
            : [],
        }
      : null,
  };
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
