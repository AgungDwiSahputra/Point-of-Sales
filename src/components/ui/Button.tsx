import type { ButtonHTMLAttributes, ComponentChildren } from 'preact';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'link' | 'danger' | 'dangerOutline';
type ButtonSize = 'sm' | 'md' | 'lg';

// Tinggi minimum 44px di semua ukuran - batas target sentuh yang nyaman di HP.
const SIZES: Record<ButtonSize, string> = {
  sm: 'min-h-11 px-3 text-sm',
  md: 'min-h-11 px-4 text-sm',
  lg: 'min-h-12 px-5 text-base',
};

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand text-white shadow-cta hover:bg-brand-strong focus-visible:ring-accent/25',
  secondary: 'bg-accent-tint text-brand hover:bg-accent/20 focus-visible:ring-accent/25',
  outline: 'border border-line bg-surface text-tag-gray-fg hover:bg-surface-alt focus-visible:ring-accent/25',
  ghost: 'text-tag-gray-fg hover:bg-tag-gray-bg focus-visible:ring-accent/25',
  link: 'text-brand hover:bg-accent-tint focus-visible:ring-accent/25',
  danger: 'bg-danger text-white hover:bg-danger/90 focus-visible:ring-danger/25',
  dangerOutline: 'border border-danger-line bg-surface text-danger hover:bg-danger-bg focus-visible:ring-danger/25',
};

interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'size' | 'class' | 'icon'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  class?: string;
  children: ComponentChildren;
}

export default function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  class: className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      class={`inline-flex items-center justify-center gap-1.5 rounded-xl font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${SIZES[size]} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
