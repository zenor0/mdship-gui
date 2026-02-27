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
