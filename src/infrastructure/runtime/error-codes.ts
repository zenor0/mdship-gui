import { RuntimeStructuredError } from './bridge';

export type RuntimeErrorKind =
  | 'binaryMissing'
  | 'dependencyMissing'
  | 'permissionDenied'
  | 'configInvalid'
  | 'profileInvalid'
  | 'fileMissing'
  | 'flagInvalid'
  | 'resourceMissing'
  | 'unknown';

export type RuntimeDependencyName = 'pandoc' | 'typst' | 'mmdc' | 'mermaid' | 'latex';

export interface RuntimeErrorClassification {
  kind: RuntimeErrorKind;
  dependencyName?: RuntimeDependencyName;
}

const KNOWN_ERROR_KINDS: RuntimeErrorKind[] = [
  'binaryMissing',
  'dependencyMissing',
  'permissionDenied',
  'configInvalid',
  'profileInvalid',
  'fileMissing',
  'flagInvalid',
  'resourceMissing',
  'unknown',
];

const STRUCTURED_KIND_BY_CODE: Readonly<Record<string, RuntimeErrorKind>> = {
  BRIDGE_BINARY_NOT_FOUND: 'binaryMissing',
  BRIDGE_PERMISSION_DENIED: 'permissionDenied',
  BRIDGE_EMPTY_ARGS: 'flagInvalid',
  BRIDGE_UNSUPPORTED_SUBCOMMAND: 'flagInvalid',
  CLI_DEPENDENCY_MISSING: 'dependencyMissing',
  CLI_CONFIG_INVALID: 'configInvalid',
  CLI_CONFIG_PARSE_FAILED: 'configInvalid',
  CLI_PROFILE_INVALID: 'profileInvalid',
  CLI_PROFILE_NOT_FOUND: 'profileInvalid',
  CLI_FILE_MISSING: 'fileMissing',
  CLI_RESOURCE_MISSING: 'resourceMissing',
  CLI_UNRESOLVED_RESOURCE: 'resourceMissing',
  CLI_FLAG_INVALID: 'flagInvalid',
  CLI_PERMISSION_DENIED: 'permissionDenied',
  CLI_PACK_FAILED: 'unknown',
  CLI_CONVERT_FAILED: 'unknown',
  CLI_SHIP_FAILED: 'unknown',
  CLI_CHECK_FAILED: 'unknown',
  CLI_PROFILES_FAILED: 'unknown',
  CLI_UNKNOWN_ERROR: 'unknown',
};

const isKnownErrorKind = (value?: string | null): value is RuntimeErrorKind =>
  Boolean(value && KNOWN_ERROR_KINDS.includes(value as RuntimeErrorKind));

const extractDependencyNameFromDetails = (
  details: unknown,
): RuntimeDependencyName | undefined => {
  if (!details || typeof details !== 'object') {
    return undefined;
  }

  const candidate = details as {
    dependency?: unknown;
    dependencyName?: unknown;
    name?: unknown;
    dependencies?: unknown;
  };
  if (typeof candidate.dependency === 'string') {
    return normalizeDependencyName(candidate.dependency);
  }
  if (typeof candidate.dependencyName === 'string') {
    return normalizeDependencyName(candidate.dependencyName);
  }
  if (typeof candidate.name === 'string') {
    return normalizeDependencyName(candidate.name);
  }
  if (Array.isArray(candidate.dependencies)) {
    for (const item of candidate.dependencies) {
      if (!item || typeof item !== 'object') continue;
      const dependency = item as { dependency?: unknown; dependencyName?: unknown; name?: unknown };
      if (typeof dependency.dependency === 'string') {
        return normalizeDependencyName(dependency.dependency);
      }
      if (typeof dependency.dependencyName === 'string') {
        return normalizeDependencyName(dependency.dependencyName);
      }
      if (typeof dependency.name === 'string') {
        return normalizeDependencyName(dependency.name);
      }
    }
  }
  return undefined;
};

export const normalizeDependencyName = (raw: string): RuntimeDependencyName | undefined => {
  const lowered = raw.toLowerCase();
  if (lowered.includes('pandoc')) return 'pandoc';
  if (lowered.includes('typst')) return 'typst';
  if (lowered.includes('mmdc')) return 'mmdc';
  if (lowered.includes('mermaid')) return 'mermaid';
  if (lowered.includes('latex') || lowered.includes('pdflatex')) return 'latex';
  return undefined;
};

export const classifyStructuredRuntimeError = (
  structuredError: RuntimeStructuredError,
): RuntimeErrorClassification | undefined => {
  const dependencyName = extractDependencyNameFromDetails(structuredError.details);
  const structuredKind = structuredError.kind;

  if (isKnownErrorKind(structuredKind)) {
    return {
      kind: structuredKind,
      dependencyName:
        structuredKind === 'dependencyMissing'
          ? (dependencyName || normalizeDependencyName(structuredError.message))
          : undefined,
    };
  }

  const kindByCode = STRUCTURED_KIND_BY_CODE[structuredError.code];
  if (!kindByCode) {
    return undefined;
  }

  if (kindByCode === 'dependencyMissing') {
    return {
      kind: kindByCode,
      dependencyName: dependencyName || normalizeDependencyName(structuredError.message),
    };
  }

  return { kind: kindByCode };
};
