interface FilterChipsProps<T extends string> {
  label: string;
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export default function FilterChips<T extends string>({ label, options, value, onChange }: FilterChipsProps<T>) {
  return (
    <div role="group" aria-label={label} class="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 [scrollbar-width:none]">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={value === option.key}
          onClick={() => onChange(option.key)}
          class={`min-h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 ${
            value === option.key
              ? 'border-brand bg-brand text-white'
              : 'border-line bg-surface text-tag-gray-fg hover:bg-surface-alt'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
