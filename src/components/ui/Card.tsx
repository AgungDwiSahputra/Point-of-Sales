import type { ComponentChildren } from 'preact';

export const cardClass = 'rounded-2xl border border-line bg-surface shadow-card';

export default function Card({ class: className = '', children }: { class?: string; children: ComponentChildren }) {
  return <div class={`${cardClass} ${className}`}>{children}</div>;
}
