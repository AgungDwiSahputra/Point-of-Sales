import type { ComponentChildren } from 'preact';

type AlertTone = 'success' | 'warning' | 'error';

const TONES: Record<AlertTone, string> = {
  success: 'border-accent/20 bg-accent-tint text-brand',
  warning: 'border-warning-line bg-warning-bg text-warning',
  error: 'border-danger-line bg-danger-bg text-danger',
};

interface AlertProps {
  tone: AlertTone;
  class?: string;
  children: ComponentChildren;
}

export default function Alert({ tone, class: className = '', children }: AlertProps) {
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} class={`rounded-xl border px-3 py-2 text-sm ${TONES[tone]} ${className}`}>
      {children}
    </p>
  );
}
