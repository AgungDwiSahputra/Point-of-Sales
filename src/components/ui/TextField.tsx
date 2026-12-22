import type { InputHTMLAttributes } from 'preact';

// text-base (16px): di bawah ukuran ini Safari iOS otomatis memperbesar halaman saat input difokus.
export const inputClass =
  'min-h-11 w-full rounded-xl border border-line bg-surface px-3.5 py-2 text-base text-ink transition placeholder:text-ink-subtle focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15 sm:text-sm';

interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onInput' | 'class' | 'label'> {
  label: string;
  onValue: (value: string) => void;
  class?: string;
}

export default function TextField({ label, onValue, class: className = '', ...rest }: TextFieldProps) {
  return (
    <label class={`flex flex-col gap-1.5 ${className}`}>
      <span class="text-xs font-medium text-tag-gray-fg">{label}</span>
      <input {...rest} onInput={(e) => onValue(e.currentTarget.value)} class={inputClass} />
    </label>
  );
}
