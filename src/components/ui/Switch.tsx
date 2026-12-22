interface SwitchProps {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

export default function Switch({ label, checked, disabled, onChange }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      class="grid h-11 w-14 shrink-0 place-items-center rounded-xl transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 disabled:opacity-50"
    >
      <span class={`flex h-6 w-11 items-center rounded-full p-0.5 transition ${checked ? 'bg-accent' : 'bg-ink-subtle'}`}>
        <span class={`size-5 rounded-full bg-surface shadow-card transition ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}
