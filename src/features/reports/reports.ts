import { db, type LocalTransaction, type PaymentMethod, type TransactionItem } from '@/lib/db';
import { describeError, type ActionResult } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export interface ReportTransaction {
  id: string;
  total_amount: number;
  discount_amount: number;
  shipping_amount: number;
  extra_fee_amount: number;
  extra_fee_note: string | null;
  payment_method: PaymentMethod;
  cash_received: number | null;
  cashier_name: string | null;
  sync_status: string;
  client_created_at: string;
  items: TransactionItem[];
  voided_at: string | null;
}

export interface Report {
  transactions: ReportTransaction[];
  source: 'online' | 'offline';
}

type RawTransaction = Record<string, unknown> & Pick<ReportTransaction, 'id' | 'sync_status' | 'client_created_at'>;

// Kolom yang belum ada di transaksi versi lama diberi nilai bawaan.
function toReportTransaction(tx: RawTransaction): ReportTransaction {
  const money = (value: unknown) => Math.round(Number(value ?? 0));
  return {
    id: tx.id,
    total_amount: money(tx.total_amount),
    discount_amount: money(tx.discount_amount),
    shipping_amount: money(tx.shipping_amount),
    extra_fee_amount: money(tx.extra_fee_amount),
    extra_fee_note: typeof tx.extra_fee_note === 'string' && tx.extra_fee_note.trim() ? tx.extra_fee_note.trim() : null,
    payment_method: tx.payment_method === 'qris' ? 'qris' : 'cash',
    cash_received: tx.cash_received == null ? null : money(tx.cash_received),
    cashier_name: (tx.cashier_name as string | undefined) ?? null,
    sync_status: tx.sync_status,
    client_created_at: tx.client_created_at,
    items: Array.isArray(tx.items) ? tx.items : [],
    voided_at: (tx.voided_at as string | undefined) ?? null,
  };
}

// Supabase membatasi 1.000 baris per permintaan - tanpa ini total laporan bulanan diam-diam terpotong.
const PAGE_SIZE = 1000;

async function fetchServerTransactions(storeId: string, fromIso: string, toIso: string) {
  const rows: RawTransaction[] = [];
  for (;;) {
    const { data, error } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', storeId)
      .gte('client_created_at', fromIso)
      .lte('client_created_at', toIso)
      .order('client_created_at', { ascending: false })
      .order('id')
      .range(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) return rows;
  }
}

function isUnsynced(tx: LocalTransaction): boolean {
  return tx.sync_status === 'pending' || tx.sync_status === 'sync_error';
}

// Saat online: data server ditambah penjualan di perangkat ini yang belum terkirim, supaya total tidak kurang.
export async function fetchReport(storeId: string, fromIso: string, toIso: string): Promise<Report> {
  const local = await db.transactions
    .where('client_created_at')
    .between(fromIso, toIso, true, true)
    .and((tx) => tx.user_id === storeId)
    .toArray();
  const byNewest = (a: ReportTransaction, b: ReportTransaction) =>
    Date.parse(b.client_created_at) - Date.parse(a.client_created_at);
  const convert = (tx: LocalTransaction) => toReportTransaction({ ...tx });

  if (navigator.onLine) {
    try {
      const server = (await fetchServerTransactions(storeId, fromIso, toIso)).map(toReportTransaction);
      const known = new Set(server.map((tx) => tx.id));
      const unsent = local.filter((tx) => isUnsynced(tx) && !known.has(tx.id)).map(convert);
      return { transactions: [...unsent, ...server].sort(byNewest), source: 'online' };
    } catch (error) {
      console.error('Laporan online gagal dimuat, memakai data lokal:', error);
    }
  }

  return { transactions: local.map(convert).sort(byNewest), source: 'offline' };
}

// Dilakukan di server supaya penandaan batal dan pengembalian stok terjadi bersamaan.
export async function voidTransaction(transactionId: string): Promise<ActionResult> {
  const { data, error } = await supabase.rpc('void_transaction', { p_transaction_id: transactionId });
  if (error) return { ok: false, error: describeError(error) };
  if (!data) return { ok: false, error: 'Transaksi tidak ditemukan atau sudah dibatalkan.' };
  return { ok: true };
}
