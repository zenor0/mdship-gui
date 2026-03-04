import { DesktopSettings } from '../../shared/types';
import { buildGlobalArgs } from './global-args';
import { detectRuntimeBinaries, isDesktopRuntime, CommandOutput, runCommand } from './bridge';

export type RuntimeSettings = Pick<
  DesktopSettings,
  'mdshipPath' | 'cliConfigPath' | 'cliDebugMode' | 'cliLogLevel'
>;

export interface RuntimeCheckDependency {
  name: string;
  configuredPath?: string;
  foundPath?: string;
  status: string;
  reasons?: string[];
}

export interface RuntimeCheckReport {
  version?: string;
  success?: boolean;
  missingCount?: number;
  dependencies?: RuntimeCheckDependency[];
}

export interface RuntimeProfilesReport {
  profiles?: Array<{
    selector?: string;
    format?: string;
  }>;
}

export interface RuntimeCommandResult {
  output: CommandOutput;
  resolvedMdshipPath: string;
}

export interface RuntimeJsonResult<T> extends RuntimeCommandResult {
  data: T | null;
}

interface RunRuntimeCommandOptions {
  settings: RuntimeSettings;
  args: string[];
  cwd?: string;
  mdshipPath?: string;
  autoResolveBinary?: boolean;
  includeGlobalArgs?: boolean;
}

const BINARY_HINTS = [
  'check external dependencies',
  'mdship check',
  'package and convert markdown deliverables',
];
const MAX_LOG_TEXT_LENGTH = 4000;

const normalizeCandidate = (value?: string | null): string | null => {
  const trimmed = (value || '').trim();
  return trimmed ? trimmed : null;
};

const pushUnique = (collection: string[], value?: string | null) => {
  const normalized = normalizeCandidate(value);
  if (!normalized) return;
  if (!collection.includes(normalized)) {
    collection.push(normalized);
  }
};

const parseJsonPayload = <T>(raw: string): T | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    const objectStart = trimmed.indexOf('{');
    const objectEnd = trimmed.lastIndexOf('}');
    if (objectStart >= 0 && objectEnd > objectStart) {
      try {
        return JSON.parse(trimmed.slice(objectStart, objectEnd + 1)) as T;
      } catch {
        // fallback below
      }
    }

    const arrayStart = trimmed.indexOf('[');
    const arrayEnd = trimmed.lastIndexOf(']');
    if (arrayStart >= 0 && arrayEnd > arrayStart) {
      try {
        return JSON.parse(trimmed.slice(arrayStart, arrayEnd + 1)) as T;
      } catch {
        return null;
      }
    }

    return null;
  }
};

const truncateForLog = (value: string): string =>
  value.length > MAX_LOG_TEXT_LENGTH
    ? `${value.slice(0, MAX_LOG_TEXT_LENGTH)}...(truncated)`
    : value;

const collectBinaryCandidates = async (preferredPath?: string): Promise<string[]> => {
  const candidates: string[] = [];
  pushUnique(candidates, preferredPath);

  const detected = await detectRuntimeBinaries();
  for (const candidate of detected) {
    pushUnique(candidates, candidate);
  }

  // Keep PATH fallback as the last resort.
  pushUnique(candidates, 'mdship');

  return candidates;
};

const looksLikeMdshipBinary = (output: CommandOutput): boolean => {
  const combined = `${output.stdout}\n${output.stderr}`.toLowerCase();
  return BINARY_HINTS.some((hint) => combined.includes(hint));
};

const mergeArgsWithGlobalFlags = (args: string[], globalArgs: string[]): string[] => {
  if (globalArgs.length === 0) {
    return [...args];
  }

  const passthroughIndex = args.indexOf('--');
  if (passthroughIndex < 0) {
    return [...args, ...globalArgs];
  }

  return [
    ...args.slice(0, passthroughIndex),
    ...globalArgs,
    ...args.slice(passthroughIndex),
  ];
};

