import type { ButtonHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

type ButtonVariant = 'default' | 'outline' | 'ghost';

type ButtonSize = 'md' | 'sm';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

const variantClass: Record<ButtonVariant, string> = {
  default: 'ui-button ui-button--default',
  outline: 'ui-button ui-button--outline',
  ghost: 'ui-button ui-button--ghost'
};

const sizeClass: Record<ButtonSize, string> = {
  md: 'ui-button--md',
  sm: 'ui-button--sm'
};

export function Button({ className, variant = 'default', size = 'md', ...props }: ButtonProps) {
  return <button className={cn(variantClass[variant], sizeClass[size], className)} {...props} />;
}
