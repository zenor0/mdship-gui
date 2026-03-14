import { TFunction } from 'i18next';
import { CommandOutput, RuntimeStructuredError } from './bridge';
import {
  classifyStructuredRuntimeError,
  normalizeDependencyName,
  RuntimeErrorClassification,
  RuntimeErrorKind,
} from './error-codes';
import { sanitizeTerminalOutput } from './sanitize';

export type ErrorContext = 'scan' | 'runtime' | 'profiles' | 'pack' | 'convert';
type ErrorKind = RuntimeErrorKind;

interface BuildErrorAdviceInput {
  t: TFunction;
  context: ErrorContext;
  error?: unknown;
  output?: CommandOutput;
  mdshipPath?: string;
}

type ErrorClassification = RuntimeErrorClassification;

export interface ErrorAdvice {
  title: string;
  message: string;
  kind: ErrorKind;
}

const firstNonEmpty = (...values: string[]): string => values.find((value) => value.trim()) || '';
const MAX_DEBUG_TEXT_LENGTH = 4000;

const truncate = (value: string): string =>
  value.length > MAX_DEBUG_TEXT_LENGTH
    ? `${value.slice(0, MAX_DEBUG_TEXT_LENGTH)}...(truncated)`
    : value;

const extractErrorMessage = (error: unknown): string => {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message;
    return typeof message === 'string' ? message : '';
  }
  return '';
};

const isCommandOutput = (value: unknown): value is CommandOutput => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<CommandOutput>;
  return (
    typeof candidate.ok === 'boolean' &&
    (typeof candidate.exitCode === 'number' || candidate.exitCode === null) &&
    typeof candidate.stdout === 'string' &&
    typeof candidate.stderr === 'string' &&
    typeof candidate.binaryPath === 'string' &&
    Array.isArray(candidate.args)
  );
};

const isRuntimeStructuredError = (value: unknown): value is RuntimeStructuredError => {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<RuntimeStructuredError>;
  return (
    typeof candidate.source === 'string' &&
    typeof candidate.code === 'string' &&
    typeof candidate.message === 'string'
  );
};

const extractEmbeddedOutput = (error: unknown): CommandOutput | undefined => {
  if (!error || typeof error !== 'object' || !('output' in error)) {
    return undefined;
  }
  const output = (error as { output?: unknown }).output;
  return isCommandOutput(output) ? output : undefined;
};

const extractStructuredErrorFromUnknown = (value: unknown): RuntimeStructuredError | undefined => {
  if (!value || typeof value !== 'object') return undefined;

  if ('runtimeError' in value) {
    const runtimeError = (value as { runtimeError?: unknown }).runtimeError;
    if (isRuntimeStructuredError(runtimeError)) {
      return runtimeError;
    }
  }

  if ('error' in value) {
    const embedded = (value as { error?: unknown }).error;
    if (isRuntimeStructuredError(embedded)) {
      return embedded;
    }
  }

  if ('output' in value) {
    const embeddedOutput = (value as { output?: unknown }).output;
    if (isCommandOutput(embeddedOutput) && isRuntimeStructuredError(embeddedOutput.error)) {
      return embeddedOutput.error;
    }
  }

  return undefined;
};

const extractEmbeddedStructuredError = (
  error: unknown,
  output?: CommandOutput,
): RuntimeStructuredError | undefined => {
  if (output && isRuntimeStructuredError(output.error)) {
    return output.error;
  }

  const embeddedOutput = extractEmbeddedOutput(error);
  if (embeddedOutput && isRuntimeStructuredError(embeddedOutput.error)) {
    return embeddedOutput.error;
  }

  return extractStructuredErrorFromUnknown(error);
};

