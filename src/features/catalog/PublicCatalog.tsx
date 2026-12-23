import { useEffect, useMemo, useState } from 'preact/hooks';
import { BrandLogo, BrandMark } from '@/components/BrandLogo';
import {
  BoxIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  ImageIcon,
  MinusIcon,
  PlusIcon,
  SearchIcon,
  ShoppingBagIcon,
  StoreIcon,
  TrashIcon,
} from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import SearchInput from '@/components/ui/SearchInput';
import Sheet from '@/components/ui/Sheet';
import Spinner from '@/components/ui/Spinner';
import TextField, { inputClass } from '@/components/ui/TextField';
import { describeError } from '@/lib/errors';
import { formatRupiah } from '@/lib/format';
import {
  buildOrderWhatsappMessage,
  buildWhatsappUrl,
  isValidWhatsapp,
  normalizeWhatsapp,
  orderCode,
  paymentMethodLabel,
  type CatalogPaymentMethod,
} from './catalogUtils';
import {
  fetchPublicCatalog,
  submitOnlineOrder,
  type PublicCatalog,
  type PublicProduct,
  type StockStatus,
} from './publicCatalogApi';

type CartMap = Record<string, number>;

const CUSTOMER_STORAGE_KEY = 'sahma-catalog-customer';

function cartKey(slug: string): string {
  return `sahma-catalog-cart:${slug}`;
}

function readCart(slug: string): CartMap {
  try {
    const raw = JSON.parse(localStorage.getItem(cartKey(slug)) ?? '{}');
    if (!raw || typeof raw !== 'object') return {};
    const clean: CartMap = {};
    for (const [id, qty] of Object.entries(raw)) {
      if (typeof qty === 'number' && Number.isInteger(qty) && qty > 0) clean[id] = qty;
    }
    return clean;
  } catch {
    return {};
  }
}

interface SavedCustomer {
  name: string;
  phone: string;
  address: string;
}

function readCustomer(): SavedCustomer {
  try {
    const raw = JSON.parse(localStorage.getItem(CUSTOMER_STORAGE_KEY) ?? '{}');
    return {
      name: typeof raw?.name === 'string' ? raw.name : '',
      phone: typeof raw?.phone === 'string' ? raw.phone : '',
      address: typeof raw?.address === 'string' ? raw.address : '',
    };
  } catch {
    return { name: '', phone: '', address: '' };
  }
}

interface SubmittedOrderView {
  code: string;
  total: number;
  paymentMethod?: CatalogPaymentMethod;
  whatsappMessage: string;
}

