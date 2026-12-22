import { atom, computed } from 'nanostores';
import { storeOwnerId, type Profile } from '@/features/auth/profile';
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
export const paymentMethod = atom<PaymentMethod>('cash');
export const cashReceived = atom<number | null>(null); // null = uang pas

export const lastTransaction = atom<LocalTransaction | null>(null);

export const cartTotals = computed(
  [cartItems, discountAmount, taxRatePercent, shippingAmount],
  (items, discount, taxRate, shipping) => calculateTotals({ items, discount, taxRatePercent: taxRate, shipping })
);

function resetCart(): void {
  cartItems.set([]);
  discountAmount.set(0);
  taxRatePercent.set(0);
  shippingAmount.set(0);
  paymentMethod.set('cash');
  cashReceived.set(null);
}

export async function loadCart(): Promise<void> {
  cartItems.set(await db.cart.toArray());
}

export async function clearCart(): Promise<void> {
  resetCart();
  await db.cart.clear();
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
  cartItems.set(cartItems.get().filter((i) => i.product_id !== productId));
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

  const storeId = storeOwnerId(profile);
  const transaction: LocalTransaction = {
    id: crypto.randomUUID(),
    user_id: storeId,
    cashier_id: storeId === profile.id ? undefined : profile.id,
    total_amount: total,
    discount_amount: discountAmount.get(),
    shipping_amount: shippingAmount.get(),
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
  void syncPendingTransactions();
  return { ok: true };
}
