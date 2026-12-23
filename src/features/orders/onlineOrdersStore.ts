import { atom, computed } from 'nanostores';
import type { CatalogPaymentMethod } from '@/features/catalog/catalogUtils';
import { describeError, type ActionResult } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import {
  fetchOnlineOrders,
  nextStatusAfterCheckout,
  updateOnlineOrderStatus,
  type OnlineOrder,
  type OnlineOrderStatus,
  type UpdateOrderOptions,
} from './ordersApi';

export interface ActiveOrderLink {
  id: string;
  code: string;
  customerName: string;
  paymentMethod: CatalogPaymentMethod;
  status: OnlineOrderStatus;
  warnings: string[];
}

interface PendingOrderUpdate {
  orderId: string;
  status: OnlineOrderStatus;
  transactionId: string;
}

const ACTIVE_ORDER_KEY = 'sahma-active-online-order';
const PENDING_COMPLETIONS_KEY = 'sahma-pending-order-completions';
const POLL_INTERVAL_MS = 30_000;

export const onlineOrders = atom<OnlineOrder[]>([]);
export const onlineOrdersLoading = atom(false);
export const onlineOrdersError = atom<string | null>(null);
export const activeOnlineOrder = atom<ActiveOrderLink | null>(readActiveOrder());

export const newOrderCount = computed(
  onlineOrders,
  (list) => list.filter((order) => order.status === 'new').length
);

function parseOrderStatus(raw: unknown): OnlineOrderStatus {
  if (raw === 'processing' || raw === 'ready' || raw === 'done' || raw === 'cancelled') return raw;
  return 'new';
}

function readActiveOrder(): ActiveOrderLink | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = JSON.parse(localStorage.getItem(ACTIVE_ORDER_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string') return null;
    return {
      id: raw.id,
      code: typeof raw.code === 'string' ? raw.code : '',
      customerName: typeof raw.customerName === 'string' ? raw.customerName : '',
      paymentMethod: raw.paymentMethod === 'qris' || raw.paymentMethod === 'transfer' ? raw.paymentMethod : 'cash',
      status: parseOrderStatus(raw.status),
      warnings: Array.isArray(raw.warnings) ? raw.warnings.filter((w: unknown): w is string => typeof w === 'string') : [],
    };
  } catch {
    return null;
  }
}

export function setActiveOnlineOrder(link: ActiveOrderLink | null): void {
  activeOnlineOrder.set(link);
  if (typeof window === 'undefined') return;
  try {
    if (link) localStorage.setItem(ACTIVE_ORDER_KEY, JSON.stringify(link));
    else localStorage.removeItem(ACTIVE_ORDER_KEY);
  } catch {
    // Abaikan jika localStorage tidak tersedia.
  }
}

