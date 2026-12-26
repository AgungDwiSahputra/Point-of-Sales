import { db, type LocalTransaction } from './db';
import { describeError, isRetryable } from './errors';
import { supabase } from './supabase';

const MAX_ATTEMPTS = 5;
const BASE_DELAY_MS = 1000;
const POLL_INTERVAL_MS = 30_000;

export interface SyncIdentity {
  userId: string;
  storeId: string;
}

let identity: SyncIdentity | null = null;
let running: Promise<void> | null = null;
let rerun = false;
let failures = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

export function startSyncEngine(current: SyncIdentity): () => void {
  identity = current;
  const interval = setInterval(() => void syncPendingTransactions(), POLL_INTERVAL_MS);

  return () => {
    identity = null;
    clearInterval(interval);
    clearTimeout(retryTimer);
  };
}

export function syncPendingTransactions(): Promise<void> {
  if (running) {
    rerun = true; // transaksi baru masuk saat sinkronisasi berjalan - jangan menunggu polling berikutnya
    return running;
  }
  running = drain().finally(() => {
    running = null;
  });
  return running;
}

export async function retryFailedTransactions(storeId: string): Promise<void> {
  await db.transactions
    .where('sync_status')
    .equals('sync_error')
    .and((tx) => tx.user_id === storeId)
    .modify({ sync_status: 'pending', sync_attempts: 0 });
  await syncPendingTransactions();
}

// Satu perangkat bisa dipakai bergantian: kasir hanya mengirim transaksinya sendiri supaya tidak
// tercatat atas nama orang lain, sedangkan pemilik boleh mengirim semua transaksi tokonya.
export function belongsTo(tx: LocalTransaction, { userId, storeId }: SyncIdentity): boolean {
  return tx.user_id === storeId && (userId === storeId || tx.cashier_id === userId);
}

async function drain(): Promise<void> {
  clearTimeout(retryTimer);
  let failed = false;

  do {
    rerun = false;
    const current = identity;
    if (!current || !navigator.onLine) return;

    const pending = await db.transactions
      .where('sync_status')
      .equals('pending')
      .and((tx) => belongsTo(tx, current))
      .sortBy('client_created_at');

    failed = false;
    for (const tx of pending) {
      if (identity !== current) return; // pengguna berganti di tengah jalan
      const result = await syncOne(tx);
      if (result !== 'ok') failed = true;
      if (result === 'unreachable') break; // server tidak terjangkau, sisanya pasti ikut gagal
    }
  } while (rerun && !failed);

  failures = failed ? failures + 1 : 0;
  if (failed) {
    const delay = Math.min(BASE_DELAY_MS * 2 ** (failures - 1), POLL_INTERVAL_MS);
    retryTimer = setTimeout(() => void syncPendingTransactions(), delay);
  }
}

async function syncOne(tx: LocalTransaction): Promise<'ok' | 'rejected' | 'unreachable'> {
  const { data: status, error } = await supabase.rpc('sync_transaction', {
    p_transaction: {
      id: tx.id,
      user_id: tx.user_id,
      cashier_id: tx.cashier_id ?? null,
      total_amount: tx.total_amount,
      discount_amount: tx.discount_amount ?? 0,
      shipping_amount: tx.shipping_amount ?? 0,
      extra_fee_amount: tx.extra_fee_amount ?? 0,
      extra_fee_note: tx.extra_fee_note ?? null,
      payment_method: tx.payment_method ?? 'cash',
      cash_received: tx.cash_received ?? null,
      items: tx.items,
      client_created_at: tx.client_created_at,
    },
    p_deducted: tx.synced_item_ids ?? [],
  });

  if (!error) {
    await db.transactions.update(tx.id, { sync_status: status, sync_error_message: undefined });
    return 'ok';
  }

  const message = describeError(error);
  // Gangguan jaringan tidak menghabiskan jatah percobaan, supaya transaksi tidak berakhir gagal permanen.
  if (isRetryable(error)) {
    await db.transactions.update(tx.id, { sync_error_message: message });
    return 'unreachable';
  }

  const attempts = tx.sync_attempts + 1;
  await db.transactions.update(tx.id, {
    sync_status: attempts >= MAX_ATTEMPTS ? 'sync_error' : 'pending',
    sync_attempts: attempts,
    sync_error_message: message,
  });
  await logSyncError(tx, error.message);
  return 'rejected';
}

// Audit server-side supaya pemilik bisa menelusuri kegagalan dari perangkat mana pun.
// Kegagalan mencatat log tidak boleh mengganggu sinkronisasi.
async function logSyncError(tx: LocalTransaction, message: string): Promise<void> {
  const { error } = await supabase
    .from('sync_logs')
    .insert({ user_id: tx.user_id, transaction_id: tx.id, error_message: message });
  if (error) console.error('Gagal mencatat sync_logs:', error.message);
}