export default function PublicCatalog() {
  const slug = useMemo(() => new URLSearchParams(window.location.search).get('s')?.trim().toLowerCase() ?? '', []);
  const [status, setStatus] = useState<'loading' | 'ready' | 'not_found' | 'error'>(slug ? 'loading' : 'not_found');
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<CartMap>(() => (slug ? readCart(slug) : {}));
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const initialCustomer = useMemo(readCustomer, []);
  const [customerName, setCustomerName] = useState(initialCustomer.name);
  const [customerPhone, setCustomerPhone] = useState(initialCustomer.phone);
  const [customerAddress, setCustomerAddress] = useState(initialCustomer.address);
  const [customerNote, setCustomerNote] = useState('');
  const [selectedPayment, setSelectedPayment] = useState<CatalogPaymentMethod | undefined>(undefined);
  const [copiedOrder, setCopiedOrder] = useState(false);
  const [copiedTransfer, setCopiedTransfer] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedOrderView | null>(null);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setStatus('loading');
    fetchPublicCatalog(slug)
      .then((result) => {
        if (!active) return;
        if (!result) {
          setStatus('not_found');
          return;
        }
        setCatalog(result);
        setSelectedPayment(result.store.payment_methods[0]);
        setStatus('ready');
        document.title = `${result.store.name} — Katalog Sahma.id`;

        // Bersihkan item di keranjang lokal yang sudah tidak tersedia atau stok habis.
        const availableIds = new Set(result.products.filter((p) => p.stock_status !== 'out').map((p) => p.id));
        setCart((prev) => {
          const next: CartMap = {};
          for (const [id, qty] of Object.entries(prev)) {
            if (availableIds.has(id) && qty > 0) next[id] = qty;
          }
          return next;
        });
      })
      .catch((err) => {
        if (!active) return;
        setError(describeError(err, 'Gagal memuat katalog toko.'));
        setStatus('error');
      });
    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!slug) return;
    try {
      localStorage.setItem(cartKey(slug), JSON.stringify(cart));
    } catch {
      // Abaikan jika storage penuh/mode privat.
    }
  }, [slug, cart]);

  const setQty = (productId: string, qty: number) => {
    setCart((prev) => {
      if (qty <= 0) {
        const { [productId]: _, ...rest } = prev;
        return rest;
      }
      return { ...prev, [productId]: Math.min(99, qty) };
    });
  };

  const filteredProducts = useMemo(() => {
    if (!catalog) return [];
    const q = query.trim().toLowerCase();
    if (!q) return catalog.products;
    return catalog.products.filter(
      (p) => p.name.toLowerCase().includes(q) || (p.description?.toLowerCase().includes(q) ?? false)
    );
  }, [catalog, query]);

  const cartItems = useMemo(() => {
    if (!catalog) return [];
    const byId = new Map(catalog.products.map((p) => [p.id, p]));
    return Object.entries(cart)
      .map(([id, qty]) => {
        const product = byId.get(id);
        return product ? { product, qty } : null;
      })
      .filter((entry): entry is { product: PublicProduct; qty: number } => entry !== null);
  }, [catalog, cart]);

  const totalQty = cartItems.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = cartItems.reduce((sum, item) => sum + item.product.price * item.qty, 0);

  const persistCustomer = () => {
    try {
      localStorage.setItem(
        CUSTOMER_STORAGE_KEY,
        JSON.stringify({ name: customerName.trim(), phone: customerPhone.trim(), address: customerAddress.trim() })
      );
    } catch {
      // Abaikan jika storage tidak tersedia.
    }
  };

  const buildOrderMessage = (
    code?: string,
    overrideItems?: ReadonlyArray<{ name: string; price: number; qty: number }>
  ) => {
    if (!catalog) return '';
    const messageItems =
      overrideItems && overrideItems.length > 0
        ? overrideItems
        : cartItems.map(({ product, qty }) => ({ name: product.name, price: product.price, qty }));
    return buildOrderWhatsappMessage(catalog.store.name, messageItems, {
      name: customerName,
      phone: customerPhone,
      address: customerAddress,
      note: customerNote,
      paymentMethod: selectedPayment,
      orderCode: code,
    });
  };

  const sendToWhatsapp = () => {
    if (!catalog?.store.whatsapp || cartItems.length === 0) return;
    persistCustomer();
    const url = buildWhatsappUrl(catalog.store.whatsapp, buildOrderMessage());
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const submitOrder = async (e: Event) => {
    e.preventDefault();
    if (!catalog || cartItems.length === 0 || submitting) return;
    setSubmitError(null);

    const phone = normalizeWhatsapp(customerPhone);
    if (!customerName.trim()) {
      setSubmitError('Nama pemesan wajib diisi.');
      return;
    }
    if (!isValidWhatsapp(phone)) {
      setSubmitError('Nomor WhatsApp tidak valid. Contoh: 0812 3456 7890.');
      return;
    }

    persistCustomer();
    setSubmitting(true);
    try {
      const result = await submitOnlineOrder(
        catalog.store.slug,
        {
          name: customerName.trim(),
          phone,
          address: customerAddress.trim() || undefined,
          note: customerNote.trim() || undefined,
          payment_method: selectedPayment,
        },
        cartItems.map(({ product, qty }) => ({ product_id: product.id, qty }))
      );
      const code = orderCode(result.id);
      setSubmitted({
        code,
        total: result.total,
        paymentMethod: selectedPayment,
        whatsappMessage: buildOrderMessage(code, result.items),
      });
      setCart({});
      setCustomerNote('');
    } catch (err) {
      setSubmitError(describeError(err, 'Pesanan gagal dikirim. Coba lagi.'));
    } finally {
      setSubmitting(false);
    }
  };

  const closeSheet = () => {
    setCheckoutOpen(false);
    setSubmitted(null);
    setSubmitError(null);
  };

  const copyOrderMessage = async () => {
    if (!catalog || cartItems.length === 0) return;
    persistCustomer();
    try {
      await navigator.clipboard.writeText(buildOrderMessage());
      setCopiedOrder(true);
      setTimeout(() => setCopiedOrder(false), 2000);
    } catch {
      // Browser tidak mengizinkan clipboard otomatis.
    }
  };

  const copyTransferInfo = async () => {
    if (!catalog?.store.transfer_info) return;
    try {
      await navigator.clipboard.writeText(catalog.store.transfer_info);
      setCopiedTransfer(true);
      setTimeout(() => setCopiedTransfer(false), 2000);
    } catch {
      // Browser tidak mengizinkan clipboard otomatis.
    }
  };

  if (status === 'loading') {
    return (
      <div class="grid min-h-dvh place-items-center bg-page p-6">
        <div class="flex flex-col items-center gap-3 text-sm text-ink-muted">
          <Spinner />
          <span>Memuat katalog toko...</span>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div class="flex min-h-dvh items-center justify-center bg-page p-4">
        <Card class="w-full max-w-sm space-y-4 p-6 text-center">
          <div class="flex justify-center">
            <BrandLogo />
          </div>
          <Alert tone="error">{error ?? 'Gagal memuat katalog toko.'}</Alert>
          <Button onClick={() => window.location.reload()} class="w-full">
            Coba Lagi
          </Button>
        </Card>
      </div>
    );
  }

  if (status === 'not_found' || !catalog) {
    return (
      <div class="flex min-h-dvh items-center justify-center bg-page p-4">
        <Card class="w-full max-w-sm space-y-4 p-6 text-center">
          <div class="flex justify-center">
            <BrandLogo />
          </div>
          <EmptyState
            icon={StoreIcon}
            title="Katalog tidak ditemukan"
            description={
              slug
                ? 'Link toko salah atau katalog sedang dinonaktifkan oleh pemilik toko.'
                : 'Buka tautan katalog yang dibagikan oleh toko.'
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div class="min-h-dvh bg-page pb-[calc(6.5rem+env(safe-area-inset-bottom))]">
      {/* Header Toko */}
      <header class="bg-linear-to-b from-brand to-brand-strong text-white">
        <div class="mx-auto max-w-3xl px-4 pb-6 pt-[calc(1.25rem+env(safe-area-inset-top))]">
          <div class="flex items-start gap-3.5">
            <BrandMark variant="inverse" class="size-12 shrink-0" />
            <div class="min-w-0 flex-1">
              <h1 class="text-xl font-bold leading-tight">{catalog.store.name}</h1>
              {catalog.store.address && <p class="mt-1 text-xs text-white/85">{catalog.store.address}</p>}
            </div>
          </div>
          {catalog.store.note && (
            <div class="mt-4 rounded-xl bg-white/15 px-3.5 py-2.5 text-xs leading-relaxed text-white">
              {catalog.store.note}
            </div>
          )}
          {catalog.store.payment_methods.length > 0 && (
            <div class="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
              <span class="text-white/80">Pembayaran:</span>
              {catalog.store.payment_methods.map((method) => (
                <span key={method} class="rounded-full bg-white/20 px-2.5 py-0.5 font-medium text-white">
                  {paymentMethodLabel(method)}
                </span>
              ))}
            </div>
          )}
        </div>
      </header>

      {/* Daftar Produk */}
      <main class="mx-auto max-w-3xl space-y-4 px-4 pt-4">
        {catalog.products.length > 0 && (
          <SearchInput
            label="Cari produk"
            placeholder="Cari menu atau produk..."
            value={query}
            onValue={setQuery}
          />
        )}

        {!catalog.store.whatsapp && (
          <Alert tone="warning">Nomor WhatsApp toko belum diatur. Pesanan bisa disalin untuk dikirim manual.</Alert>
        )}

        {filteredProducts.length === 0 ? (
          <Card>
            {catalog.products.length === 0 ? (
              <EmptyState icon={BoxIcon} title="Belum ada produk di katalog" description="Silakan cek kembali nanti." />
            ) : (
              <EmptyState icon={SearchIcon} title="Produk tidak ditemukan" description="Coba kata kunci lain." />
            )}
          </Card>
        ) : (
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                qty={cart[product.id] ?? 0}
                onChangeQty={(qty) => setQty(product.id, qty)}
              />
            ))}
          </div>
        )}

        <footer class="pt-4 text-center text-xs text-ink-subtle">
          Katalog didukung oleh <span class="font-semibold text-ink-muted">Sahma.id</span>
        </footer>
      </main>

      {/* Bar Keranjang Bawah */}
      {totalQty > 0 && (
        <div class="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface/95 px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))] pt-3 backdrop-blur">
          <div class="mx-auto flex max-w-3xl items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-xs text-ink-muted">{totalQty} item dipilih</p>
              <p class="truncate text-base font-bold tabular-nums text-ink">{formatRupiah(totalAmount)}</p>
            </div>
            <Button size="lg" onClick={() => setCheckoutOpen(true)}>
              <ShoppingBagIcon class="size-5" />
              Lihat Pesanan
            </Button>
          </div>
        </div>
      )}

      {/* Sheet Konfirmasi & Kirim ke WhatsApp */}
      <Sheet
        open={checkoutOpen}
        title={submitted ? 'Pesanan Terkirim' : 'Ringkasan Pesanan'}
        onClose={closeSheet}
      >
        {submitted ? (
          <div class="flex flex-col items-center gap-4 text-center">
            <div class="grid size-14 place-items-center rounded-full bg-accent-tint text-brand">
              <CheckIcon class="size-7" />
            </div>
            <div class="space-y-1">
              <p class="text-sm text-ink-muted">Kode pesanan Anda</p>
              <p class="text-2xl font-bold tracking-wider text-ink">{submitted.code}</p>
              <p class="text-sm tabular-nums text-ink-muted">
                Total <span class="font-semibold text-ink">{formatRupiah(submitted.total)}</span>
                {submitted.paymentMethod && <> · {paymentMethodLabel(submitted.paymentMethod)}</>}
              </p>
            </div>
            <p class="text-sm leading-relaxed text-ink-muted">
              Pesanan sudah masuk ke kasir {catalog.store.name}.
              {submitted.paymentMethod === 'qris' || submitted.paymentMethod === 'transfer'
                ? ' Kirim bukti pembayaran lewat WhatsApp agar segera diproses.'
                : ' Konfirmasi lewat WhatsApp agar penjual lebih cepat memprosesnya.'}
            </p>
            <div class="flex w-full flex-col gap-2">
              {catalog.store.whatsapp && (
                <Button
                  size="lg"
                  class="w-full"
                  onClick={() =>
                    window.open(
                      buildWhatsappUrl(catalog.store.whatsapp!, submitted.whatsappMessage),
                      '_blank',
                      'noopener,noreferrer'
                    )
                  }
                >
                  <ExternalLinkIcon class="size-4" />
                  Konfirmasi via WhatsApp
                </Button>
              )}
              <Button variant="outline" class="w-full" onClick={closeSheet}>
                Selesai
              </Button>
            </div>
          </div>
        ) : cartItems.length === 0 ? (
          <EmptyState icon={ShoppingBagIcon} title="Keranjang kosong" description="Pilih produk terlebih dahulu." />
        ) : (
          <form class="flex flex-col gap-4" onSubmit={submitOrder}>
            <ul class="divide-y divide-line rounded-xl border border-line bg-surface-alt">
              {cartItems.map(({ product, qty }) => (
                <li key={product.id} class="flex items-center justify-between gap-3 p-3">
                  <div class="min-w-0 flex-1">
                    <p class="truncate text-sm font-medium text-ink">{product.name}</p>
                    <p class="text-xs tabular-nums text-ink-muted">
                      {formatRupiah(product.price)} × {qty} ={' '}
                      <span class="font-semibold text-ink">{formatRupiah(product.price * qty)}</span>
                    </p>
                  </div>
                  <div class="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Kurangi ${product.name}`}
                      onClick={() => setQty(product.id, qty - 1)}
                      class="grid size-9 place-items-center rounded-lg border border-line bg-surface text-tag-gray-fg transition hover:bg-tag-gray-bg"
                    >
                      {qty === 1 ? <TrashIcon class="size-4 text-danger" /> : <MinusIcon class="size-4" />}
                    </button>
                    <span class="w-7 text-center text-sm font-semibold tabular-nums">{qty}</span>
                    <button
                      type="button"
                      aria-label={`Tambah ${product.name}`}
                      onClick={() => setQty(product.id, qty + 1)}
                      class="grid size-9 place-items-center rounded-lg border border-line bg-surface text-brand transition hover:bg-accent-tint"
                    >
                      <PlusIcon class="size-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>

            <div class="flex items-center justify-between rounded-xl bg-accent-tint px-4 py-3">
              <span class="text-sm font-medium text-brand">Total pesanan</span>
              <span class="text-lg font-bold tabular-nums text-brand">{formatRupiah(totalAmount)}</span>
            </div>

            {catalog.store.payment_methods.length > 0 && (
              <div class="flex flex-col gap-2.5">
                <span class="text-xs font-medium text-tag-gray-fg">Metode pembayaran</span>
                <div class="flex flex-wrap gap-2" role="radiogroup" aria-label="Metode pembayaran">
                  {catalog.store.payment_methods.map((method) => {
                    const active = selectedPayment === method;
                    return (
                      <button
                        key={method}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setSelectedPayment(method)}
                        class={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 ${
                          active
                            ? 'border-brand bg-accent-tint text-brand'
                            : 'border-line bg-surface text-tag-gray-fg hover:bg-surface-alt'
                        }`}
                      >
                        {active && <CheckIcon class="size-4" />}
                        {paymentMethodLabel(method)}
                      </button>
                    );
                  })}
                </div>

                {selectedPayment === 'qris' && (
                  <div class="rounded-xl border border-line bg-surface-alt p-3.5 text-center">
                    {catalog.store.qris_url ? (
                      <div class="flex flex-col items-center gap-2.5">
                        <img
                          src={catalog.store.qris_url}
                          alt={`QRIS ${catalog.store.name}`}
                          class="max-h-64 w-auto rounded-xl border border-line bg-surface p-2 object-contain"
                        />
                        <p class="text-xs text-ink-muted">Scan atau simpan QRIS, lalu kirim bukti bayar di WhatsApp.</p>
                        <a
                          href={catalog.store.qris_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          class="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-tag-gray-fg transition hover:bg-tag-gray-bg"
                        >
                          <ExternalLinkIcon class="size-3.5" />
                          Buka Gambar QRIS
                        </a>
                      </div>
                    ) : (
                      <p class="text-xs text-ink-muted">Kode QRIS akan dikirimkan penjual lewat WhatsApp.</p>
                    )}
                  </div>
                )}

                {selectedPayment === 'transfer' && (
                  <div class="rounded-xl border border-line bg-surface-alt p-3.5">
                    {catalog.store.transfer_info ? (
                      <div class="flex flex-col gap-2.5">
                        <p class="whitespace-pre-line text-sm font-medium text-ink">{catalog.store.transfer_info}</p>
                        <div class="flex flex-wrap items-center justify-between gap-2">
                          <span class="text-xs text-ink-muted">Kirim bukti transfer di WhatsApp setelah memesan.</span>
                          <Button variant="outline" size="sm" onClick={copyTransferInfo}>
                            {copiedTransfer ? <CheckIcon class="size-4" /> : <CopyIcon class="size-4" />}
                            {copiedTransfer ? 'Tersalin' : 'Salin Rekening'}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p class="text-xs text-ink-muted">Nomor rekening akan dikirimkan penjual lewat WhatsApp.</p>
                    )}
                  </div>
                )}
              </div>
            )}

            <TextField
              label="Nama pemesan"
              required
              value={customerName}
              onValue={setCustomerName}
              placeholder="mis. Ibu Rina"
              maxLength={80}
            />
            <TextField
              label="Nomor WhatsApp"
              required
              type="tel"
              inputMode="tel"
              value={customerPhone}
              onValue={setCustomerPhone}
              placeholder="mis. 0812 3456 7890"
            />
            <TextField
              label="Blok / alamat rumah"
              value={customerAddress}
              onValue={setCustomerAddress}
              placeholder="mis. Blok C2 No. 15"
            />
            <label class="flex flex-col gap-1.5">
              <span class="text-xs font-medium text-tag-gray-fg">Catatan (opsional)</span>
              <textarea
                rows={2}
                maxLength={240}
                value={customerNote}
                onInput={(e) => setCustomerNote(e.currentTarget.value)}
                placeholder="mis. tanpa sambal, antar jam 11"
                class={`${inputClass} resize-none`}
              />
            </label>

            {submitError && <Alert tone="error">{submitError}</Alert>}

            <div class="flex flex-col gap-2">
              <Button type="submit" size="lg" class="w-full" disabled={submitting}>
                <ShoppingBagIcon class="size-5" />
                {submitting ? 'Mengirim...' : 'Kirim Pesanan'}
              </Button>
              {submitError && catalog.store.whatsapp && (
                <Button variant="secondary" size="md" class="w-full" onClick={sendToWhatsapp}>
                  <ExternalLinkIcon class="size-4" />
                  Pesan via WhatsApp saja
                </Button>
              )}
              <Button variant="outline" size="md" class="w-full" onClick={copyOrderMessage}>
                {copiedOrder ? <CheckIcon class="size-4" /> : <CopyIcon class="size-4" />}
                {copiedOrder ? 'Teks Pesanan Tersalin' : 'Salin Teks Pesanan'}
              </Button>
            </div>
          </form>
        )}
      </Sheet>
    </div>
  );
}

function ProductCard({
  product,
  qty,
  onChangeQty,
}: {
  product: PublicProduct;
  qty: number;
  onChangeQty: (qty: number) => void;
}) {
  const isOut = product.stock_status === 'out';

  return (
    <Card class={`flex gap-3 p-3 ${isOut ? 'opacity-65' : ''}`}>
      {product.image_url ? (
        <img
          src={product.image_url}
          alt={product.name}
          loading="lazy"
          class="size-24 shrink-0 rounded-xl object-cover"
        />
      ) : (
        <div class="grid size-24 shrink-0 place-items-center rounded-xl bg-surface-alt text-ink-subtle">
          <ImageIcon class="size-7" />
        </div>
      )}

      <div class="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-start justify-between gap-2">
            <h2 class="line-clamp-2 text-sm font-semibold leading-snug text-ink">{product.name}</h2>
          </div>
          {product.description && <p class="mt-1 line-clamp-2 text-xs text-ink-muted">{product.description}</p>}
          <div class="mt-1.5 flex items-center gap-2">
            <StockStatusBadge status={product.stock_status} />
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-1">
          <span class="text-sm font-bold tabular-nums text-brand">{formatRupiah(product.price)}</span>

          {isOut ? (
            <span class="text-xs font-medium text-ink-muted">Stok habis</span>
          ) : qty === 0 ? (
            <Button size="sm" variant="secondary" onClick={() => onChangeQty(1)}>
              <PlusIcon class="size-4" />
              Tambah
            </Button>
          ) : (
            <div class="flex items-center gap-1">
              <button
                type="button"
                aria-label={`Kurangi ${product.name}`}
                onClick={() => onChangeQty(qty - 1)}
                class="grid size-10 place-items-center rounded-xl border border-line bg-surface text-tag-gray-fg transition hover:bg-surface-alt"
              >
                <MinusIcon class="size-4" />
              </button>
              <span class="w-7 text-center text-sm font-semibold tabular-nums">{qty}</span>
              <button
                type="button"
                aria-label={`Tambah ${product.name}`}
                onClick={() => onChangeQty(qty + 1)}
                class="grid size-10 place-items-center rounded-xl bg-brand text-white transition hover:bg-brand-strong"
              >
                <PlusIcon class="size-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

function StockStatusBadge({ status }: { status: StockStatus }) {
  if (status === 'out') return <Badge tone="danger">Habis</Badge>;
  if (status === 'low') return <Badge tone="warning">Sisa sedikit</Badge>;
  return <Badge tone="brand">Tersedia</Badge>;
}
