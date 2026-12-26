import { atom, computed } from 'nanostores';
import { storeOwnerId, type Profile } from '@/features/auth/profile';
import { orderCode } from '@/features/catalog/catalogUtils';
import { recordCheckoutForActiveOrder, setActiveOnlineOrder } from '@/features/orders/onlineOrdersStore';
import {
  mapOrderPaymentMethod,
  mapOrderToCartItems,
  type OnlineOrder,
} from '@/features/orders/ordersApi';
import { db, type CartItem, type LocalProduct, type LocalTransaction, type PaymentMethod } from '@/lib/db';
import type { ActionResult } from '@/lib/errors';
import { syncPendingTransactions } from '@/lib/sync';
import { calculateTotals, sumQty } from './pricing';

export const cartItems = atom<CartItem[]>([]);
export const cartItemCount = computed(cartItems, sumQty);

// Diisi manual per transaksi; kembali ke nilai awal setelah checkout.
export const discountAmount = atom(0);
export const taxRatePercent = atom(0);
export const shippingAmount = atom(0);
export const extraFeeAmount = atom(0);
export const extraFeeNote = atom('');
export const paymentMethod = atom<PaymentMethod>('cash');
export const cashReceived = atom<number | null>(null); // null = uang pas

export const lastTransaction = atom<LocalTransaction | null>(null);

export const cartTotals = computed(
  [cartItems, discountAmount, taxRatePercent, shippingAmount, extraFeeAmount],
  (items, discount, taxRate, shipping, extraFee) =>
    calculateTotals({ items, discount, taxRatePercent: taxRate, shipping, extraFee })
);

function resetCart(): void {
  cartItems.set([]);
  discountAmount.set(0);
  taxRatePercent.set(0);
  shippingAmount.set(0);
  extraFeeAmount.set(0);
  extraFeeNote.set('');
  paymentMethod.set('cash');
  cashReceived.set(null);
}

export async function loadCart(): Promise<void> {
  const items = await db.cart.toArray();
  cartItems.set(items);
  if (items.length === 0) setActiveOnlineOrder(null);
}

export async function clearCart(): Promise<void> {
  resetCart();
  setActiveOnlineOrder(null);
  await db.cart.clear();
}

export async function loadOrderIntoCart(
  order: OnlineOrder,
  storeId: string
): Promise<ActionResult & { warnings?: string[] }> {
  const localProducts = await db.products.where('user_id').equals(storeId).toArray();
  const { cartItems: mapped, warnings } = mapOrderToCartItems(order.items, localProducts);
  if (mapped.length === 0) {
    return {
      ok: false,
      error: warnings[0] ?? 'Produk dalam pesanan ini tidak tersedia atau stok habis di kasir.',
      warnings,
    };
  }

  await db.transaction('rw', db.cart, async () => {
    await db.cart.clear();
    await db.cart.bulkPut(mapped);
  });

  resetCart();
  lastTransaction.set(null);
  cartItems.set(mapped);
  paymentMethod.set(mapOrderPaymentMethod(order.payment_method));
  setActiveOnlineOrder({
    id: order.id,
    code: orderCode(order.id),
    customerName: order.customer_name,
    paymentMethod: order.payment_method,
    status: order.status,
    warnings,
  });

  return { ok: true, warnings };
}

export async function addToCart(product: LocalProduct): Promise<void> {
  const current = cartItems.get();
  const existing = current.find((item) => item.product_id === product.id);
  const qty = (existing?.qty ?? 0) + 1;
  if (qty > product.stock) return;

  const updated: CartItem = {
    product_id: product.id,
    name: product.name,
    price: product.price,
    stock: product.stock,
    qty,
  };
  cartItems.set(
    existing ? current.map((item) => (item.product_id === product.id ? updated : item)) : [...current, updated]
  );
  await db.cart.put(updated);
}

export async function updateQty(productId: string, qty: number): Promise<void> {
  if (qty <= 0) return removeFromCart(productId);

  const current = cartItems.get();
  const item = current.find((i) => i.product_id === productId);
  if (!item || qty > item.stock) return;

  const updated = { ...item, qty };
  cartItems.set(current.map((i) => (i.product_id === productId ? updated : i)));
  await db.cart.put(updated);
}

export async function removeFromCart(productId: string): Promise<void> {
  const next = cartItems.get().filter((i) => i.product_id !== productId);
  if (next.length === 0) {
    resetCart();
    setActiveOnlineOrder(null);
  } else {
    cartItems.set(next);
  }
  await db.cart.delete(productId);
}

class CheckoutError extends Error {}

export async function checkout(profile: Profile): Promise<ActionResult> {
  const items = cartItems.get();
  const { total } = cartTotals.get();
  const method = paymentMethod.get();
  const received = method === 'cash' ? cashReceived.get() : null;

  if (items.length === 0) return { ok: false, error: 'Keranjang kosong' };
  if (received !== null && received < total) return { ok: false, error: 'Uang yang diterima kurang dari total.' };

  const extraFee = extraFeeAmount.get();
  const trimmedExtraNote = extraFee > 0 ? extraFeeNote.get().trim().slice(0, 120) : '';
  const storeId = storeOwnerId(profile);
  const transaction: LocalTransaction = {
    id: crypto.randomUUID(),
    user_id: storeId,
    cashier_id: storeId === profile.id ? undefined : profile.id,
    total_amount: total,
    discount_amount: discountAmount.get(),
    shipping_amount: shippingAmount.get(),
    extra_fee_amount: extraFee,
    extra_fee_note: trimmedExtraNote || undefined,
    payment_method: method,
    cash_received: received ?? undefined,
    items: items.map(({ product_id, name, price, qty }) => ({ product_id, name, price, qty })),
    sync_status: 'pending',
    client_created_at: new Date().toISOString(),
    sync_attempts: 0,
    synced_item_ids: [],
  };

  try {
    // Satu transaksi Dexie: stok lokal, catatan penjualan, dan keranjang berubah bersama atau tidak sama sekali.
    await db.transaction('rw', db.products, db.transactions, db.cart, async () => {
      for (const item of items) {
        const product = await db.products.get(item.product_id);
        if (!product || !product.is_active || product.stock < item.qty) {
          throw new CheckoutError(`Stok "${item.name}" tidak cukup.`);
        }
        await db.products.update(product.id, { stock: product.stock - item.qty });
      }
      await db.transactions.add(transaction);
      await db.cart.clear();
    });
  } catch (error) {
    if (error instanceof CheckoutError) return { ok: false, error: error.message };
    console.error('Checkout gagal:', error);
    return { ok: false, error: 'Transaksi gagal disimpan di perangkat ini. Coba lagi.' };
  }

  resetCart();
  lastTransaction.set(transaction);
  void recordCheckoutForActiveOrder(transaction.id);
  void syncPendingTransactions();
  return { ok: true };
}
