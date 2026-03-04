import React from 'react';
import { useTranslation } from 'react-i18next';

interface CollapsibleTextProps {
  text: string;
  className?: string;
  textClassName?: string;
  detailsContentClassName?: string;
  collapsedMaxChars?: number;
  collapsedMaxLines?: number;
}

const joinClassNames = (...classes: Array<string | undefined>): string =>
  classes.filter(Boolean).join(' ');

const buildPreviewText = (
  value: string,
  maxChars: number,
  maxLines: number,
): { preview: string; isTruncated: boolean } => {
  const lines = value.split('\n');
  const lineLimited = lines.slice(0, maxLines).join('\n');
  const isLineTruncated = lines.length > maxLines;
  const isCharTruncated = lineLimited.length > maxChars;
  const base = isCharTruncated ? lineLimited.slice(0, maxChars) : lineLimited;
  const trimmed = base.trimEnd();
  const isTruncated = isLineTruncated || isCharTruncated || trimmed.length < value.trimEnd().length;

  if (!isTruncated) {
    return { preview: value, isTruncated: false };
  }

  return { preview: `${trimmed}\n...`, isTruncated: true };
};

export const CollapsibleText: React.FC<CollapsibleTextProps> = ({
  text,
  className,
  textClassName,
  detailsContentClassName,
  collapsedMaxChars = 1200,
  collapsedMaxLines = 14,
}) => {
  const { t } = useTranslation();
  const { preview, isTruncated } = buildPreviewText(text, collapsedMaxChars, collapsedMaxLines);
  const baseTextClass = joinClassNames('whitespace-pre-wrap break-words', textClassName);
  const detailsTextClass = joinClassNames(
    'mt-2 max-h-72 overflow-y-auto pr-1 whitespace-pre-wrap break-words',
    textClassName,
    detailsContentClassName,
  );

  if (!isTruncated) {
    return <div className={joinClassNames(className, baseTextClass)}>{text}</div>;
  }

  return (
    <div className={className}>
      <div className={baseTextClass}>{preview}</div>
      <details className="mt-1">
        <summary className="cursor-pointer select-none text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
          {t('common.showFullDetails')}
        </summary>
        <div className={detailsTextClass}>{text}</div>
      </details>
    </div>
  );
};

