import { useStore } from '@nanostores/preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { SearchIcon, ShoppingBagIcon } from '@/components/icons';
import Badge from '@/components/ui/Badge';
import Card, { cardClass } from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import SearchInput from '@/components/ui/SearchInput';
import Sheet from '@/components/ui/Sheet';
import { storeOwnerId, type Profile } from '@/features/auth/profile';
import { activeOnlineOrder } from '@/features/orders/onlineOrdersStore';
import { tryAutoReconnect } from '@/features/printer/printer';
import { searchProducts } from '@/features/products/search';
import { useProducts } from '@/features/products/useProducts';
import type { LocalProduct } from '@/lib/db';
import { formatRupiah } from '@/lib/format';
import { useMediaQuery } from '@/lib/useMediaQuery';
import CartPanel from './CartPanel';
import { addToCart, cartItemCount, cartItems, cartTotals, loadCart } from './cartStore';

export default function CashierPage({ profile }: { profile: Profile }) {
  const products = useProducts(storeOwnerId(profile));
  const items = useStore(cartItems);
  const itemCount = useStore(cartItemCount);
  const { total } = useStore(cartTotals);
  const [query, setQuery] = useState('');
  const sideBySide = useMediaQuery('(min-width: 768px)');
  const [cartOpen, setCartOpen] = useState(() => !sideBySide && activeOnlineOrder.get() !== null);

  useEffect(() => {
    void loadCart();
    void tryAutoReconnect();
  }, []);

  const sellable = useMemo(() => products.filter((p) => p.is_active), [products]);
  const results = useMemo(() => searchProducts(sellable, query), [sellable, query]);
  const qtyInCart = new Map(items.map((item) => [item.product_id, item.qty]));

  // Scanner barcode mengetik SKU lalu menekan Enter.
  const addFromSearch = () => {
    const code = query.trim().toLowerCase();
    const match = sellable.find((p) => p.sku?.toLowerCase() === code) ?? (results.length === 1 ? results[0] : null);
    if (!code || !match) return;
    void addToCart(match);
    setQuery('');
  };

  return (
    <div class="grid gap-6 md:grid-cols-[minmax(0,1fr)_22rem] md:items-start">
      <section aria-label="Pilih produk" class={`flex flex-col gap-4 ${itemCount > 0 ? 'pb-20 md:pb-0' : ''}`}>
        <SearchInput
          label="Cari produk"
          placeholder="Cari atau scan SKU"
          value={query}
          onValue={setQuery}
          onEnter={addFromSearch}
        />

        {results.length === 0 ? (
          <Card>
            {sellable.length === 0 ? (
              <EmptyState
                icon={ShoppingBagIcon}
                title="Belum ada produk untuk dijual"
                description={
                  profile.role === 'owner' ? 'Tambahkan lewat menu Produk.' : 'Minta pemilik toko menambahkan produk.'
                }
              />
            ) : (
              <EmptyState icon={SearchIcon} title="Produk tidak ditemukan" description="Coba kata kunci lain." />
            )}
          </Card>
        ) : (
          <ul class="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-4">
            {results.map((product) => (
              <li key={product.id} class="flex">
                <ProductTile product={product} inCart={qtyInCart.get(product.id) ?? 0} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {sideBySide ? (
        <Card class="sticky top-6 max-h-[calc(100dvh-3rem)] overflow-y-auto p-4">
          <h2 class="mb-3 text-base font-semibold">Keranjang</h2>
          <CartPanel profile={profile} />
        </Card>
      ) : (
        <>
          {itemCount > 0 && (
            <button
              type="button"
              onClick={() => setCartOpen(true)}
              class="fixed inset-x-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex min-h-14 items-center justify-between rounded-2xl bg-brand px-4 font-semibold text-white shadow-cta transition active:bg-brand-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/40"
            >
              <span class="flex items-center gap-2 text-sm">
                <ShoppingBagIcon class="size-5" />
                {itemCount} item · Lihat keranjang
              </span>
              <span class="tabular-nums">{formatRupiah(total)}</span>
            </button>
          )}
          <Sheet open={cartOpen} title="Keranjang" onClose={() => setCartOpen(false)}>
            <CartPanel profile={profile} onFinished={() => setCartOpen(false)} />
          </Sheet>
        </>
      )}
    </div>
  );
}

function ProductTile({ product, inCart }: { product: LocalProduct; inCart: number }) {
  const soldOut = product.stock <= 0;

  return (
    <button
      type="button"
      disabled={soldOut || inCart >= product.stock}
      onClick={() => addToCart(product)}
      aria-label={`Tambah ${product.name}, ${formatRupiah(product.price)}${inCart ? `, ${inCart} di keranjang` : ''}`}
      class={`${cardClass} flex w-full flex-col items-start gap-1 p-3 text-left transition hover:shadow-card-hover active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 disabled:cursor-not-allowed disabled:active:scale-100 ${
        inCart ? 'border-accent' : ''
      } ${soldOut ? 'opacity-60' : ''}`}
    >
      <span class="mb-1 flex w-full items-start justify-between gap-2">
        <span class="grid size-10 place-items-center rounded-xl bg-accent-tint text-sm font-bold text-brand">
          {product.name.charAt(0).toUpperCase()}
        </span>
        {inCart > 0 && (
          <span class="grid h-7 min-w-7 place-items-center rounded-full bg-brand px-2 text-xs font-bold text-white">
            {inCart}
          </span>
        )}
      </span>
      <span class="line-clamp-2 text-sm font-medium leading-snug">{product.name}</span>
      <span class="mt-auto pt-1 text-sm font-semibold text-brand">{formatRupiah(product.price)}</span>
      {soldOut ? <Badge>Habis</Badge> : <span class="text-xs text-ink-muted">Stok {product.stock}</span>}
    </button>
  );
}
