import { invoke } from '@tauri-apps/api/core';

export interface MdshipCommandRequest {
  mdshipPath?: string;
  args: string[];
  cwd?: string;
}

export interface MdshipCommandOutput {
  ok: boolean;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  binaryPath: string;
  args: string[];
}

export interface WorkspaceAssetInput {
  id: string;
  fileName: string;
  base64: string;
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

const isTauriRuntime = (): boolean => {
  if (typeof window === 'undefined') {
    return false;
  }
  return Boolean((window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__);
};

export const isTauri = isTauriRuntime;

export const detectMdshipBinaries = async (): Promise<string[]> => {
  if (!isTauriRuntime()) {
    return [];
  }
  return invoke<string[]>('detect_mdship_binaries');
};

export const createMdshipWorkspace = async (
  request: CreateWorkspaceRequest,
): Promise<CreateWorkspaceOutput> => {
  if (!isTauriRuntime()) {
    throw new Error('createMdshipWorkspace is only available in Tauri runtime.');
  }
  return invoke<CreateWorkspaceOutput>('create_mdship_workspace', { request });
};

export const listWorkspaceFiles = async (rootDir: string): Promise<WorkspaceFileEntry[]> => {
  if (!isTauriRuntime()) {
    throw new Error('listWorkspaceFiles is only available in Tauri runtime.');
  }
  return invoke<WorkspaceFileEntry[]>('list_workspace_files', { rootDir });
};

export const readWorkspaceTextFile = async (path: string): Promise<string> => {
  if (!isTauriRuntime()) {
    throw new Error('readWorkspaceTextFile is only available in Tauri runtime.');
  }
  return invoke<string>('read_workspace_text_file', { path });
};

export const runMdshipCommand = async (
  request: MdshipCommandRequest,
): Promise<MdshipCommandOutput> => {
  if (!isTauriRuntime()) {
    throw new Error('runMdshipCommand is only available in Tauri runtime.');
  }

  return invoke<MdshipCommandOutput>('run_mdship_command', {
    request: {
      mdshipPath: request.mdshipPath?.trim() || null,
      args: request.args,
      cwd: request.cwd?.trim() || null,
    },
  });
};

export const runMdshipJsonCommand = async <T>(
  request: MdshipCommandRequest,
): Promise<{ output: MdshipCommandOutput; data: T | null }> => {
  const output = await runMdshipCommand(request);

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
