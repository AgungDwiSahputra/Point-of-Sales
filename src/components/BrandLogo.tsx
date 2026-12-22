import { useId } from 'preact/hooks';

interface BrandMarkProps {
  /** 'default' untuk latar terang; 'inverse' untuk latar emerald (mis. sidebar PC). */
  variant?: 'default' | 'inverse';
  class?: string;
}

export function BrandMark({ variant = 'default', class: className }: BrandMarkProps) {
  const gradId = useId();
  const isInverse = variant === 'inverse';
  const bagFill = isInverse ? '#16795a' : '#ffffff';
  const checkStroke = isInverse ? '#ffffff' : '#16795a';

  return (
    <svg
      viewBox="0 0 128 128"
      fill="none"
      aria-hidden="true"
      class={className}
    >
      {isInverse ? (
        <rect width="128" height="128" rx="30" fill="#ffffff" />
      ) : (
        <>
          <defs>
            <linearGradient id={gradId} x1="12" y1="8" x2="116" y2="120" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stop-color="#20a37a" />
              <stop offset="100%" stop-color="#136d50" />
            </linearGradient>
          </defs>
          <rect width="128" height="128" rx="30" fill={`url(#${gradId})`} />
        </>
      )}
      <path
        d="M 48 52 V 42 A 16 16 0 0 1 80 42 V 52"
        stroke={bagFill}
        stroke-width="8.5"
        stroke-linecap="round"
      />
      <path
        d="M 38 50 H 90 C 93.5 50 96.3 52.6 96.8 56.1 L 100.5 87.5 C 101.2 93.3 96.7 98.5 90.8 98.5 H 37.2 C 31.3 98.5 26.8 93.3 27.5 87.5 L 31.2 56.1 C 31.7 52.6 34.5 50 38 50 Z"
        fill={bagFill}
      />
      <path
        d="M 51 74.5 L 60 83.5 L 78 65.5"
        stroke={checkStroke}
        stroke-width="8"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

export function BrandLogo({ class: className }: { class?: string }) {
  return (
    <div
      role="img"
      aria-label="Sahma.id — POS System"
      class={`inline-flex items-center gap-3 select-none ${className ?? ''}`}
    >
      <BrandMark class="size-12 shrink-0" />
      <div class="text-left leading-none">
        <div class="text-2xl font-extrabold tracking-tight text-ink">
          Sahma<span class="text-brand">.id</span>
        </div>
        <div class="mt-1 text-xs font-semibold tracking-[0.14em] text-ink-muted">
          POS SYSTEM
        </div>
      </div>
    </div>
  );
}
