import React from 'react';
import { Loader2 } from 'lucide-react';
import { Button as ShadcnButton } from './ui/button';
import { cn } from '../lib/utils';

interface ButtonProps extends React.ComponentPropsWithoutRef<typeof ShadcnButton> {
  isLoading?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = 'primary',
  size = 'md',
  isLoading,
  className = '',
  disabled,
  ...props
}) => {
  return (
    <ShadcnButton
      variant={variant}
      size={size}
      className={cn(className)}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      {...props}
    >
      {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
      {children}
    </ShadcnButton>
  );
};
