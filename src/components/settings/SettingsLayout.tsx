import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Input } from '../ui/input';

type SettingsTone = 'default' | 'danger';

interface SettingsSectionClassNames {
  header?: string;
  title?: string;
  description?: string;
  body?: string;
}

interface SettingsFieldClassNames {
  header?: string;
  label?: string;
  description?: string;
  body?: string;
}

interface SettingsToggleRowClassNames {
  content?: string;
  title?: string;
  description?: string;
  control?: string;
}

const titleToneClasses: Record<SettingsTone, string> = {
  default: 'text-zinc-950 dark:text-zinc-50',
  danger: 'text-red-700 dark:text-red-300',
};

const descriptionToneClasses: Record<SettingsTone, string> = {
  default: 'text-zinc-500 dark:text-zinc-400',
  danger: 'text-red-700/75 dark:text-red-300/75',
};

/**
 * Settings pages follow a list grammar:
 * - a page is a vertical list of sections
 * - each section owns one concern
 * - options render as rows or fields inside the section, never nested cards
 */
export const SettingsPage: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => (
  <div
    className={cn(
      'animate-in fade-in slide-in-from-right-4 divide-y divide-zinc-100 duration-300 dark:divide-zinc-800',
      className,
    )}
    {...props}
  />
);

interface SettingsSectionProps extends React.HTMLAttributes<HTMLElement> {
  title?: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  action?: React.ReactNode;
  tone?: SettingsTone;
  contentClassName?: string;
  classNames?: SettingsSectionClassNames;
}

export const SettingsSection: React.FC<SettingsSectionProps> = ({
  title,
  description,
  icon: Icon,
  action,
  tone = 'default',
  className,
  contentClassName,
  classNames,
  children,
  ...props
}) => {
  const hasHeader = Boolean(title || description || action);

  return (
    <section className={cn('py-8 first:pt-0 last:pb-0', className)} {...props}>
      {hasHeader ? (
        <div
          className={cn(
            'mb-5 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between',
            classNames?.header,
          )}
        >
          <div className="min-w-0 space-y-1">
            {title ? (
              <div
                className={cn(
                  'flex items-center gap-2 text-base font-semibold tracking-[0.01em]',
                  titleToneClasses[tone],
                  classNames?.title,
                )}
              >
                {Icon ? <Icon className="h-4 w-4 shrink-0" /> : null}
                <span>{title}</span>
              </div>
            ) : null}
            {description ? (
              <p
                className={cn(
                  'max-w-2xl text-sm leading-6',
                  descriptionToneClasses[tone],
                  classNames?.description,
                )}
              >
                {description}
              </p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}

      <div className={cn('space-y-4', contentClassName, classNames?.body)}>{children}</div>
    </section>
  );
};

interface SettingsFieldProps extends React.HTMLAttributes<HTMLDivElement> {
  label?: React.ReactNode;
  description?: React.ReactNode;
  htmlFor?: string;
  action?: React.ReactNode;
  controlClassName?: string;
  highlighted?: boolean;
  classNames?: SettingsFieldClassNames;
}

export const SettingsField: React.FC<SettingsFieldProps> = ({
  label,
  description,
  htmlFor,
  action,
  className,
  controlClassName,
  highlighted = false,
  classNames,
  children,
  ...props
}) => {
  const hasHeader = Boolean(label || description || action);

  return (
    <div
      className={cn(
        'space-y-2.5 rounded-lg transition-colors',
        highlighted &&
          'bg-amber-50/60 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/5 dark:ring-amber-500/40',
        className,
      )}
      {...props}
    >
      {hasHeader ? (
        <div
          className={cn(
            'flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between',
            classNames?.header,
          )}
        >
          <div className="min-w-0 space-y-1">
            {label ? (
              <label
                htmlFor={htmlFor}
                className={cn(
                  'block text-sm font-medium text-zinc-950 dark:text-zinc-50',
                  classNames?.label,
                )}
              >
                {label}
              </label>
            ) : null}
            {description ? (
              <p
                className={cn(
                  'text-xs leading-5 text-zinc-500 dark:text-zinc-400',
                  classNames?.description,
                )}
              >
                {description}
              </p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}

      <div className={cn('space-y-2', controlClassName, classNames?.body)}>{children}</div>
    </div>
  );
};

interface SettingsToggleRowProps extends React.HTMLAttributes<HTMLDivElement> {
  title: React.ReactNode;
  description?: React.ReactNode;
  control: React.ReactNode;
  highlighted?: boolean;
  classNames?: SettingsToggleRowClassNames;
}

export const SettingsToggleRow: React.FC<SettingsToggleRowProps> = ({
  title,
  description,
  control,
  className,
  highlighted = false,
  classNames,
  ...props
}) => (
  <div
    className={cn(
      'flex items-start justify-between gap-4 rounded-lg border-b border-zinc-100 py-3 transition-colors last:border-b-0 dark:border-zinc-800',
      highlighted &&
        'bg-amber-50/60 ring-1 ring-inset ring-amber-200 dark:bg-amber-500/5 dark:ring-amber-500/40',
      className,
    )}
    {...props}
  >
    <div className={cn('min-w-0 space-y-1', classNames?.content)}>
      <p className={cn('text-sm font-medium text-zinc-950 dark:text-zinc-50', classNames?.title)}>
        {title}
      </p>
      {description ? (
        <p
          className={cn(
            'text-xs leading-5 text-zinc-500 dark:text-zinc-400',
            classNames?.description,
          )}
        >
          {description}
        </p>
      ) : null}
    </div>
    <div className={cn('shrink-0 pt-0.5', classNames?.control)}>{control}</div>
  </div>
);

interface SettingsPathFieldProps extends Omit<
  React.ComponentPropsWithoutRef<typeof Input>,
  'value' | 'onChange'
> {
  label?: React.ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  highlighted?: boolean;
  classNames?: SettingsFieldClassNames;
}

export const SettingsPathField: React.FC<SettingsPathFieldProps> = ({
  label,
  description,
  value,
  onValueChange,
  actions,
  highlighted = false,
  classNames,
  id,
  className,
  type = 'text',
  ...props
}) => {
  const fallbackId = React.useId();
  const inputId = id || fallbackId;

  return (
    <SettingsField
      label={label}
      description={description}
      htmlFor={inputId}
      highlighted={highlighted}
      classNames={classNames}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          id={inputId}
          type={type}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          className={cn(
            'flex-1 bg-zinc-50 font-mono text-zinc-700 dark:bg-zinc-900 dark:text-zinc-200',
            className,
          )}
          {...props}
        />
        {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
      </div>
    </SettingsField>
  );
};

export const SettingsList: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div className={cn('divide-y divide-zinc-100 dark:divide-zinc-800', className)} {...props} />;

export const SettingsActions: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  ...props
}) => <div className={cn('flex flex-wrap gap-3', className)} {...props} />;
