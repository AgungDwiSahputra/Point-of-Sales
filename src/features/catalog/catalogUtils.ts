import { formatRupiah } from '@/lib/format';

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])$/;
const WHATSAPP_PATTERN = /^[0-9]{8,16}$/;

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50)
    .replace(/-+$/g, '');
}

export function isValidSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug);
}

// Ubah format nomor lokal Indonesia (08xx, +628xx, 08xx-xxxx) ke digit 62... untuk tautan wa.me.
export function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  return digits;
}

export function isValidWhatsapp(phone: string): boolean {
  return WHATSAPP_PATTERN.test(phone);
}

export function buildCatalogUrl(
  slug: string,
  origin = typeof window !== 'undefined' ? window.location.origin : '',
  baseUrl = import.meta.env.BASE_URL
): string {
  const base = baseUrl.replace(/\/$/, '');
  return `${origin}${base}/toko/?s=${encodeURIComponent(slug)}`;
}

export function buildPromoMessage(storeName: string, catalogUrl: string, note?: string | null): string {
  const lines = [
    `*${storeName}*`,
    'Lihat daftar produk & stok terbaru hari ini:',
    catalogUrl,
  ];
  const trimmedNote = note?.trim();
  if (trimmedNote) {
    lines.push('', trimmedNote);
  }
  lines.push('', 'Pesan langsung lewat katalog, otomatis terhubung ke WhatsApp kami.');
  return lines.join('\n');
}

export type CatalogPaymentMethod = 'cash' | 'qris' | 'transfer';

export const CATALOG_PAYMENT_OPTIONS: ReadonlyArray<{ key: CatalogPaymentMethod; label: string }> = [
  { key: 'cash', label: 'Tunai / COD' },
  { key: 'qris', label: 'QRIS' },
  { key: 'transfer', label: 'Transfer / E-Wallet' },
];

const PAYMENT_LABEL: Record<CatalogPaymentMethod, string> = {
  cash: 'Tunai / COD',
  qris: 'QRIS',
  transfer: 'Transfer / E-Wallet',
};

export function paymentMethodLabel(method: CatalogPaymentMethod): string {
  return PAYMENT_LABEL[method];
}

export function sanitizePaymentMethods(raw: unknown): CatalogPaymentMethod[] {
  if (!Array.isArray(raw)) return ['cash'];
  const valid = raw.filter(
    (item): item is CatalogPaymentMethod => item === 'cash' || item === 'qris' || item === 'transfer'
  );
  return [...new Set(valid)];
}

export interface OrderMessageItem {
  name: string;
  price: number;
  qty: number;
}

export interface OrderCustomerInfo {
  name: string;
  phone?: string;
  address?: string;
  note?: string;
  paymentMethod?: CatalogPaymentMethod;
  orderCode?: string;
}

// Kode pendek yang mudah disebut/dicocokkan pembeli & kasir, mis. "#3FA9C2".
export function orderCode(orderId: string): string {
  return `#${orderId.replace(/-/g, '').slice(0, 6).toUpperCase()}`;
}

export function buildOrderWhatsappMessage(
  storeName: string,
  items: readonly OrderMessageItem[],
  customer: OrderCustomerInfo
): string {
  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const lines = [
    customer.orderCode
      ? `Halo *${storeName}*, saya sudah kirim pesanan *${customer.orderCode}* lewat katalog:`
      : `Halo *${storeName}*, saya mau pesan:`,
    ...items.map((item) => `• ${item.qty}x ${item.name} — ${formatRupiah(item.price * item.qty)}`),
    '',
    `*Total: ${formatRupiah(total)}*`,
  ];

  const details: string[] = [];
  if (customer.paymentMethod) details.push(`Pembayaran: ${paymentMethodLabel(customer.paymentMethod)}`);
  if (customer.name.trim()) details.push(`Nama: ${customer.name.trim()}`);
  if (customer.phone?.trim()) details.push(`No. HP: ${customer.phone.trim()}`);
  if (customer.address?.trim()) details.push(`Alamat/Blok: ${customer.address.trim()}`);
  if (customer.note?.trim()) details.push(`Catatan: ${customer.note.trim()}`);
  if (details.length > 0) {
    lines.push('', ...details);
  }

  return lines.join('\n');
}

export function buildWhatsappUrl(whatsapp: string, message: string): string {
  return `https://wa.me/${whatsapp}?text=${encodeURIComponent(message)}`;
}

// Tolak protokol berbahaya seperti javascript:, data:, atau http: sebelum dirender ke <img>/<a href>.
export function safeHttpsUrl(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

// Ambil path objek di dalam bucket publik Supabase Storage dari public URL.
export function extractStoragePath(url: string | null | undefined, bucket = 'product-images'): string | null {
  const safe = safeHttpsUrl(url);
  if (!safe) return null;
  const marker = `/storage/v1/object/public/${bucket}/`;
  const idx = safe.indexOf(marker);
  if (idx === -1) return null;
  const path = safe.slice(idx + marker.length).split(/[?#]/)[0];
  return path ? decodeURIComponent(path) : null;
}
