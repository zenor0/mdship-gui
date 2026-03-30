import React from 'react';
import appIconUrl from '../../assets/mdship-icon.svg';
import { cn } from '../lib/utils';

interface AppIconProps extends React.HTMLAttributes<HTMLSpanElement> {
  alt?: string;
  imageClassName?: string;
}

export const AppIcon: React.FC<AppIconProps> = ({
  alt = '',
  className,
  imageClassName,
  ...props
}) => (
  <span
    className={cn(
      'inline-flex shrink-0 overflow-hidden rounded-[0.5rem] bg-white shadow-[0_14px_30px_-22px_rgba(15,23,42,0.85)] ring-1 ring-black/10 dark:ring-white/10',
      className,
    )}
    {...props}
  >
    <img
      src={appIconUrl}
      alt={alt}
      aria-hidden={alt ? undefined : true}
      draggable={false}
      className={cn('h-full w-full object-cover', imageClassName)}
    />
  </span>
);
