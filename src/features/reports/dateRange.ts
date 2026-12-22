export const DATE_PRESETS = [
  { key: 'today', label: 'Hari Ini' },
  { key: 'yesterday', label: 'Kemarin' },
  { key: 'week', label: 'Minggu Ini' },
  { key: 'month', label: 'Bulan Ini' },
  { key: 'custom', label: 'Pilih Tanggal' },
] as const;

export type DatePresetKey = (typeof DATE_PRESETS)[number]['key'];

export interface DateRange {
  from: string; // YYYY-MM-DD, tanggal lokal
  to: string;
}

export function toDateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function daysBefore(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - days);
}

export function presetRange(key: Exclude<DatePresetKey, 'custom'>, now = new Date()): DateRange {
  const today = toDateString(now);

  if (key === 'yesterday') {
    const yesterday = toDateString(daysBefore(now, 1));
    return { from: yesterday, to: yesterday };
  }
  if (key === 'week') {
    const daysSinceMonday = (now.getDay() + 6) % 7; // minggu dimulai hari Senin
    return { from: toDateString(daysBefore(now, daysSinceMonday)), to: today };
  }
  if (key === 'month') {
    return { from: toDateString(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
  }
  return { from: today, to: today };
}

// Date multi-argumen menafsirkan tanggal sebagai waktu LOKAL. new Date('YYYY-MM-DD') memakai UTC,
// sehingga batas harinya bergeser dari kalender toko.
export function toIsoBounds({ from, to }: DateRange): { fromIso: string; toIso: string } {
  const [fromYear, fromMonth, fromDay] = from.split('-').map(Number);
  const [toYear, toMonth, toDay] = to.split('-').map(Number);
  return {
    fromIso: new Date(fromYear, fromMonth - 1, fromDay).toISOString(),
    toIso: new Date(toYear, toMonth - 1, toDay, 23, 59, 59, 999).toISOString(),
  };
}
