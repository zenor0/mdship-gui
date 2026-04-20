import { ResourceItem, ResourceItemOccurrence } from '../../shared/types';

export interface MdshipPreflightResource {
  original?: string;
  status?: string;
}

export interface MdshipPreflightReport {
  success?: boolean;
  document?: string;
  resources?: MdshipPreflightResource[];
  pack?: {
    document?: string;
    resources?: MdshipPreflightResource[];
  };
  missingResources?: MdshipPreflightResource[];
}

type MarkdownHintSource =
  | 'markdown'
  | 'reference-usage'
  | 'reference-definition'
  | 'html'
  | 'obsidian';

export interface MarkdownResourceHint {
  path: string;
  requestedPath: string;
  comparablePath: string;
  requestedComparablePath: string;
  segments: string[];
  lineIndex: number;
  matchText: string;
  source: MarkdownHintSource;
}

export interface EncodedMarkdownResourceCandidate {
  requestedPath: string;
  decodedPath: string;
}

interface MarkdownReferenceDefinition {
  label: string;
  path: string;
  requestedPath: string;
  lineIndex: number;
  matchText: string;
}

interface MarkdownResourceHints {
  all: MarkdownResourceHint[];
  byComparable: Map<string, MarkdownResourceHint>;
  byComparableGroup: Map<string, MarkdownResourceHint[]>;
  byBaseName: Map<string, MarkdownResourceHint[]>;
}

export type PreflightResourceDiagnosticReason =
  | 'preflight_path_not_normalizable'
  | 'no_markdown_resource_references'
  | 'no_markdown_match_for_path'
  | 'ambiguous_markdown_match';

export interface PreflightResourceDiagnostic {
  type: 'unmatched' | 'multiple-occurrences';
  originalPath?: string;
  normalizedPath: string;
  comparablePath: string;
  resolvedPath?: string;
  reason?: PreflightResourceDiagnosticReason;
  candidatePaths?: string[];
  occurrenceCount?: number;
  lineIndexes?: number[];
}

interface MarkdownResourceMatchResult {
  hint?: MarkdownResourceHint;
  occurrences: ResourceItemOccurrence[];
  normalizedPath: string;
  comparablePath: string;
  reason?: PreflightResourceDiagnosticReason;
  candidatePaths?: string[];
}

