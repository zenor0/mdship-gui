import { ResourceItem } from '../../shared/types';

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

type MarkdownHintSource = 'markdown' | 'reference-usage' | 'reference-definition' | 'html';

export interface MarkdownResourceHint {
  path: string;
  comparablePath: string;
  segments: string[];
  lineIndex: number;
  matchText: string;
  source: MarkdownHintSource;
}

interface MarkdownReferenceDefinition {
  label: string;
  path: string;
  lineIndex: number;
  matchText: string;
}

interface MarkdownResourceHints {
  all: MarkdownResourceHint[];
  byComparable: Map<string, MarkdownResourceHint>;
  byBaseName: Map<string, MarkdownResourceHint[]>;
}

const MARKDOWN_LINK_OPENER_REGEX = /!?\[[^\]]*]\(/g;
const MARKDOWN_REFERENCE_USAGE_REGEX = /!?\[([^\]]*)]\[([^\]]*)]/g;
const MARKDOWN_SHORTCUT_REFERENCE_USAGE_REGEX = /!?\[([^\]]+)](?![[(:])/g;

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

export const normalizeResourceReference = (value: string): string => {
  const trimmed = extractMarkdownDestination(value).trim();
  if (!trimmed) return '';

  const decoded = decodePathIfEncoded(trimmed.replace(/^['"]|['"]$/g, ''));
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

    const label = normalizeReferenceLabel(match[1] || '');
    if (!label) continue;
    matches.push({
      label,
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
    if (!path) return;

    const comparablePath = toComparablePath(path);
    const comparableKey = comparablePath.toLowerCase();
    const hint: MarkdownResourceHint = {
      path,
      comparablePath,
      segments: toPathSegments(comparablePath),
      lineIndex,
      matchText,
      source,
    };

    all.push(hint);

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
      if (!label || !path || referenceDefinitions.has(label)) {
        continue;
      }
      referenceDefinitions.set(label, {
        label,
        path,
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
    registerHint(definition.path, usage.lineIndex, usage.matchText, 'reference-usage');
  }

  for (const definition of referenceDefinitions.values()) {
    registerHint(
      definition.path,
      definition.lineIndex,
      definition.matchText,
      'reference-definition',
    );
  }

  return { all, byComparable, byBaseName };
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

const compareHintCandidates = (
  candidate: MarkdownResourceHint,
  candidateScore: number,
  current: MarkdownResourceHint,
  currentScore: number,
): number => {
  if (candidateScore !== currentScore) {
    return candidateScore - currentScore;
  }

  const candidateUnmatchedSegments = candidate.segments.length - candidateScore;
  const currentUnmatchedSegments = current.segments.length - currentScore;
  if (candidateUnmatchedSegments !== currentUnmatchedSegments) {
    return currentUnmatchedSegments - candidateUnmatchedSegments;
  }

  const priorityDifference = getHintPriority(candidate.source) - getHintPriority(current.source);
  if (priorityDifference !== 0) {
    return priorityDifference;
  }

  if (candidate.comparablePath.toLowerCase() !== current.comparablePath.toLowerCase()) {
    return 0;
  }

  if (candidate.lineIndex !== current.lineIndex) {
    return current.lineIndex - candidate.lineIndex;
  }

  return 0;
};

export const findBestMarkdownResourceHint = (
  resourcePath: string,
  hints: MarkdownResourceHints,
): MarkdownResourceHint | undefined => {
  const normalizedPath = normalizeResourceReference(resourcePath);
  if (!normalizedPath) return undefined;

  const comparablePath = toComparablePath(normalizedPath);
  const comparableKey = comparablePath.toLowerCase();
  const exact = hints.byComparable.get(comparableKey);
  if (exact) {
    return exact;
  }

  const fileName = baseName(normalizedPath).toLowerCase();
  if (!fileName) {
    return undefined;
  }

  const candidates = hints.byBaseName.get(fileName) || [];
  if (candidates.length === 0) {
    return undefined;
  }

  const resourceSegments = toPathSegments(comparablePath);
  let bestCandidate: MarkdownResourceHint | undefined;
  let bestScore = -1;
  let isAmbiguous = false;

  for (const candidate of candidates) {
    const score = countCommonTrailingSegments(resourceSegments, candidate.segments);
    if (!bestCandidate) {
      bestCandidate = candidate;
      bestScore = score;
      isAmbiguous = false;
      continue;
    }

    const comparison = compareHintCandidates(candidate, score, bestCandidate, bestScore);
    if (comparison > 0) {
      bestCandidate = candidate;
      bestScore = score;
      isAmbiguous = false;
      continue;
    }

    if (comparison === 0) {
      isAmbiguous = true;
    }
  }

  if (!bestCandidate || bestScore <= 0 || isAmbiguous) {
    return undefined;
  }

  return bestCandidate;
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

    const hint = findBestMarkdownResourceHint(resource.path, hints);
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
}: {
  markdownContent: string;
  report: MdshipPreflightReport | null | undefined;
  previousResources?: ResourceItem[];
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
      hint?: MarkdownResourceHint;
    }
  >();

  const registerPreflightResource = (value?: string, isMissing = false) => {
    const path = normalizeResourceReference(value || '');
    if (!path) return;

    const hint = findBestMarkdownResourceHint(path, hints);
    const key = (hint?.comparablePath || toComparablePath(path)).toLowerCase();
    if (!key) return;

    const existing = preflightResources.get(key);
    if (!existing) {
      preflightResources.set(key, {
        path: hint?.path || path,
        isMissing,
        hint,
      });
      return;
    }

    if (isMissing) {
      existing.isMissing = true;
    }

    if (hint && isPreferredHint(hint, existing.hint)) {
      existing.hint = hint;
      existing.path = hint.path;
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
    const hint = entry.hint || findBestMarkdownResourceHint(entry.path, hints);
    const existing =
      previousByKey.get(key) ||
      (hint ? previousByKey.get(hint.comparablePath.toLowerCase()) : undefined);
    const ignored = existing?.ignored ?? false;
    const replacementAssetId = existing?.replacementAssetId;

    nextResources.push({
      path: hint?.path || existing?.path || entry.path,
      isMissing: ignored || Boolean(replacementAssetId) ? false : entry.isMissing,
      ignored,
      lineIndex: hint?.lineIndex ?? existing?.lineIndex ?? -1,
      matchText: hint?.matchText ?? existing?.matchText ?? entry.path,
      replacementAssetId,
    });
  }

  return nextResources.sort(
    (left, right) =>
      Number(right.isMissing) - Number(left.isMissing) || left.path.localeCompare(right.path),
  );
};
