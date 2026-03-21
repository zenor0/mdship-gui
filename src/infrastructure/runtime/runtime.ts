import { DesktopSettings, ManagedToolInstallLocation, ManagedToolName } from '../../shared/types';
import { getManagedToolRuntimeConfig, getRuntimeConfig } from '../../shared/desktop-settings';
import { buildGlobalArgs } from './global-args';
import {
  detectRuntimeBinariesWithConfig,
  installManagedRuntimeTool,
  isDesktopRuntime,
  listManagedRuntimeTools,
  ManagedRuntimeTool,
  CommandOutput,
  RuntimeStructuredError,
  runCommand,
} from './bridge';

export type RuntimeSettings = Pick<
  DesktopSettings,
  | 'mdshipPath'
  | 'cliConfigPath'
  | 'cliDebugMode'
  | 'cliLogLevel'
  | 'enableRuntimeCommandLogs'
  | 'toolInstallLocation'
  | 'toolInstallCustomRoot'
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

export interface RuntimeCommandErrorOptions {
  context: string;
  output: CommandOutput;
  binaryPath: string;
  args: string[];
  cwd?: string;
  fallbackMessage?: string;
}

export class RuntimeCommandError extends Error {
  readonly output: CommandOutput;
  readonly runtimeError: RuntimeStructuredError | null;
  readonly context: string;
  readonly binaryPath: string;
  readonly args: string[];
  readonly cwd: string | null;
  readonly runtimeCode: string | null;
  readonly runtimeKind: string | null;

  constructor({
    context,
    output,
    binaryPath,
    args,
    cwd,
    fallbackMessage,
  }: RuntimeCommandErrorOptions) {
    const preferredMessage =
      output.error?.message?.trim() ||
      output.stderr.trim() ||
      output.stdout.trim() ||
      fallbackMessage ||
      'mdship command failed';
    super(preferredMessage);
    this.name = 'RuntimeCommandError';
    this.output = output;
    this.runtimeError = output.error || null;
    this.context = context;
    this.binaryPath = binaryPath;
    this.args = args;
    this.cwd = cwd || null;
    this.runtimeCode = output.error?.code || null;
    this.runtimeKind = output.error?.kind || null;
  }
}

const BINARY_HINTS = [
  'check external dependencies',
  'mdship check',
  'package and convert markdown deliverables',
];
const MAX_LOG_TEXT_LENGTH = 4000;
const DEFAULT_BINARY_CACHE_KEY = '__default__';

const resolvedBinaryCache = new Map<string, string>();
const resolvedBinaryProbePromises = new Map<string, Promise<string>>();

const normalizeCandidate = (value?: string | null): string | null => {
  const trimmed = (value || '').trim();
  return trimmed ? trimmed : null;
};

const getBinaryCacheKey = (preferredPath?: string): string =>
  normalizeCandidate(preferredPath)?.toLowerCase() || DEFAULT_BINARY_CACHE_KEY;

const rememberResolvedBinary = (cacheKey: string, resolvedBinaryPath: string): string => {
  resolvedBinaryCache.set(cacheKey, resolvedBinaryPath);
  resolvedBinaryCache.set(getBinaryCacheKey(resolvedBinaryPath), resolvedBinaryPath);
  return resolvedBinaryPath;
};

