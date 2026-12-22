import type { ComponentChildren } from 'preact';
import Card from '@/components/ui/Card';
import { assetUrl } from '@/lib/assetUrl';

interface AuthShellProps {
  title?: string;
  subtitle?: string;
  children: ComponentChildren;
}

export default function AuthShell({ title, subtitle, children }: AuthShellProps) {
  return (
    <div class="flex min-h-screen flex-col items-center justify-center bg-page px-4 py-10">
      <Card class="w-full max-w-sm p-6 sm:p-8">
        {/* Berkas logo berlatar putih, jadi ditaruh di dalam kartu supaya kotaknya tidak terlihat. */}
        <img src={assetUrl('icons/logo-tittle.webp')} alt="Sahma.id — POS System" class="mx-auto mb-4 h-24 w-auto" />
        {title && <h1 class="text-center text-xl font-semibold text-ink">{title}</h1>}
        {subtitle && <p class="mb-6 mt-1 text-center text-sm text-ink-muted">{subtitle}</p>}
        {children}
      </Card>
    </div>
  );
}
