interface SegmentedControlProps<T extends string> {
  label: string;
  options: readonly { key: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export default function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
}: SegmentedControlProps<T>) {
  return (
    <div role="group" aria-label={label} class="flex gap-1 rounded-xl bg-tag-gray-bg p-1">
      {options.map((option) => (
        <button
          key={option.key}
          type="button"
          aria-pressed={value === option.key}
          onClick={() => onChange(option.key)}
          class={`min-h-11 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 ${
            value === option.key ? 'bg-surface text-brand shadow-card' : 'text-tag-gray-fg hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
