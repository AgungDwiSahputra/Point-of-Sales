import type { ComponentChildren } from 'preact';

export type BadgeTone = 'brand' | 'neutral' | 'info' | 'warning' | 'danger';

const TONES: Record<BadgeTone, string> = {
  brand: 'bg-accent-tint text-brand',
  neutral: 'bg-tag-gray-bg text-tag-gray-fg',
  info: 'bg-tag-blue-bg text-tag-blue-fg font-semibold',
  warning: 'bg-warning-bg text-warning',
  danger: 'bg-danger-bg text-danger',
};

export default function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ComponentChildren }) {
  return (
    <span class={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TONES[tone]}`}>
      {children}
    </span>
  );
}
