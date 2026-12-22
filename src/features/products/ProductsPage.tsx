import { useMemo, useState } from 'preact/hooks';
import { BoxIcon, PlusIcon, SearchIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import FilterChips from '@/components/ui/FilterChips';
import SearchInput from '@/components/ui/SearchInput';
import Sheet from '@/components/ui/Sheet';
import Switch from '@/components/ui/Switch';
import type { LocalProduct } from '@/lib/db';
import { formatRupiah } from '@/lib/format';
import ProductForm from './ProductForm';
import { setProductActive } from './productManagement';
import { searchProducts } from './search';
import { useProducts } from './useProducts';

const LOW_STOCK = 5;

type Filter = 'all' | 'low' | 'inactive';

const FILTERS: Record<Filter, (product: LocalProduct) => boolean> = {
  all: () => true,
  low: (p) => p.is_active && p.stock <= LOW_STOCK,
  inactive: (p) => !p.is_active,
};

export default function ProductsPage({ storeId }: { storeId: string }) {
  const products = useProducts(storeId);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [editing, setEditing] = useState<LocalProduct | 'new' | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => products.filter(FILTERS[filter]), [products, filter]);
  const results = useMemo(() => searchProducts(filtered, query), [filtered, query]);
  const count = (key: Filter) => products.filter(FILTERS[key]).length;

  const toggle = async (product: LocalProduct, active: boolean) => {
    setError(null);
    setTogglingId(product.id);
    const result = await setProductActive(product.id, active);
    setTogglingId(null);
    if (!result.ok) setError(result.error ?? 'Gagal mengubah status produk');
  };

  return (
    <div class="flex flex-col gap-4">
      <div class="flex items-center gap-2">
        <SearchInput label="Cari produk" placeholder="Cari nama atau SKU" value={query} onValue={setQuery} />
        <Button onClick={() => setEditing('new')}>
          <PlusIcon class="size-5" />
          Tambah
        </Button>
      </div>

      <FilterChips
        label="Saring produk"
        value={filter}
        onChange={setFilter}
        options={[
          { key: 'all', label: `Semua (${count('all')})` },
          { key: 'low', label: `Stok menipis (${count('low')})` },
          { key: 'inactive', label: `Nonaktif (${count('inactive')})` },
        ]}
      />

      {error && <Alert tone="error">{error}</Alert>}

      <Card>
        {results.length === 0 ? (
          products.length === 0 ? (
            <EmptyState icon={BoxIcon} title="Belum ada produk" description="Ketuk Tambah untuk membuat yang pertama." />
          ) : (
            <EmptyState icon={SearchIcon} title="Tidak ada produk yang cocok" />
          )
        ) : (
          <ul class="divide-y divide-line">
            {results.map((product) => (
              <li key={product.id} class="flex items-center gap-1 pr-2">
                <button
                  type="button"
                  aria-label={`Edit ${product.name}`}
                  onClick={() => setEditing(product)}
                  class="flex min-w-0 flex-1 items-center justify-between gap-3 rounded-2xl p-4 text-left transition hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25"
                >
                  <span class="flex min-w-0 items-center gap-3">
                    {product.image_url && (
                      <img
                        src={product.image_url}
                        alt=""
                        loading="lazy"
                        class="size-11 shrink-0 rounded-xl object-cover"
                      />
                    )}
                    <span class="min-w-0">
                      <span class="block truncate text-sm font-medium">{product.name}</span>
                      <span class="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                        {product.sku && <span>{product.sku}</span>}
                        <StockBadge stock={product.stock} />
                        {product.show_in_catalog === false && <Badge tone="neutral">Tidak di katalog</Badge>}
                      </span>
                    </span>
                  </span>
                  <span class="shrink-0 text-sm font-semibold tabular-nums">{formatRupiah(product.price)}</span>
                </button>
                <Switch
                  label={`${product.name} dijual`}
                  checked={product.is_active}
                  disabled={togglingId === product.id}
                  onChange={(active) => toggle(product, active)}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Sheet
        open={editing !== null}
        title={editing === 'new' ? 'Tambah Produk' : 'Edit Produk'}
        onClose={() => setEditing(null)}
      >
        <ProductForm
          storeId={storeId}
          product={editing === 'new' ? null : editing}
          onDone={() => setEditing(null)}
        />
      </Sheet>
    </div>
  );
}

function StockBadge({ stock }: { stock: number }) {
  if (stock <= 0) return <Badge tone="danger">Habis</Badge>;
  return <Badge tone={stock <= LOW_STOCK ? 'warning' : 'neutral'}>Stok {stock}</Badge>;
}
