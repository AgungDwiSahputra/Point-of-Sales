import type { ComponentType } from 'preact';

interface EmptyStateProps {
  icon: ComponentType<{ class?: string }>;
  title: string;
  description?: string;
}

export default function EmptyState({ icon: Icon, title, description }: EmptyStateProps) {
  return (
    <div class="flex flex-col items-center gap-1 px-4 py-8 text-center">
      <Icon class="mb-1 size-8 text-ink-subtle" />
      <p class="text-sm font-medium text-ink">{title}</p>
      {description && <p class="text-sm text-ink-muted">{description}</p>}
    </div>
  );
}