const probeBinaryCandidate = async (candidate: string): Promise<string> => {
  const output = await runCommand({
    mdshipPath: candidate,
    args: ['check', '--help'],
  });

  if (!looksLikeMdshipBinary(output)) {
    throw new Error(`binary candidate is not mdship: ${candidate}`);
  }

  return normalizeCandidate(output.binaryPath) || candidate;
};

export const resolveBinaryPath = async (preferredPath?: string): Promise<string> => {
  if (!isDesktopRuntime()) {
    throw new Error('resolveBinaryPath is only available in Tauri runtime.');
  }

  const candidates = await collectBinaryCandidates(preferredPath);
  let lastError: unknown = null;

  for (const candidate of candidates) {
    try {
      return await probeBinaryCandidate(candidate);
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) {
    throw lastError;
  }

  throw new Error('No mdship binary candidate found.');
};

export const runRuntimeCommand = async ({
  settings,
  args,
  cwd,
  mdshipPath,
  autoResolveBinary = true,
  includeGlobalArgs = true,
}: RunRuntimeCommandOptions): Promise<RuntimeCommandResult> => {
  if (!isDesktopRuntime()) {
    throw new Error('runRuntimeCommand is only available in Tauri runtime.');
  }

  const preferredPath = normalizeCandidate(mdshipPath) || normalizeCandidate(settings.mdshipPath) || undefined;
  const resolvedMdshipPath = autoResolveBinary
    ? await resolveBinaryPath(preferredPath)
    : (preferredPath || 'mdship');

  const globalArgs = buildGlobalArgs(settings);
  const finalArgs = includeGlobalArgs
    ? mergeArgsWithGlobalFlags(args, globalArgs)
    : [...args];

  const output = await runCommand({
    mdshipPath: resolvedMdshipPath,
    args: finalArgs,
    cwd,
  });

  if (!output.ok) {
    console.log('[mdship] command failed', {
      binaryPath: output.binaryPath || resolvedMdshipPath,
      args: output.args,
      cwd: cwd || null,
      exitCode: output.exitCode,
      stdout: output.stdout ? truncateForLog(output.stdout) : null,
      stderr: output.stderr ? truncateForLog(output.stderr) : null,
    });
  }

  return {
    output,
    resolvedMdshipPath: normalizeCandidate(output.binaryPath) || resolvedMdshipPath,
  };
};

export const runRuntimeJsonCommand = async <T>(
  options: RunRuntimeCommandOptions,
): Promise<RuntimeJsonResult<T>> => {
  const { output, resolvedMdshipPath } = await runRuntimeCommand(options);
  return {
    output,
    resolvedMdshipPath,
    data: parseJsonPayload<T>(output.stdout),
  };
};

interface RunCheckOptions {
  settings: RuntimeSettings;
  mdshipPath?: string;
  autoResolveBinary?: boolean;
  includeGlobalArgs?: boolean;
}

export const runCheck = async ({
  settings,
  mdshipPath,
  autoResolveBinary = true,
  includeGlobalArgs = true,
}: RunCheckOptions): Promise<RuntimeJsonResult<RuntimeCheckReport>> =>
  runRuntimeJsonCommand<RuntimeCheckReport>({
    settings,
    mdshipPath,
    args: ['check', '--format', 'json'],
    autoResolveBinary,
    includeGlobalArgs,
  });

interface RunProfilesOptions {
  settings: RuntimeSettings;
  mdshipPath?: string;
  autoResolveBinary?: boolean;
}

export const runProfiles = async ({
  settings,
  mdshipPath,
  autoResolveBinary = true,
}: RunProfilesOptions): Promise<RuntimeJsonResult<RuntimeProfilesReport>> =>
  runRuntimeJsonCommand<RuntimeProfilesReport>({
    settings,
    mdshipPath,
    args: ['profiles', '--format', 'json'],
    autoResolveBinary,
    includeGlobalArgs: true,
  });
