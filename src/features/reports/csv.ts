import { deriveTax, sumSubtotal } from '@/features/cart/pricing';
import { toDateString } from './dateRange';
import type { ReportTransaction } from './reports';

const HEADERS = [
  'ID Transaksi',
  'Tanggal',
  'Jam',
  'Kasir',
  'Item',
  'Subtotal',
  'Diskon',
  'Pajak',
  'Tambahan',
  'Keterangan Tambahan',
  'Ongkir',
  'Total',
  'Metode',
  'Uang Diterima',
  'Status',
];

const STATUS_LABELS: Record<string, string> = {
  synced: 'Selesai',
  needs_review: 'Perlu ditinjau',
  pending: 'Belum terkirim',
  sync_error: 'Gagal terkirim',
};

function escapeCell(value: string | number): string {
  if (typeof value === 'number') return String(value);
  // Teks berawalan karakter ini dijalankan Excel sebagai rumus.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(transactions: readonly ReportTransaction[]): string {
  const rows = transactions.map((tx) => {
    const date = new Date(tx.client_created_at);
    return [
      tx.id,
      toDateString(date),
      date.toTimeString().slice(0, 5),
      tx.cashier_name ?? 'Pemilik',
      tx.items.map((item) => `${item.name} x${item.qty}`).join(', '),
      sumSubtotal(tx.items),
      tx.discount_amount,
      deriveTax(tx),
      tx.extra_fee_amount,
      tx.extra_fee_note ?? '',
      tx.shipping_amount,
      tx.total_amount,
      tx.payment_method === 'qris' ? 'QRIS' : 'Cash',
      tx.cash_received ?? '',
      tx.voided_at ? 'Dibatalkan' : (STATUS_LABELS[tx.sync_status] ?? tx.sync_status),
    ];
  });
  // Titik koma adalah pemisah kolom Excel berbahasa Indonesia; BOM membuatnya membaca UTF-8.
  return `\uFEFF${[HEADERS, ...rows].map((row) => row.map(escapeCell).join(';')).join('\r\n')}\r\n`;
}

export function downloadCsv(filename: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
