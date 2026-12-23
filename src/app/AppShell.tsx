import type { ComponentChildren } from 'preact';
import { BrandMark } from '@/components/BrandLogo';
import type { Profile } from '@/features/auth/profile';
import { navItemsFor, type View } from './navigation';

interface AppShellProps {
  profile: Profile;
  view: View;
  onViewChange: (view: View) => void;
  badges?: Partial<Record<View, number>>;
  children: ComponentChildren;
}

// Navigasi bawah di HP/tablet, sidebar di layar lebar.
export default function AppShell({ profile, view, onViewChange, badges, children }: AppShellProps) {
  const items = navItemsFor(profile.role);
  const roleLabel = profile.role === 'owner' ? 'Pemilik' : `Kasir${profile.display_name ? ` · ${profile.display_name}` : ''}`;
  const title = items.find((item) => item.key === view)?.label;

  return (
    <div class="min-h-dvh bg-page text-ink lg:pl-60">
      <aside class="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col gap-6 bg-linear-to-b from-brand to-brand-strong p-4 text-white lg:flex">
        <StoreIdentity name={profile.store_name} role={roleLabel} inverse />
        <nav aria-label="Menu utama" class="flex flex-col gap-1">
          {items.map(({ key, label, icon: Icon }) => {
            const badge = badges?.[key] ?? 0;
            return (
              <button
                key={key}
                type="button"
                aria-current={view === key ? 'page' : undefined}
                onClick={() => onViewChange(key)}
                class={`flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/40 ${
                  view === key ? 'bg-surface text-brand shadow-card' : 'text-white hover:bg-brand-strong'
                }`}
              >
                <Icon class="size-5 shrink-0" />
                <span class="flex-1 text-left">{label}</span>
                {badge > 0 && (
                  <span class="grid h-5 min-w-5 place-items-center rounded-full bg-danger px-1.5 text-[11px] font-bold tabular-nums text-white">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      <header class="border-b border-line bg-surface px-4 pb-3 pt-[calc(0.75rem+env(safe-area-inset-top))] lg:hidden">
        <StoreIdentity name={profile.store_name} role={roleLabel} />
      </header>

      <main class="mx-auto max-w-7xl p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:p-6">
        <h1 class="mb-4 text-xl font-semibold lg:text-2xl">{title}</h1>
        {children}
      </main>

      <nav
        aria-label="Menu utama"
        class="fixed inset-x-0 bottom-0 z-10 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {items.map(({ key, label, icon: Icon }) => {
          const badge = badges?.[key] ?? 0;
          return (
            <button
              key={key}
              type="button"
              aria-current={view === key ? 'page' : undefined}
              onClick={() => onViewChange(key)}
              class={`flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-accent/25 ${
                view === key ? 'font-semibold text-brand' : 'font-medium text-ink-muted'
              }`}
            >
              <span class={`relative rounded-full px-3.5 py-0.5 ${view === key ? 'bg-accent-tint' : ''}`}>
                <Icon class="size-5" />
                {badge > 0 && (
                  <span class="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-danger px-1 text-[10px] font-bold tabular-nums text-white">
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </span>
              {label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

function StoreIdentity({ name, role, inverse = false }: { name: string; role: string; inverse?: boolean }) {
  return (
    <div class="flex min-w-0 items-center gap-3">
      <BrandMark variant={inverse ? 'inverse' : 'default'} class="size-10 shrink-0" />
      <div class="min-w-0">
        <p class="truncate text-sm font-semibold">{name}</p>
        <p class="truncate text-xs">{role}</p>
      </div>
    </div>
  );
}
