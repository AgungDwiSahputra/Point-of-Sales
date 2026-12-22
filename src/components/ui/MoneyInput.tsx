import { formatThousands } from '@/lib/format';
import { inputClass } from './TextField';

interface MoneyInputProps {
  id?: string;
  label?: string; // untuk pembaca layar, kalau tidak ada <label> yang terlihat
  value: number | null;
  placeholder?: string;
  required?: boolean;
  class?: string;
  onValue: (value: number | null) => void;
}

// Menampilkan pemisah ribuan saat mengetik; nilai yang keluar selalu rupiah bulat.
export default function MoneyInput({
  id,
  label,
  value,
  placeholder = '0',
  required,
  class: className = '',
  onValue,
}: MoneyInputProps) {
  return (
    <input
      id={id}
      aria-label={label}
      type="text"
      inputMode="numeric"
      autocomplete="off"
      required={required}
      placeholder={placeholder}
      value={value === null ? '' : formatThousands(value)}
      onInput={(e) => {
        const digits = e.currentTarget.value.replace(/\D/g, '').slice(0, 10); // batas numeric(12,2) di database
        const next = digits === '' ? null : Number(digits);
        e.currentTarget.value = next === null ? '' : formatThousands(next);
        onValue(next);
      }}
      class={`${inputClass} tabular-nums ${className}`}
    />
  );
}