function readPendingUpdates(): PendingOrderUpdate[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = JSON.parse(localStorage.getItem(PENDING_COMPLETIONS_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter(
        (entry): entry is Record<string, unknown> =>
          Boolean(entry) && typeof entry.orderId === 'string' && typeof entry.transactionId === 'string'
      )
      .map((entry) => ({
        orderId: String(entry.orderId),
        status: parseOrderStatus(entry.status ?? 'processing'),
        transactionId: String(entry.transactionId),
      }));
  } catch {
    return [];
  }
}

function writePendingUpdates(items: PendingOrderUpdate[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (items.length === 0) localStorage.removeItem(PENDING_COMPLETIONS_KEY);
    else localStorage.setItem(PENDING_COMPLETIONS_KEY, JSON.stringify(items));
  } catch {
    // Abaikan jika localStorage penuh.
  }
}

export async function flushPendingOrderCompletions(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  const pending = readPendingUpdates();
  if (pending.length === 0) return;

  const remaining: PendingOrderUpdate[] = [];
  for (const item of pending) {
    const res = await updateOnlineOrderStatus(item.orderId, item.status, {
      transactionId: item.transactionId,
    });
    if (res.ok) {
      patchLocalOrder(item.orderId, item.status, { transactionId: item.transactionId });
    } else {
      remaining.push(item);
    }
  }
  writePendingUpdates(remaining);
}

function patchLocalOrder(orderId: string, status: OnlineOrderStatus, options: UpdateOrderOptions = {}): void {
  const now = new Date().toISOString();
  onlineOrders.set(
    onlineOrders.get().map((order) =>
      order.id === orderId
        ? {
            ...order,
            status,
            transaction_id: options.transactionId ?? order.transaction_id,
            delivery_proof_url:
              options.deliveryProofUrl !== undefined ? options.deliveryProofUrl : order.delivery_proof_url,
            updated_at: now,
          }
        : order
    )
  );
}

// Dipanggil otomatis setelah kasir menekan Bayar: transaksi tercatat, status pindah ke Diproses (atau tetap Siap Diantar).
export async function recordCheckoutForActiveOrder(transactionId: string): Promise<void> {
  const current = activeOnlineOrder.get();
  if (!current) return;
  setActiveOnlineOrder(null);

  const nextStatus = nextStatusAfterCheckout(current.status);
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const queued = readPendingUpdates().filter((entry) => entry.orderId !== current.id);
    writePendingUpdates([...queued, { orderId: current.id, status: nextStatus, transactionId }]);
    patchLocalOrder(current.id, nextStatus, { transactionId });
    return;
  }

  const res = await updateOnlineOrderStatus(current.id, nextStatus, { transactionId });
  if (res.ok) {
    patchLocalOrder(current.id, nextStatus, { transactionId });
  } else {
    const queued = readPendingUpdates().filter((entry) => entry.orderId !== current.id);
    writePendingUpdates([...queued, { orderId: current.id, status: nextStatus, transactionId }]);
  }
}

export async function changeOnlineOrderStatus(
  orderId: string,
  status: OnlineOrderStatus,
  options: UpdateOrderOptions = {}
): Promise<ActionResult> {
  const res = await updateOnlineOrderStatus(orderId, status, options);
  if (res.ok) {
    patchLocalOrder(orderId, status, options);
    if (activeOnlineOrder.get()?.id === orderId && (status === 'done' || status === 'cancelled')) {
      setActiveOnlineOrder(null);
    }
  }
  return res;
}

let inFlight = false;

export async function refreshOnlineOrders(storeId: string, { silent = false } = {}): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  if (inFlight) return;
  inFlight = true;
  if (!silent && onlineOrders.get().length === 0) onlineOrdersLoading.set(true);

  try {
    await flushPendingOrderCompletions();
    const list = await fetchOnlineOrders(storeId);
    onlineOrders.set(list);
    onlineOrdersError.set(null);
  } catch (error) {
    onlineOrdersError.set(describeError(error, 'Gagal memuat pesanan online.'));
  } finally {
    onlineOrdersLoading.set(false);
    inFlight = false;
  }
}

// Mulai realtime listener + fallback polling untuk daftar pesanan masuk toko.
export function startOnlineOrdersSync(storeId: string): () => void {
  void refreshOnlineOrders(storeId);

  const channel = supabase
    .channel(`online-orders-${storeId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'online_orders', filter: `store_id=eq.${storeId}` },
      () => {
        void refreshOnlineOrders(storeId, { silent: true });
      }
    )
    .subscribe();

  const onOnline = () => void refreshOnlineOrders(storeId, { silent: true });
  const onVisible = () => {
    if (document.visibilityState === 'visible') void refreshOnlineOrders(storeId, { silent: true });
  };
  const pollTimer = window.setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      void refreshOnlineOrders(storeId, { silent: true });
    }
  }, POLL_INTERVAL_MS);

  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);

  return () => {
    window.clearInterval(pollTimer);
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    void supabase.removeChannel(channel);
    onlineOrders.set([]);
    onlineOrdersError.set(null);
  };
}
