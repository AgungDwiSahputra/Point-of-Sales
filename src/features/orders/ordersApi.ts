import { safeHttpsUrl, type CatalogPaymentMethod } from '@/features/catalog/catalogUtils';
import { describeError, type ActionResult } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { OnlineOrder, OnlineOrderItem, OnlineOrderStatus } from './orderUtils';

export {
  buildSellerWhatsappMessage,
  mapOrderPaymentMethod,
  mapOrderToCartItems,
  nextStatusAfterCheckout,
  type OnlineOrder,
  type OnlineOrderItem,
  type OnlineOrderStatus,
  type OrderCartMapping,
  type OrderWhatsappKind,
} from './orderUtils';

function normalizePayment(raw: unknown): CatalogPaymentMethod {
  return raw === 'qris' || raw === 'transfer' ? raw : 'cash';
}

function normalizeStatus(raw: unknown): OnlineOrderStatus {
  if (raw === 'processing' || raw === 'ready' || raw === 'done' || raw === 'cancelled') return raw;
  return 'new';
}

function normalizeItems(raw: unknown): OnlineOrderItem[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry) => ({
      product_id: String(entry.product_id ?? ''),
      name: String(entry.name ?? ''),
      price: Math.round(Number(entry.price ?? 0)),
      qty: Math.max(1, Math.round(Number(entry.qty ?? 1))),
    }))
    .filter((item) => item.product_id !== '');
}

const ORDER_COLUMNS =
  'id, store_id, customer_name, customer_phone, customer_address, note, payment_method, items, total_amount, status, transaction_id, delivery_proof_url, created_at, updated_at';

function toOnlineOrder(row: Record<string, unknown>): OnlineOrder {
  return {
    id: String(row.id),
    store_id: String(row.store_id),
    customer_name: String(row.customer_name ?? ''),
    customer_phone: String(row.customer_phone ?? ''),
    customer_address: row.customer_address ? String(row.customer_address) : null,
    note: row.note ? String(row.note) : null,
    payment_method: normalizePayment(row.payment_method),
    items: normalizeItems(row.items),
    total_amount: Math.round(Number(row.total_amount ?? 0)),
    status: normalizeStatus(row.status),
    transaction_id: row.transaction_id ? String(row.transaction_id) : null,
    delivery_proof_url: safeHttpsUrl(typeof row.delivery_proof_url === 'string' ? row.delivery_proof_url : null),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

// Pisahkan pesanan aktif dan riwayat supaya pesanan baru/diproses tidak tertutup oleh arsip lama.
export async function fetchOnlineOrders(storeId: string): Promise<OnlineOrder[]> {
  const [activeRes, historyRes] = await Promise.all([
    supabase
      .from('online_orders')
      .select(ORDER_COLUMNS)
      .eq('store_id', storeId)
      .in('status', ['new', 'processing', 'ready'])
      .order('created_at', { ascending: false })
      .limit(200),
    supabase
      .from('online_orders')
      .select(ORDER_COLUMNS)
      .eq('store_id', storeId)
      .in('status', ['done', 'cancelled'])
      .order('created_at', { ascending: false })
      .limit(50),
  ]);

  if (activeRes.error) throw activeRes.error;
  if (historyRes.error) throw historyRes.error;

  return [...(activeRes.data ?? []), ...(historyRes.data ?? [])]
    .map((row) => toOnlineOrder(row as unknown as Record<string, unknown>))
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
}

export interface UpdateOrderOptions {
  transactionId?: string;
  deliveryProofUrl?: string | null;
}

export async function updateOnlineOrderStatus(
  orderId: string,
  status: OnlineOrderStatus,
  options: UpdateOrderOptions = {}
): Promise<ActionResult> {
  const patch: {
    status: OnlineOrderStatus;
    transaction_id?: string;
    delivery_proof_url?: string | null;
  } = { status };
  if (options.transactionId) patch.transaction_id = options.transactionId;
  if (options.deliveryProofUrl !== undefined) {
    patch.delivery_proof_url = safeHttpsUrl(options.deliveryProofUrl);
  }

  const { error } = await supabase.from('online_orders').update(patch).eq('id', orderId);
  if (error) return { ok: false, error: describeError(error, 'Gagal memperbarui status pesanan.') };
  return { ok: true };
}
