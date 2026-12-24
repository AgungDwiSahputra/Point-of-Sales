import {
  orderCode,
  paymentMethodLabel,
  type CatalogPaymentMethod,
} from '@/features/catalog/catalogUtils';
import type { CartItem, LocalProduct, PaymentMethod } from '@/lib/db';
import { formatRupiah } from '@/lib/format';

export type OnlineOrderStatus = 'new' | 'processing' | 'ready' | 'done' | 'cancelled';

export type OrderWhatsappKind = 'accepted' | 'chat' | 'ready' | 'done';

const HONORIFIC_PREFIX =
  /^(?:ibu|bu|bapak|pak|bpk|bp|kakak|kak|ka|mas|mbak|mba|bang|abang|om|tante|teteh|teh|kang|aa|koh|ko|cici|cik|ci|ustadzah|ustazah|ustadz|ust|hj|h|drg|dr|prof|ny|tn|sdri|sdr|mrs|mr|ms|miss)(?:\.|\s+)/i;

// Tambahkan "Kak" hanya jika nama belum diawali sapaan (Ibu, Bapak, Pak, Bu, Bpk, Mas, Mba, dll.).
export function formatCustomerGreeting(rawName: string): string {
  const clean = rawName.trim().replace(/\s+/g, ' ');
  if (!clean) return 'Kak';
  return HONORIFIC_PREFIX.test(clean) ? clean : `Kak ${clean}`;
}

export interface OnlineOrderItem {
  product_id: string;
  name: string;
  price: number;
  qty: number;
}

export interface OnlineOrder {
  id: string;
  store_id: string;
  customer_name: string;
  customer_phone: string;
  customer_address: string | null;
  note: string | null;
  payment_method: CatalogPaymentMethod;
  items: OnlineOrderItem[];
  total_amount: number;
  status: OnlineOrderStatus;
  transaction_id: string | null;
  delivery_proof_url: string | null;
  created_at: string;
  updated_at: string;
}

// Setelah dicatat di kasir, pesanan baru masuk ke "Diproses" (bukan langsung selesai).
// Jika sudah di tahap "Siap Diantar" (mis. COD bayar saat antar), tetap di "Siap Diantar".
export function nextStatusAfterCheckout(current: OnlineOrderStatus): OnlineOrderStatus {
  if (current === 'ready') return 'ready';
  if (current === 'done' || current === 'cancelled') return current;
  return 'processing';
}

export interface OrderCartMapping {
  cartItems: CartItem[];
  warnings: string[];
}

// Cocokkan item pesanan online dengan katalog produk lokal di Dexie (stok & harga terbaru di perangkat kasir).
export function mapOrderToCartItems(
  orderItems: readonly OnlineOrderItem[],
  localProducts: readonly LocalProduct[]
): OrderCartMapping {
  const byId = new Map<string, LocalProduct>();
  for (const product of localProducts) {
    if (product.is_active) byId.set(product.id, product);
  }

  const requested = new Map<string, { name: string; qty: number }>();
  for (const item of orderItems) {
    const prev = requested.get(item.product_id);
    if (prev) prev.qty += item.qty;
    else requested.set(item.product_id, { name: item.name, qty: item.qty });
  }

  const cartItems: CartItem[] = [];
  const warnings: string[] = [];

  for (const [productId, { name, qty }] of requested.entries()) {
    const product = byId.get(productId);
    if (!product) {
      warnings.push(`"${name}" tidak tersedia di katalog kasir dan dilewati.`);
      continue;
    }
    if (product.stock <= 0) {
      warnings.push(`Stok "${product.name}" sedang habis dan dilewati.`);
      continue;
    }
    if (qty > product.stock) {
      warnings.push(`Stok "${product.name}" tersisa ${product.stock} (dipesan ${qty}), jumlah disesuaikan.`);
      cartItems.push({
        product_id: product.id,
        name: product.name,
        price: product.price,
        stock: product.stock,
        qty: product.stock,
      });
      continue;
    }
    cartItems.push({
      product_id: product.id,
      name: product.name,
      price: product.price,
      stock: product.stock,
      qty,
    });
  }

  return { cartItems, warnings };
}

// Kasir saat ini mendukung 'cash' dan 'qris'. Pilihan 'transfer' diarahkan ke 'cash' (non-QRIS).
export function mapOrderPaymentMethod(method: CatalogPaymentMethod): PaymentMethod {
  return method === 'qris' ? 'qris' : 'cash';
}

export function buildSellerWhatsappMessage(
  storeName: string,
  order: OnlineOrder,
  kind: OrderWhatsappKind = 'accepted'
): string {
  const code = orderCode(order.id);
  const greeting = formatCustomerGreeting(order.customer_name);
  const total = formatRupiah(order.total_amount);
  const payment = paymentMethodLabel(order.payment_method);

  if (kind === 'chat') {
    return `Halo ${greeting}, kami dari *${storeName}* terkait pesanan *${code}*.`;
  }

  if (kind === 'ready') {
    return `Halo ${greeting}, pesanan *${code}* dari *${storeName}* (${total} · ${payment}) sudah siap dan sedang menuju alamat Anda. Mohon ditunggu ya.`;
  }

  if (kind === 'done') {
    const base = `Halo ${greeting}, pesanan *${code}* (${total}) sudah selesai diantar. Terima kasih sudah belanja di *${storeName}*!`;
    return order.delivery_proof_url ? `${base}\nBukti antar: ${order.delivery_proof_url}` : base;
  }

  const lines = [
    `Halo ${greeting}, kami dari *${storeName}*.`,
    `Pesanan *${code}* (${total} · ${payment}) sudah kami terima:`,
    ...order.items.map((item) => `• ${item.qty}x ${item.name}`),
  ];
  if (order.customer_address) {
    lines.push('', `Alamat: ${order.customer_address}`);
  }
  lines.push('', 'Pesanan segera kami proses ya.');
  return lines.join('\n');
}
