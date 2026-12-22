import { SearchIcon } from '@/components/icons';
import { inputClass } from './TextField';

interface SearchInputProps {
  label: string;
  placeholder: string;
  value: string;
  onValue: (value: string) => void;
  onEnter?: () => void;
}

export default function SearchInput({ label, placeholder, value, onValue, onEnter }: SearchInputProps) {
  return (
    <div class="relative flex-1">
      <SearchIcon class="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onInput={(e) => onValue(e.currentTarget.value)}
        onKeyDown={(e) => e.key === 'Enter' && onEnter?.()}
        class={`${inputClass} pl-10`}
      />
    </div>
  );
}
