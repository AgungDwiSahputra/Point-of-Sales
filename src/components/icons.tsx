interface IconProps {
  class?: string;
}

const base = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  'stroke-width': '1.75',
  'stroke-linecap': 'round' as const,
  'stroke-linejoin': 'round' as const,
};

export function SearchIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <circle cx="11" cy="11" r="7" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  );
}

export function PlusIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

export function MinusIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

export function ChevronDownIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export function ChevronUpIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <polyline points="18 15 12 9 6 15" />
    </svg>
  );
}

export function TrashIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <line x1="4" y1="7" x2="20" y2="7" />
      <path d="M6 7h12l-1 13a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 7Z" />
      <line x1="9.5" y1="11" x2="9.5" y2="17" />
      <line x1="14.5" y1="11" x2="14.5" y2="17" />
      <path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
    </svg>
  );
}

export function LogoutIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <path d="M9 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h3" />
      <line x1="14" y1="12" x2="21" y2="12" />
      <polyline points="17 8 21 12 17 16" />
    </svg>
  );
}

export function ShoppingBagIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <path d="M6 8h12l-1 11a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L6 8Z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
  );
}

export function ReceiptIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <path d="M6 3h12v17l-2.5-1.5L13 20l-2.5-1.5L8 20l-2-1.5V3Z" />
      <line x1="9" y1="8" x2="15" y2="8" />
      <line x1="9" y1="12" x2="15" y2="12" />
    </svg>
  );
}

export function BluetoothIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <path d="M7 7l10 10-5 5V2l5 5L7 17" />
    </svg>
  );
}

export function CalendarIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="8" y1="3" x2="8" y2="7" />
      <line x1="16" y1="3" x2="16" y2="7" />
    </svg>
  );
}

export function StoreIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <path d="M4 9l1-5h14l1 5" />
      <path d="M4 9a2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0 2 2 0 0 0 4 0" />
      <path d="M5 9v10h14V9" />
      <line x1="10" y1="19" x2="10" y2="14" />
      <line x1="14" y1="19" x2="14" y2="14" />
    </svg>
  );
}

export function CloseIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </svg>
  );
}

export function CheckIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <polyline points="5 12.5 10 17.5 19 7" />
    </svg>
  );
}

export function BoxIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="M4 7.5l8 4.5 8-4.5" />
      <line x1="12" y1="12" x2="12" y2="21" />
    </svg>
  );
}

export function ChartIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <line x1="4" y1="20" x2="20" y2="20" />
      <line x1="7" y1="16" x2="7" y2="11" />
      <line x1="12" y1="16" x2="12" y2="5" />
      <line x1="17" y1="16" x2="17" y2="8" />
    </svg>
  );
}

export function SettingsIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="17" x2="20" y2="17" />
      <circle cx="9" cy="7" r="2.5" />
      <circle cx="15" cy="17" r="2.5" />
    </svg>
  );
}

export function DownloadIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <line x1="12" y1="4" x2="12" y2="15" />
      <polyline points="7 10.5 12 15.5 17 10.5" />
      <line x1="5" y1="20" x2="19" y2="20" />
    </svg>
  );
}

export function ImageIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="M21 15l-5-5L5 20" />
    </svg>
  );
}

export function CopyIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

export function ExternalLinkIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <path d="M14 4h6v6" />
      <line x1="10" y1="14" x2="20" y2="4" />
      <path d="M18 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5" />
    </svg>
  );
}

export function QrCodeIcon({ class: className }: IconProps) {
  return (
    <svg {...base} class={className}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3z" />
      <path d="M17 20h4v-3" />
      <path d="M21 14h-1" />
    </svg>
  );
}
