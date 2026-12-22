import type { ComponentChildren } from 'preact';
import { BrandLogo } from '@/components/BrandLogo';
import Card from '@/components/ui/Card';

interface AuthShellProps {
  title?: string;
  subtitle?: string;
  children: ComponentChildren;
}

export default function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div class="flex min-h-screen flex-col items-center justify-center bg-page px-4 py-10">
      <Card class="w-full max-w-sm p-6 sm:p-8">
        <div class="mb-6 flex justify-center">
          <BrandLogo />
        </div>
        {title && <h1 class="text-center text-xl font-semibold text-ink">{title}</h1>}
        {subtitle && <p class="mb-6 mt-1 text-center text-sm text-ink-muted">{subtitle}</p>}
        {children}
      </Card>
    </div>
  );
}