const MARKDOWN_LINK_OPENER_REGEX = /!?\[[^\]]*]\(/g;
const MARKDOWN_REFERENCE_USAGE_REGEX = /!?\[([^\]]*)]\[([^\]]*)]/g;
const MARKDOWN_SHORTCUT_REFERENCE_USAGE_REGEX = /!?\[([^\]]+)](?![[(:])/g;
const OBSIDIAN_LINK_REGEX = /!?\[\[([^\]]+)]]/g;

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

interface NormalizeResourceReferenceOptions {
  decodeEncoded?: boolean;
}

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

export const normalizeResourceReference = (
  value: string,
  options: NormalizeResourceReferenceOptions = {},
): string => {
  const { decodeEncoded = true } = options;
  const trimmed = extractMarkdownDestination(value).trim();
  if (!trimmed) return '';

  const unquoted = trimmed.replace(/^['"]|['"]$/g, '');
  const decoded = decodeEncoded ? decodePathIfEncoded(unquoted) : unquoted;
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

const normalizeReferenceLabel = (value: string): string =>
  value.trim().replace(/\s+/g, ' ').toLowerCase();

const getHintPriority = (source: MarkdownHintSource): number => {
  if (source === 'reference-usage') return 4;
  if (source === 'markdown') return 4;
  if (source === 'obsidian') return 4;
  if (source === 'html') return 3;
  return 1;
};

const isPreferredHint = (
  candidate: MarkdownResourceHint,
  current?: MarkdownResourceHint,
): boolean => {
  if (!current) return true;

  const priorityDifference = getHintPriority(candidate.source) - getHintPriority(current.source);
  if (priorityDifference !== 0) {
    return priorityDifference > 0;
  }

  if (candidate.lineIndex !== current.lineIndex) {
    return candidate.lineIndex < current.lineIndex;
  }

  return candidate.matchText.length > current.matchText.length;
};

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

const collectMarkdownReferenceUsages = (
  line: string,
): Array<{ label: string; matchText: string }> => {
  const matches: Array<{ label: string; matchText: string }> = [];
  let match: RegExpExecArray | null = null;

  MARKDOWN_REFERENCE_USAGE_REGEX.lastIndex = 0;
  while ((match = MARKDOWN_REFERENCE_USAGE_REGEX.exec(line)) !== null) {
    const label = normalizeReferenceLabel(match[2] || match[1] || '');
    if (!label) continue;
    matches.push({
      label,
      matchText: match[0],
    });
  }

  MARKDOWN_SHORTCUT_REFERENCE_USAGE_REGEX.lastIndex = 0;
  while ((match = MARKDOWN_SHORTCUT_REFERENCE_USAGE_REGEX.exec(line)) !== null) {
    if (match.index > 0 && line[match.index - 1] === ']') {
      continue;
    }
    if ((match[1] || '').startsWith('[')) {
      continue;
    }

    const label = normalizeReferenceLabel(match[1] || '');
    if (!label) continue;
    matches.push({
      label,
      matchText: match[0],
    });
  }

  return matches;
};

const extractObsidianDestination = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return '';

  const [pathWithOptionalAnchor] = trimmed.split('|', 1);
  return (pathWithOptionalAnchor || '').trim();
};

const collectObsidianLinkTargets = (
  line: string,
): Array<{ rawPath: string; matchText: string }> => {
  const matches: Array<{ rawPath: string; matchText: string }> = [];
  let match: RegExpExecArray | null = null;

  OBSIDIAN_LINK_REGEX.lastIndex = 0;
  while ((match = OBSIDIAN_LINK_REGEX.exec(line)) !== null) {
    const rawPath = extractObsidianDestination(match[1] || '');
    if (!rawPath) {
      continue;
    }
    matches.push({
      rawPath,
      matchText: match[0],
    });
  }

  return matches;
};

const collectHtmlAttributeResources = (rawValue: string, attributeName: string): string[] => {
  if (attributeName !== 'srcset') {
    return [rawValue];
  }

  return rawValue
    .split(',')
    .map((candidate) => candidate.trim())
    .filter(Boolean)
    .map((candidate) => {
      const [path] = candidate.split(/\s+/, 1);
      return path || '';
    })
    .filter(Boolean);
};

export const buildMarkdownResourceHints = (content: string): MarkdownResourceHints => {
  const markdownRefDefinitionRegex = /^\s*\[([^\]]+)]\s*:\s*(.+?)\s*$/g;
  const htmlResourceRegex =
    /<(?:img|source|video|audio|a|link|object|embed)[^>]*?(srcset|src|href|data|poster)=["'](.*?)["']/gi;
  const all: MarkdownResourceHint[] = [];
  const byComparable = new Map<string, MarkdownResourceHint>();
  const byComparableGroup = new Map<string, MarkdownResourceHint[]>();
  const byBaseName = new Map<string, MarkdownResourceHint[]>();
  const referenceDefinitions = new Map<string, MarkdownReferenceDefinition>();
  const referenceUsages: Array<{ label: string; lineIndex: number; matchText: string }> = [];

  const registerHint = (
    rawPath: string,
    lineIndex: number,
    matchText: string,
    source: MarkdownHintSource,
  ) => {
    const path = normalizeResourceReference(rawPath);
    const requestedPath = normalizeResourceReference(rawPath, { decodeEncoded: false });
    if (!path || !requestedPath) return;

    const comparablePath = toComparablePath(path);
    const requestedComparablePath = toComparablePath(requestedPath);
    const comparableKey = comparablePath.toLowerCase();
    const hint: MarkdownResourceHint = {
      path,
      requestedPath,
      comparablePath,
      requestedComparablePath,
      segments: toPathSegments(comparablePath),
      lineIndex,
      matchText,
      source,
    };

    all.push(hint);

    const comparableGroup = byComparableGroup.get(comparableKey) || [];
    comparableGroup.push(hint);
    byComparableGroup.set(comparableKey, comparableGroup);

    const existingComparable = byComparable.get(comparableKey);
    if (comparableKey && isPreferredHint(hint, existingComparable)) {
      byComparable.set(comparableKey, hint);
    }

    const fileName = baseName(path).toLowerCase();
    if (!fileName) {
      return;
    }

    const hintsForName = byBaseName.get(fileName) || [];
    hintsForName.push(hint);
    byBaseName.set(fileName, hintsForName);
  };

  content.split('\n').forEach((line, index) => {
    for (const match of collectMarkdownLinkTargets(line)) {
      registerHint(match.rawPath, index, match.matchText, 'markdown');
    }

    for (const match of collectObsidianLinkTargets(line)) {
      registerHint(match.rawPath, index, match.matchText, 'obsidian');
    }

    for (const usage of collectMarkdownReferenceUsages(line)) {
      referenceUsages.push({
        label: usage.label,
        lineIndex: index,
        matchText: usage.matchText,
      });
    }

    let match: RegExpExecArray | null = null;

    markdownRefDefinitionRegex.lastIndex = 0;
    while ((match = markdownRefDefinitionRegex.exec(line)) !== null) {
      const label = normalizeReferenceLabel(match[1] || '');
      const path = normalizeResourceReference(match[2] || '');
      const requestedPath = normalizeResourceReference(match[2] || '', { decodeEncoded: false });
      if (!label || !path || !requestedPath || referenceDefinitions.has(label)) {
        continue;
      }
      referenceDefinitions.set(label, {
        label,
        path,
        requestedPath,
        lineIndex: index,
        matchText: match[0],
      });
    }

    htmlResourceRegex.lastIndex = 0;
    while ((match = htmlResourceRegex.exec(line)) !== null) {
      const attributeName = (match[1] || '').toLowerCase();
      const rawValue = match[2] || '';
      for (const path of collectHtmlAttributeResources(rawValue, attributeName)) {
        registerHint(path, index, match[0], 'html');
      }
    }
  });

  for (const usage of referenceUsages) {
    const definition = referenceDefinitions.get(usage.label);
    if (!definition) continue;
    registerHint(definition.requestedPath, usage.lineIndex, usage.matchText, 'reference-usage');
  }

  for (const definition of referenceDefinitions.values()) {
    registerHint(
      definition.requestedPath,
      definition.lineIndex,
      definition.matchText,
      'reference-definition',
    );
  }

  return { all, byComparable, byComparableGroup, byBaseName };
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

const toResourceOccurrences = (hints: MarkdownResourceHint[]): ResourceItemOccurrence[] => {
  const preferredHints = hints.some((hint) => hint.source !== 'reference-definition')
    ? hints.filter((hint) => hint.source !== 'reference-definition')
    : hints;

  const uniqueOccurrences = new Map<string, ResourceItemOccurrence>();
  for (const hint of preferredHints.sort((left, right) => left.lineIndex - right.lineIndex)) {
    const key = `${hint.lineIndex}:${hint.matchText}`;
    if (uniqueOccurrences.has(key)) {
      continue;
    }
    uniqueOccurrences.set(key, {
      lineIndex: hint.lineIndex,
      matchText: hint.matchText,
    });
  }

  return Array.from(uniqueOccurrences.values());
};

const getOccurrencesForComparablePath = (
  comparableKey: string,
  hints: MarkdownResourceHints,
): ResourceItemOccurrence[] =>
  toResourceOccurrences(hints.byComparableGroup.get(comparableKey) || []);

const listCandidatePaths = (candidates: MarkdownResourceHint[]): string[] =>
  Array.from(new Set(candidates.map((candidate) => candidate.comparablePath).filter(Boolean))).sort(
    (left, right) => left.localeCompare(right),
  );

export const matchMarkdownResource = (
  resourcePath: string,
  hints: MarkdownResourceHints,
): MarkdownResourceMatchResult => {
  const normalizedPath = normalizeResourceReference(resourcePath);
  if (!normalizedPath) {
    return {
      normalizedPath: '',
      comparablePath: '',
      occurrences: [],
      reason: 'preflight_path_not_normalizable',
    };
  }

  const comparablePath = toComparablePath(normalizedPath);
  if (hints.all.length === 0) {
    return {
      normalizedPath,
      comparablePath,
      occurrences: [],
      reason: 'no_markdown_resource_references',
    };
  }

  const comparableKey = comparablePath.toLowerCase();
  const exact = hints.byComparable.get(comparableKey);
  if (exact) {
    return {
      hint: exact,
      normalizedPath,
      comparablePath,
      occurrences: getOccurrencesForComparablePath(comparableKey, hints),
    };
  }

  const fileName = baseName(normalizedPath).toLowerCase();
  if (!fileName) {
    return {
      normalizedPath,
      comparablePath,
      occurrences: [],
      reason: 'no_markdown_match_for_path',
    };
  }

  const candidatesByComparable = new Map<string, MarkdownResourceHint>();
  for (const candidate of hints.byBaseName.get(fileName) || []) {
    const key = candidate.comparablePath.toLowerCase();
    const existing = candidatesByComparable.get(key);
    if (!existing || isPreferredHint(candidate, existing)) {
      candidatesByComparable.set(key, candidate);
    }
  }

  const candidates = Array.from(candidatesByComparable.values());
  if (candidates.length === 0) {
    return {
      normalizedPath,
      comparablePath,
      occurrences: [],
      reason: 'no_markdown_match_for_path',
    };
  }

  const resourceSegments = toPathSegments(comparablePath);
  const scoredCandidates = candidates.map((candidate) => {
    const score = countCommonTrailingSegments(resourceSegments, candidate.segments);
    return {
      candidate,
      score,
      unmatchedSegments: candidate.segments.length - score,
    };
  });

  const bestScore = Math.max(...scoredCandidates.map((entry) => entry.score));
  if (bestScore <= 0) {
    return {
      normalizedPath,
      comparablePath,
      occurrences: [],
      reason: 'no_markdown_match_for_path',
      candidatePaths: listCandidatePaths(candidates),
    };
  }

  const bestScoreMatches = scoredCandidates.filter((entry) => entry.score === bestScore);
  const bestUnmatchedSegments = Math.min(
    ...bestScoreMatches.map((entry) => entry.unmatchedSegments),
  );
  const bestMatches = bestScoreMatches.filter(
    (entry) => entry.unmatchedSegments === bestUnmatchedSegments,
  );

  if (bestMatches.length !== 1) {
    return {
      normalizedPath,
      comparablePath,
      occurrences: [],
      reason: 'ambiguous_markdown_match',
      candidatePaths: listCandidatePaths(bestMatches.map((entry) => entry.candidate)),
    };
  }

  const hint = bestMatches[0].candidate;
  return {
    hint,
    normalizedPath,
    comparablePath,
    occurrences: getOccurrencesForComparablePath(hint.comparablePath.toLowerCase(), hints),
  };
};

export const findBestMarkdownResourceHint = (
  resourcePath: string,
  hints: MarkdownResourceHints,
): MarkdownResourceHint | undefined => {
  const match = matchMarkdownResource(resourcePath, hints);
  return match.hint;
};

export const collectEncodedMarkdownResourceCandidates = (
  markdownContent: string,
): EncodedMarkdownResourceCandidate[] => {
  const hints = buildMarkdownResourceHints(markdownContent);
  const candidates = new Map<string, EncodedMarkdownResourceCandidate>();

  for (const hint of hints.all) {
    const requestedPath = encodeURI(hint.path);
    if (requestedPath === hint.path) {
      continue;
    }
    const key = requestedPath.toLowerCase();
    if (!key || candidates.has(key)) {
      continue;
    }

    candidates.set(key, {
      requestedPath,
      decodedPath: hint.path,
    });
  }

  return Array.from(candidates.values()).sort((left, right) =>
    left.requestedPath.localeCompare(right.requestedPath),
  );
};

export const getPreflightResources = (
  report: MdshipPreflightReport | null | undefined,
): MdshipPreflightResource[] => {
  const nested = Array.isArray(report?.pack?.resources) ? report?.pack?.resources : [];
  if (nested.length > 0) return nested;
  return Array.isArray(report?.resources) ? report?.resources : [];
};

const buildPreviousResourceIndex = (
  previousResources: ResourceItem[],
  hints: MarkdownResourceHints,
): Map<string, ResourceItem> => {
  const previousByKey = new Map<string, ResourceItem>();

  for (const resource of previousResources) {
    const aliases = new Set<string>();
    const directKey = toComparablePath(resource.path).toLowerCase();
    if (directKey) {
      aliases.add(directKey);
    }

    const hint = matchMarkdownResource(resource.path, hints).hint;
    const hintKey = hint?.comparablePath.toLowerCase();
    if (hintKey) {
      aliases.add(hintKey);
    }

    for (const key of aliases) {
      if (!previousByKey.has(key)) {
        previousByKey.set(key, resource);
      }
    }
  }

  return previousByKey;
};

export const mergeResourcesFromPreflight = ({
  markdownContent,
  report,
  previousResources = [],
  onDiagnostic,
}: {
  markdownContent: string;
  report: MdshipPreflightReport | null | undefined;
  previousResources?: ResourceItem[];
  onDiagnostic?: (diagnostic: PreflightResourceDiagnostic) => void;
}): ResourceItem[] => {
  if (!report) {
    return previousResources;
  }

  const hints = buildMarkdownResourceHints(markdownContent);
  const preflightResources = new Map<
    string,
    {
      path: string;
      isMissing: boolean;
      match: MarkdownResourceMatchResult;
      originalPath?: string;
    }
  >();

  const registerPreflightResource = (value?: string, isMissing = false) => {
    const originalPath = value || '';
    const match = matchMarkdownResource(originalPath, hints);
    const resolvedPath = match.hint?.path || match.normalizedPath;
    const key = (match.hint?.comparablePath || match.comparablePath).toLowerCase();
    if (!key) {
      onDiagnostic?.({
        type: 'unmatched',
        originalPath,
        normalizedPath: match.normalizedPath,
        comparablePath: match.comparablePath,
        resolvedPath,
        reason: match.reason,
        candidatePaths: match.candidatePaths,
      });
      return;
    }

    const existing = preflightResources.get(key);
    if (!existing) {
      preflightResources.set(key, {
        path: resolvedPath || originalPath,
        isMissing,
        match,
        originalPath,
      });
      return;
    }

    if (isMissing) {
      existing.isMissing = true;
    }

    const existingHint = existing.match.hint;
    const nextHint = match.hint;
    if (nextHint && isPreferredHint(nextHint, existingHint)) {
      existing.match = match;
      existing.path = nextHint.path;
      existing.originalPath = originalPath;
    }
  };

  for (const resource of getPreflightResources(report)) {
    registerPreflightResource(
      resource.original,
      (resource.status || '').trim().toLowerCase() === 'missing',
    );
  }

  for (const resource of report.missingResources || []) {
    registerPreflightResource(resource.original, true);
  }

  const previousByKey = buildPreviousResourceIndex(previousResources, hints);
  const nextResources: ResourceItem[] = [];

  for (const [key, entry] of preflightResources.entries()) {
    const hint = entry.match.hint;
    const existing =
      previousByKey.get(key) ||
      (hint ? previousByKey.get(hint.comparablePath.toLowerCase()) : undefined);
    const occurrences = entry.match.occurrences;
    const primaryOccurrence = occurrences[0];
    const ignored = existing?.ignored ?? false;
    const replacementAssetId = existing?.replacementAssetId;
    const resolvedPath = hint?.path || existing?.path || entry.path;

    nextResources.push({
      path: resolvedPath,
      isMissing: ignored || Boolean(replacementAssetId) ? false : entry.isMissing,
      ignored,
      lineIndex: primaryOccurrence?.lineIndex ?? -1,
      matchText: primaryOccurrence?.matchText ?? entry.path,
      occurrences: occurrences.length > 0 ? occurrences : undefined,
      replacementAssetId,
    });

    if (!primaryOccurrence) {
      onDiagnostic?.({
        type: 'unmatched',
        originalPath: entry.originalPath,
        normalizedPath: entry.match.normalizedPath,
        comparablePath: entry.match.comparablePath,
        resolvedPath,
        reason: entry.match.reason || 'no_markdown_match_for_path',
        candidatePaths: entry.match.candidatePaths,
      });
      continue;
    }

    if (occurrences.length > 1) {
      onDiagnostic?.({
        type: 'multiple-occurrences',
        originalPath: entry.originalPath,
        normalizedPath: entry.match.normalizedPath,
        comparablePath: entry.match.comparablePath,
        resolvedPath,
        occurrenceCount: occurrences.length,
        lineIndexes: occurrences.map((occurrence) => occurrence.lineIndex),
      });
    }
  }

  return nextResources.sort(
    (left, right) =>
      Number(right.isMissing) - Number(left.isMissing) || left.path.localeCompare(right.path),
  );
};
