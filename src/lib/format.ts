const rupiah = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  maximumFractionDigits: 0,
});

const thousands = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

export function formatRupiah(amount: number): string {
  return rupiah.format(amount);
}

export function formatThousands(amount: number): string {
  return thousands.format(Math.round(amount));
}

const compact = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 1 });

// Untuk label sumbu grafik yang sempit, mis. "1,5 jt".
export function formatCompact(amount: number): string {
  return compact.format(amount);
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
}