const classify = (raw: string): ErrorClassification => {
  const lowered = raw.toLowerCase();
  const dependencyName = normalizeDependencyName(lowered);

  if (
    dependencyName &&
    /(not found|no such file|cannot find|failed to run|executable file not found|missing)/i.test(
      lowered,
    )
  ) {
    return { kind: 'dependencyMissing', dependencyName };
  }

  if (
    /failed to run/i.test(lowered) &&
    /(mdship|no such file|not found|cannot find|executable file not found)/i.test(lowered)
  ) {
    return { kind: 'binaryMissing' };
  }

  if (/permission denied|operation not permitted|access is denied/i.test(lowered)) {
    return { kind: 'permissionDenied' };
  }

  if (
    /config/i.test(lowered) &&
    /(invalid|parse|yaml|json|unmarshal|decode|not found|no such file|cannot read)/i.test(lowered)
  ) {
    return { kind: 'configInvalid' };
  }

  if (/profile/i.test(lowered) && /(not found|unknown|invalid|no such)/i.test(lowered)) {
    return { kind: 'profileInvalid' };
  }

  if (
    /(input|document|file|path|workspace)/i.test(lowered) &&
    /(not found|no such file|cannot read|does not exist)/i.test(lowered)
  ) {
    return { kind: 'fileMissing' };
  }

  if (
    /unknown flag|invalid argument|flag needs an argument|invalid value|unsupported/i.test(lowered)
  ) {
    return { kind: 'flagInvalid' };
  }

  if (/resource/i.test(lowered) && /(missing|not found|unresolved|failed)/i.test(lowered)) {
    return { kind: 'resourceMissing' };
  }

  return { kind: 'unknown' };
};

const buildFixList = (t: TFunction, kind: ErrorKind, dependencyName?: string): string[] => {
  const key = `errors.kinds.${kind}.fixes`;
  const values = [
    t(`${key}.first`, { dependency: dependencyName }),
    t(`${key}.second`, { dependency: dependencyName }),
    t(`${key}.third`, { dependency: dependencyName }),
  ];
  return values.filter((value) => !value.startsWith(`${key}.`));
};

export const buildErrorAdvice = ({
  t,
  context,
  error,
  output,
  mdshipPath,
}: BuildErrorAdviceInput): ErrorAdvice => {
  const effectiveOutput = output || extractEmbeddedOutput(error);
  const structuredError = extractEmbeddedStructuredError(error, effectiveOutput);
  const rawError = sanitizeTerminalOutput(extractErrorMessage(error));
  const rawOutput = sanitizeTerminalOutput(
    firstNonEmpty(effectiveOutput?.stderr || '', effectiveOutput?.stdout || ''),
  );
  const classifySource = firstNonEmpty(`${rawOutput}\n${rawError}`.trim(), rawOutput, rawError);
  const displayRaw = firstNonEmpty(rawOutput, rawError);
  const structuredClassification = structuredError
    ? classifyStructuredRuntimeError(structuredError)
    : undefined;
  const { kind, dependencyName } = structuredError
    ? structuredClassification || { kind: 'unknown' }
    : classify(classifySource);

  const contextTitleKey = `errors.context.${context}.title`;
  const contextTitle = t(contextTitleKey);
  const title = contextTitle === contextTitleKey ? t('errors.context.generic.title') : contextTitle;

  const descriptionKey = `errors.kinds.${kind}.description`;
  const description = t(descriptionKey, {
    dependency: dependencyName,
    path: mdshipPath || 'mdship',
  });
  const fallbackDescription =
    description === descriptionKey ? t('errors.kinds.unknown.description') : description;

  const structuredFixes = (structuredError?.suggestions || [])
    .map((item) => sanitizeTerminalOutput(item))
    .filter((item) => item.trim().length > 0);
  const localizedFixes = buildFixList(t, kind, dependencyName);
  const fixes = (structuredFixes.length > 0 ? structuredFixes : localizedFixes).map(
    (item, index) => `${index + 1}. ${item}`,
  );
  const rawSnippet = displayRaw.trim();

  const messageParts = [fallbackDescription];
  if (fixes.length > 0) {
    messageParts.push(`${t('errors.recommendationTitle')}\n${fixes.join('\n')}`);
  }
  if (rawSnippet) {
    messageParts.push(`${t('errors.rawOutputTitle')}\n${rawSnippet}`);
  }

  console.log('[mdship] runtime error', {
    context,
    kind,
    dependencyName: dependencyName || null,
    mdshipPath: mdshipPath || null,
    binaryPath: effectiveOutput?.binaryPath || null,
    args: effectiveOutput?.args || null,
    exitCode: effectiveOutput?.exitCode ?? null,
    errorSource: structuredError?.source || null,
    errorCode: structuredError?.code || null,
    errorKind: structuredError?.kind || null,
    error: rawError ? truncate(rawError) : null,
    output: rawOutput ? truncate(rawOutput) : null,
  });

  return {
    title,
    message: messageParts.join('\n\n'),
    kind,
  };
};
