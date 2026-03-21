import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from './ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from './ui/collapsible';
import { ScrollArea } from './ui/scroll-area';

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
  const [isOpen, setIsOpen] = useState(false);
  const { preview, isTruncated } = buildPreviewText(text, collapsedMaxChars, collapsedMaxLines);
  const baseTextClass = joinClassNames('whitespace-pre-wrap break-words', textClassName);
  const detailsTextClass = joinClassNames(
    'whitespace-pre-wrap break-words',
    textClassName,
    detailsContentClassName,
  );

  if (!isTruncated) {
    return <div className={joinClassNames(className, baseTextClass)}>{text}</div>;
  }

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen} className={className}>
      <div className={baseTextClass}>{preview}</div>
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mt-1 h-auto px-0 text-[11px] font-medium text-zinc-600 hover:bg-transparent hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
        >
          {isOpen ? (
            <ChevronUp className="mr-1 h-3 w-3" />
          ) : (
            <ChevronDown className="mr-1 h-3 w-3" />
          )}
          {t('common.showFullDetails')}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 overflow-hidden">
        <ScrollArea className="max-h-72">
          <div className={joinClassNames('pr-3', detailsTextClass)}>{text}</div>
        </ScrollArea>
      </CollapsibleContent>
    </Collapsible>
  );
};
