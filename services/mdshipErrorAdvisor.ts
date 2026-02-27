import { TFunction } from 'i18next';
import { MdshipCommandOutput } from './mdshipTauri';

export type MdshipErrorContext = 'scan' | 'runtime' | 'profiles' | 'pack' | 'convert';

type MdshipErrorKind =
  | 'binaryMissing'
  | 'dependencyMissing'
  | 'permissionDenied'
  | 'configInvalid'
  | 'profileInvalid'
  | 'fileMissing'
  | 'flagInvalid'
  | 'resourceMissing'
  | 'unknown';

interface BuildMdshipErrorAdviceInput {
  t: TFunction;
  context: MdshipErrorContext;
  error?: unknown;
  output?: MdshipCommandOutput;
  mdshipPath?: string;
}

interface ErrorClassification {
  kind: MdshipErrorKind;
  dependencyName?: 'pandoc' | 'typst' | 'mmdc' | 'mermaid' | 'latex';
}

export interface MdshipErrorAdvice {
  title: string;
  message: string;
  kind: MdshipErrorKind;
}

const firstNonEmpty = (...values: string[]): string => values.find((value) => value.trim()) || '';

const normalizeDependencyName = (raw: string): ErrorClassification['dependencyName'] => {
  const lowered = raw.toLowerCase();
  if (lowered.includes('pandoc')) return 'pandoc';
  if (lowered.includes('typst')) return 'typst';
  if (lowered.includes('mmdc')) return 'mmdc';
  if (lowered.includes('mermaid')) return 'mermaid';
  if (lowered.includes('latex') || lowered.includes('pdflatex')) return 'latex';
  return undefined;
};

const classify = (raw: string): ErrorClassification => {
  const lowered = raw.toLowerCase();
  const dependencyName = normalizeDependencyName(lowered);

  if (
    dependencyName
    && /(not found|no such file|cannot find|failed to run|executable file not found|missing)/i.test(lowered)
  ) {
    return { kind: 'dependencyMissing', dependencyName };
  }

  if (
    /failed to run/i.test(lowered)
    && /(mdship|no such file|not found|cannot find|executable file not found)/i.test(lowered)
  ) {
    return { kind: 'binaryMissing' };
  }

  if (/permission denied|operation not permitted|access is denied/i.test(lowered)) {
    return { kind: 'permissionDenied' };
  }

  if (
    /config/i.test(lowered)
    && /(invalid|parse|yaml|json|unmarshal|decode|not found|no such file|cannot read)/i.test(lowered)
  ) {
    return { kind: 'configInvalid' };
  }

  if (/profile/i.test(lowered) && /(not found|unknown|invalid|no such)/i.test(lowered)) {
    return { kind: 'profileInvalid' };
  }

  if (
    /(input|document|file|path|workspace)/i.test(lowered)
    && /(not found|no such file|cannot read|does not exist)/i.test(lowered)
  ) {
    return { kind: 'fileMissing' };
  }

  if (/unknown flag|invalid argument|flag needs an argument|invalid value|unsupported/i.test(lowered)) {
    return { kind: 'flagInvalid' };
  }

  if (/resource/i.test(lowered) && /(missing|not found|unresolved|failed)/i.test(lowered)) {
    return { kind: 'resourceMissing' };
  }

  return { kind: 'unknown' };
};

const buildFixList = (t: TFunction, kind: MdshipErrorKind, dependencyName?: string): string[] => {
  const key = `errors.kinds.${kind}.fixes`;
  const values = [
    t(`${key}.first`, { dependency: dependencyName }),
    t(`${key}.second`, { dependency: dependencyName }),
    t(`${key}.third`, { dependency: dependencyName }),
  ];
  return values.filter((value) => !value.startsWith(`${key}.`));
};

export const buildMdshipErrorAdvice = ({
  t,
  context,
  error,
  output,
  mdshipPath,
}: BuildMdshipErrorAdviceInput): MdshipErrorAdvice => {
  const rawError = error instanceof Error ? error.message : (typeof error === 'string' ? error : '');
  const rawOutput = firstNonEmpty(output?.stderr || '', output?.stdout || '');
  const raw = firstNonEmpty(rawError, rawOutput);
  const { kind, dependencyName } = classify(raw);

  const contextTitleKey = `errors.context.${context}.title`;
  const contextTitle = t(contextTitleKey);
  const title = contextTitle === contextTitleKey ? t('errors.context.generic.title') : contextTitle;

  const descriptionKey = `errors.kinds.${kind}.description`;
  const description = t(descriptionKey, { dependency: dependencyName, path: mdshipPath || 'mdship' });
  const fallbackDescription =
    description === descriptionKey
      ? t('errors.kinds.unknown.description')
      : description;

  const fixes = buildFixList(t, kind, dependencyName).map((item, index) => `${index + 1}. ${item}`);
  const rawSnippet = raw.trim().slice(0, 320);

  const messageParts = [fallbackDescription];
  if (fixes.length > 0) {
    messageParts.push(`${t('errors.recommendationTitle')}\n${fixes.join('\n')}`);
  }
  if (rawSnippet) {
    messageParts.push(`${t('errors.rawOutputTitle')}\n${rawSnippet}`);
  }

  return {
    title,
    message: messageParts.join('\n\n'),
    kind,
  };
};

