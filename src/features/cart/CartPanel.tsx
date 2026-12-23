import { useStore } from '@nanostores/preact';
import { useRef, useState } from 'preact/hooks';
import { MinusIcon, PlusIcon, ShoppingBagIcon, TrashIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import EmptyState from '@/components/ui/EmptyState';
import type { Profile } from '@/features/auth/profile';
import { paymentMethodLabel } from '@/features/catalog/catalogUtils';
import { activeOnlineOrder, setActiveOnlineOrder } from '@/features/orders/onlineOrdersStore';
import type { CartItem } from '@/lib/db';
import { formatRupiah } from '@/lib/format';
import Adjustments from './Adjustments';
import {
  cartItems,
  cartTotals,
  cashReceived,
  checkout,
  clearCart,
  lastTransaction,
  paymentMethod,
  removeFromCart,
  updateQty,
} from './cartStore';
import CheckoutSuccess from './CheckoutSuccess';
import PaymentSection from './PaymentSection';

interface CartPanelProps {
  profile: Profile;
  onFinished?: () => void;
}

export default function CartPanel({ profile, onFinished }: CartPanelProps) {
  const items = useStore(cartItems);
  const { total } = useStore(cartTotals);
  const method = useStore(paymentMethod);
  const received = useStore(cashReceived);
  const finished = useStore(lastTransaction);
  const linkedOrder = useStore(activeOnlineOrder);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const checkoutInFlight = useRef(false);

  const handleCheckout = async () => {
    // Ref, bukan state: klik kedua bisa datang sebelum render berikutnya menonaktifkan tombol.
    if (checkoutInFlight.current) return;
    checkoutInFlight.current = true;
    setSubmitting(true);
    const result = await checkout(profile);
    setError(result.ok ? null : (result.error ?? 'Checkout gagal'));
    setSubmitting(false);
    checkoutInFlight.current = false;
  };

  if (items.length === 0) {
    return finished ? (
      <CheckoutSuccess
        transaction={finished}
        store={{ name: profile.store_name, address: profile.address }}
        onNew={() => {
          lastTransaction.set(null);
          onFinished?.();
        }}
      />
    ) : (
      <EmptyState icon={ShoppingBagIcon} title="Keranjang masih kosong" description="Ketuk produk untuk menambahkan." />
    );
  }

  const insufficient = method === 'cash' && received !== null && received < total;

  return (
    <div class="flex flex-col gap-4">
      {linkedOrder && (
        <div class="flex flex-col gap-2">
          <div class="flex items-start justify-between gap-2 rounded-xl border border-brand/30 bg-accent-tint px-3 py-2.5 text-xs">
            <div class="min-w-0">
              <p class="font-semibold text-brand">
                Pesanan {linkedOrder.code} · {linkedOrder.customerName}
              </p>
              <p class="text-ink-muted">
                Pilihan pembeli: {paymentMethodLabel(linkedOrder.paymentMethod)}
                {linkedOrder.paymentMethod === 'transfer' && ' (cek bukti transfer dulu)'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveOnlineOrder(null)}
              class="shrink-0 rounded-lg px-2 py-1 font-semibold text-brand hover:bg-surface/60"
            >
              Lepas
            </button>
          </div>
          {linkedOrder.warnings.length > 0 && (
            <Alert tone="warning">
              <ul class="list-disc space-y-0.5 pl-4">
                {linkedOrder.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Alert>
          )}
        </div>
      )}

      <ul class="flex flex-col divide-y divide-line">
        {items.map((item) => (
          <CartRow key={item.product_id} item={item} />
        ))}
      </ul>

      <Adjustments />

      <div class="flex items-center justify-between border-t border-line pt-3">
        <span class="font-semibold">Total</span>
        <span class="text-2xl font-bold tabular-nums">{formatRupiah(total)}</span>
      </div>

      <PaymentSection />

      {error && <Alert tone="error">{error}</Alert>}

      <div class="flex flex-col gap-1">
        <Button size="lg" disabled={submitting || insufficient} onClick={handleCheckout}>
          {submitting ? 'Memproses...' : `Bayar ${formatRupiah(total)}`}
        </Button>
        <Button variant="ghost" size="sm" onClick={() => clearCart()}>
          Kosongkan keranjang
        </Button>
      </div>
    </div>
  );
}

const stepperClass =
  'grid size-11 place-items-center rounded-xl text-tag-gray-fg transition hover:bg-tag-gray-bg focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 disabled:opacity-30';

function CartRow({ item }: { item: CartItem }) {
  return (
    <li class="flex flex-col gap-1 py-2 first:pt-0">
      <div class="flex items-start justify-between gap-3 text-sm">
        <p class="font-medium">{item.name}</p>
        <p class="shrink-0 font-semibold tabular-nums">{formatRupiah(item.price * item.qty)}</p>
      </div>
      <div class="flex items-center justify-between gap-2">
        <p class="text-xs text-ink-muted">{formatRupiah(item.price)} / item</p>
        <div class="flex shrink-0 items-center">
          <button
            type="button"
            onClick={() => updateQty(item.product_id, item.qty - 1)}
            class={stepperClass}
            aria-label={`Kurangi ${item.name}`}
          >
            <MinusIcon class="size-4" />
          </button>
          <span class="min-w-6 text-center text-sm font-semibold tabular-nums">{item.qty}</span>
          <button
            type="button"
            disabled={item.qty >= item.stock}
            onClick={() => updateQty(item.product_id, item.qty + 1)}
            class={stepperClass}
            aria-label={`Tambah jumlah ${item.name}`}
          >
            <PlusIcon class="size-4" />
          </button>
          <button
            type="button"
            onClick={() => removeFromCart(item.product_id)}
            class={`${stepperClass} ml-2 hover:bg-danger-bg hover:text-danger`}
            aria-label={`Hapus ${item.name}`}
          >
            <TrashIcon class="size-4" />
          </button>
        </div>
      </div>
    </li>
  );
}
