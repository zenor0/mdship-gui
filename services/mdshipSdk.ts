import { DesktopSettings } from '../types';
import { buildMdshipGlobalArgs } from './mdshipCliArgs';
import { detectMdshipBinaries, isTauri, MdshipCommandOutput, runMdshipCommand } from './mdshipTauri';

export type MdshipRuntimeSettings = Pick<
  DesktopSettings,
  'mdshipPath' | 'cliConfigPath' | 'cliDebugMode' | 'cliLogLevel'
>;

export interface MdshipCheckDependency {
  name: string;
  configuredPath?: string;
  foundPath?: string;
  status: string;
  reasons?: string[];
}

export interface MdshipCheckReport {
  version?: string;
  success?: boolean;
  missingCount?: number;
  dependencies?: MdshipCheckDependency[];
}

export interface MdshipProfilesReport {
  profiles?: Array<{
    selector?: string;
    format?: string;
  }>;
}

export interface MdshipRuntimeCommandResult {
  output: MdshipCommandOutput;
  resolvedMdshipPath: string;
}

export interface MdshipRuntimeJsonResult<T> extends MdshipRuntimeCommandResult {
  data: T | null;
}

interface RunMdshipRuntimeCommandOptions {
  settings: MdshipRuntimeSettings;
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

const collectBinaryCandidates = async (preferredPath?: string): Promise<string[]> => {
  const candidates: string[] = [];
  pushUnique(candidates, preferredPath);

  const detected = await detectMdshipBinaries();
  for (const candidate of detected) {
    pushUnique(candidates, candidate);
  }

  // Keep PATH fallback as the last resort.
  pushUnique(candidates, 'mdship');

  return candidates;
};

const looksLikeMdshipBinary = (output: MdshipCommandOutput): boolean => {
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
  const output = await runMdshipCommand({
    mdshipPath: candidate,
    args: ['check', '--help'],
  });

  if (!looksLikeMdshipBinary(output)) {
    throw new Error(`binary candidate is not mdship: ${candidate}`);
  }

  return normalizeCandidate(output.binaryPath) || candidate;
};

export const resolveMdshipBinaryPath = async (preferredPath?: string): Promise<string> => {
  if (!isTauri()) {
    throw new Error('resolveMdshipBinaryPath is only available in Tauri runtime.');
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

export const runMdshipRuntimeCommand = async ({
  settings,
  args,
  cwd,
  mdshipPath,
  autoResolveBinary = true,
  includeGlobalArgs = true,
}: RunMdshipRuntimeCommandOptions): Promise<MdshipRuntimeCommandResult> => {
  if (!isTauri()) {
    throw new Error('runMdshipRuntimeCommand is only available in Tauri runtime.');
  }

  const preferredPath = normalizeCandidate(mdshipPath) || normalizeCandidate(settings.mdshipPath) || undefined;
  const resolvedMdshipPath = autoResolveBinary
    ? await resolveMdshipBinaryPath(preferredPath)
    : (preferredPath || 'mdship');

  const globalArgs = buildMdshipGlobalArgs(settings);
  const finalArgs = includeGlobalArgs
    ? mergeArgsWithGlobalFlags(args, globalArgs)
    : [...args];

  const output = await runMdshipCommand({
    mdshipPath: resolvedMdshipPath,
    args: finalArgs,
    cwd,
  });

  return {
    output,
    resolvedMdshipPath: normalizeCandidate(output.binaryPath) || resolvedMdshipPath,
  };
};

export const runMdshipRuntimeJsonCommand = async <T>(
  options: RunMdshipRuntimeCommandOptions,
): Promise<MdshipRuntimeJsonResult<T>> => {
  const { output, resolvedMdshipPath } = await runMdshipRuntimeCommand(options);
  return {
    output,
    resolvedMdshipPath,
    data: parseJsonPayload<T>(output.stdout),
  };
};

interface RunMdshipCheckOptions {
  settings: MdshipRuntimeSettings;
  mdshipPath?: string;
  autoResolveBinary?: boolean;
  includeGlobalArgs?: boolean;
}

export const runMdshipCheck = async ({
  settings,
  mdshipPath,
  autoResolveBinary = true,
  includeGlobalArgs = true,
}: RunMdshipCheckOptions): Promise<MdshipRuntimeJsonResult<MdshipCheckReport>> =>
  runMdshipRuntimeJsonCommand<MdshipCheckReport>({
    settings,
    mdshipPath,
    args: ['check', '--format', 'json'],
    autoResolveBinary,
    includeGlobalArgs,
  });

interface RunMdshipProfilesOptions {
  settings: MdshipRuntimeSettings;
  mdshipPath?: string;
  autoResolveBinary?: boolean;
}

export const runMdshipProfiles = async ({
  settings,
  mdshipPath,
  autoResolveBinary = true,
}: RunMdshipProfilesOptions): Promise<MdshipRuntimeJsonResult<MdshipProfilesReport>> =>
  runMdshipRuntimeJsonCommand<MdshipProfilesReport>({
    settings,
    mdshipPath,
    args: ['profiles', '--format', 'json'],
    autoResolveBinary,
    includeGlobalArgs: true,
  });