export const clearResolvedBinaryCache = (): void => {
  resolvedBinaryCache.clear();
  resolvedBinaryProbePromises.clear();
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

export interface ManagedToolRuntimeConfig {
  installLocation?: ManagedToolInstallLocation;
  customRoot?: string;
}

const toManagedToolRuntimeConfig = (
  settings: Pick<DesktopSettings, 'toolInstallLocation' | 'toolInstallCustomRoot'>,
): ManagedToolRuntimeConfig => getManagedToolRuntimeConfig(settings);

const collectBinaryCandidates = async (
  preferredPath?: string,
  config?: ManagedToolRuntimeConfig,
): Promise<string[]> => {
  const candidates: string[] = [];
  pushUnique(candidates, preferredPath);

  const detected = await detectRuntimeBinariesWithConfig(config);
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

  return [...args.slice(0, passthroughIndex), ...globalArgs, ...args.slice(passthroughIndex)];
};

const quoteShellArg = (value: string): string => {
  if (!value) return "''";
  if (/^[a-zA-Z0-9_./:@%+=,-]+$/.test(value)) {
    return value;
  }
  return `'${value.replace(/'/g, `'\\''`)}'`;
};

const formatCommandLine = (binaryPath: string, args: string[]): string =>
  [binaryPath, ...args].map((item) => quoteShellArg(item)).join(' ');

const probeBinaryCandidate = async (candidate: string, debugLogs: boolean): Promise<string> => {
  const output = await runCommand({
    mdshipPath: candidate,
    args: ['check', '--help'],
    debugLogs,
  });
  assertRuntimeCommandOk({
    context: 'probeBinary',
    output,
    binaryPath: output.binaryPath || candidate,
    args: output.args,
    fallbackMessage: `failed to run binary candidate: ${candidate}`,
  });

  if (!looksLikeMdshipBinary(output)) {
    throw new Error(`binary candidate is not mdship: ${candidate}`);
  }

  return normalizeCandidate(output.binaryPath) || candidate;
};

export const resolveBinaryPath = async (
  preferredPath?: string,
  debugLogs = false,
  config?: ManagedToolRuntimeConfig,
): Promise<string> => {
  if (!isDesktopRuntime()) {
    throw new Error('resolveBinaryPath is only available in Tauri runtime.');
  }

  const cacheKey = getBinaryCacheKey(preferredPath);
  const cachedBinaryPath = resolvedBinaryCache.get(cacheKey);
  if (cachedBinaryPath) {
    return cachedBinaryPath;
  }

  const inFlightProbe = resolvedBinaryProbePromises.get(cacheKey);
  if (inFlightProbe) {
    return inFlightProbe;
  }

  const probePromise = (async () => {
    const candidates = await collectBinaryCandidates(preferredPath, config);
    let lastError: unknown = null;

    for (const candidate of candidates) {
      try {
        const resolvedBinaryPath = await probeBinaryCandidate(candidate, debugLogs);
        return rememberResolvedBinary(cacheKey, resolvedBinaryPath);
      } catch (error) {
        lastError = error;
      }
    }

    if (lastError) {
      throw lastError;
    }

    throw new Error('No mdship binary candidate found.');
  })();

  resolvedBinaryProbePromises.set(cacheKey, probePromise);

  try {
    return await probePromise;
  } finally {
    resolvedBinaryProbePromises.delete(cacheKey);
  }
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

  const runtimeConfig = getRuntimeConfig(settings);
  const preferredPath =
    normalizeCandidate(mdshipPath) || normalizeCandidate(runtimeConfig.mdshipPath) || undefined;
  const managedToolConfig = runtimeConfig.managedToolConfig;
  const resolvedMdshipPath = autoResolveBinary
    ? await resolveBinaryPath(
        preferredPath,
        runtimeConfig.enableRuntimeCommandLogs,
        managedToolConfig,
      )
    : preferredPath || 'mdship';

  const globalArgs = buildGlobalArgs(settings);
  const finalArgs = includeGlobalArgs ? mergeArgsWithGlobalFlags(args, globalArgs) : [...args];

  const output = await runCommand({
    mdshipPath: resolvedMdshipPath,
    args: finalArgs,
    cwd,
    debugLogs: runtimeConfig.enableRuntimeCommandLogs,
    toolInstallLocation: runtimeConfig.toolInstallLocation,
    toolInstallCustomRoot: runtimeConfig.toolInstallCustomRoot,
  });

  if (!output.ok) {
    console.log('[mdship] command failed', {
      commandLine: formatCommandLine(
        output.binaryPath || resolvedMdshipPath,
        output.args?.length ? output.args : finalArgs,
      ),
      binaryPath: output.binaryPath || resolvedMdshipPath,
      args: output.args,
      cwd: cwd || null,
      exitCode: output.exitCode,
      errorSource: output.error?.source || null,
      errorCode: output.error?.code || null,
      errorKind: output.error?.kind || null,
      errorMessage: output.error?.message || null,
      stdout: output.stdout ? truncateForLog(output.stdout) : null,
      stderr: output.stderr ? truncateForLog(output.stderr) : null,
    });
  }

  return {
    output,
    resolvedMdshipPath: normalizeCandidate(output.binaryPath) || resolvedMdshipPath,
  };
};

export const assertRuntimeCommandOk = ({
  context,
  output,
  binaryPath,
  args,
  cwd,
  fallbackMessage,
}: RuntimeCommandErrorOptions): void => {
  if (output.ok) {
    return;
  }
  throw new RuntimeCommandError({
    context,
    output,
    binaryPath,
    args,
    cwd,
    fallbackMessage,
  });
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

export const getManagedTools = async (
  settings: Pick<DesktopSettings, 'toolInstallLocation' | 'toolInstallCustomRoot'>,
): Promise<ManagedRuntimeTool[]> => listManagedRuntimeTools(toManagedToolRuntimeConfig(settings));

export const installManagedTool = async ({
  settings,
  name,
}: {
  settings: Pick<DesktopSettings, 'toolInstallLocation' | 'toolInstallCustomRoot'>;
  name: ManagedToolName;
}): Promise<ManagedRuntimeTool> =>
  installManagedRuntimeTool({
    name,
    config: toManagedToolRuntimeConfig(settings),
  });
