import type { CatalogPaymentMethod } from '@/features/catalog/catalogUtils';
import { describeError, type ActionResult } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import type { OnlineOrder, OnlineOrderItem, OnlineOrderStatus } from './orderUtils';

export {
  buildSellerWhatsappMessage,
  mapOrderPaymentMethod,
  mapOrderToCartItems,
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

export async function fetchOnlineOrders(storeId: string): Promise<OnlineOrder[]> {
  const { data, error } = await supabase
    .from('online_orders')
    .select(
      'id, store_id, customer_name, customer_phone, customer_address, note, payment_method, items, total_amount, status, transaction_id, created_at, updated_at'
    )
    .eq('store_id', storeId)
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: row.id,
    store_id: row.store_id,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    customer_address: row.customer_address ?? null,
    note: row.note ?? null,
    payment_method: normalizePayment(row.payment_method),
    items: normalizeItems(row.items),
    total_amount: Math.round(Number(row.total_amount ?? 0)),
    status: normalizeStatus(row.status),
    transaction_id: row.transaction_id ?? null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
}

export async function updateOnlineOrderStatus(
  orderId: string,
  status: OnlineOrderStatus,
  transactionId?: string
): Promise<ActionResult> {
  const patch: { status: OnlineOrderStatus; transaction_id?: string } = { status };
  if (transactionId) patch.transaction_id = transactionId;

  const { error } = await supabase.from('online_orders').update(patch).eq('id', orderId);
  if (error) return { ok: false, error: describeError(error, 'Gagal memperbarui status pesanan.') };
  return { ok: true };
}
