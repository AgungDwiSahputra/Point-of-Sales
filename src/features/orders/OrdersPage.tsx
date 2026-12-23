import { useStore } from '@nanostores/preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { CheckIcon, ExternalLinkIcon, ReceiptIcon, ShoppingBagIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import FilterChips from '@/components/ui/FilterChips';
import Spinner from '@/components/ui/Spinner';
import { cartItemCount } from '@/features/cart/cartStore';
import {
  buildWhatsappUrl,
  orderCode,
  paymentMethodLabel,
} from '@/features/catalog/catalogUtils';
import { formatDateTime, formatRupiah } from '@/lib/format';
import {
  activeOnlineOrder,
  changeOnlineOrderStatus,
  onlineOrders,
  onlineOrdersError,
  onlineOrdersLoading,
  refreshOnlineOrders,
} from './onlineOrdersStore';
import {
  buildSellerWhatsappMessage,
  type OnlineOrder,
  type OnlineOrderStatus,
  type OrderWhatsappKind,
} from './ordersApi';

interface OrdersPageProps {
  storeId: string;
  storeName: string;
  onProcessOrder: (order: OnlineOrder) => Promise<string | null>;
}

const STATUS_ORDER: readonly OnlineOrderStatus[] = ['new', 'processing', 'ready', 'done', 'cancelled'];

const STATUS_META: Record<
  OnlineOrderStatus,
  { label: string; tone: 'warning' | 'info' | 'brand' | 'neutral'; emptyTitle: string; emptyDesc: string }
> = {
  new: {
    label: 'Baru',
    tone: 'warning',
    emptyTitle: 'Belum ada pesanan baru',
    emptyDesc: 'Pesanan dari katalog online akan muncul otomatis di sini saat perangkat online.',
  },
  processing: {
    label: 'Diproses',
    tone: 'info',
    emptyTitle: 'Tidak ada pesanan yang sedang diproses',
    emptyDesc: 'Pilih "Proses ke Kasir" pada pesanan baru untuk mulai menyiapkan transaksi.',
  },
  ready: {
    label: 'Siap Diantar',
    tone: 'brand',
    emptyTitle: 'Tidak ada pesanan siap diantar',
    emptyDesc: 'Tandai pesanan sebagai "Siap Diantar" saat sudah dikemas dan siap dikirim ke pembeli.',
  },
  done: {
    label: 'Selesai',
    tone: 'brand',
    emptyTitle: 'Belum ada pesanan selesai',
    emptyDesc: 'Pesanan yang sudah dibayar di kasir atau ditandai selesai akan tampil di sini.',
  },
  cancelled: {
    label: 'Batal',
    tone: 'neutral',
    emptyTitle: 'Tidak ada pesanan batal',
    emptyDesc: 'Pesanan yang dibatalkan akan tampil di tab ini.',
  },
};

function whatsappActionFor(status: OnlineOrderStatus): { label: string; kind: OrderWhatsappKind } {
  if (status === 'ready') return { label: 'WA Siap Diantar', kind: 'ready' };
  if (status === 'done') return { label: 'WA Pesanan Selesai', kind: 'done' };
  if (status === 'cancelled') return { label: 'Hubungi via WA', kind: 'accepted' };
  return { label: 'WA Konfirmasi', kind: 'accepted' };
}

export default function OrdersPage({ storeId, storeName, onProcessOrder }: OrdersPageProps) {
  const orders = useStore(onlineOrders);
  const loading = useStore(onlineOrdersLoading);
  const loadError = useStore(onlineOrdersError);
  const currentCartQty = useStore(cartItemCount);
  const linkedOrder = useStore(activeOnlineOrder);

  const [tab, setTab] = useState<OnlineOrderStatus>('new');
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmProcessId, setConfirmProcessId] = useState<string | null>(null);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const syncOnline = () => setOnline(navigator.onLine);
    window.addEventListener('online', syncOnline);
    window.addEventListener('offline', syncOnline);
    return () => {
      window.removeEventListener('online', syncOnline);
      window.removeEventListener('offline', syncOnline);
    };
  }, []);

  const counts = useMemo(() => {
    const map: Record<OnlineOrderStatus, number> = { new: 0, processing: 0, ready: 0, done: 0, cancelled: 0 };
    for (const order of orders) map[order.status] += 1;
    return map;
  }, [orders]);

  const filterOptions = useMemo(
    () =>
      STATUS_ORDER.map((status) => {
        const count = counts[status];
        const showCount = (status === 'new' || status === 'processing' || status === 'ready') && count > 0;
        return {
          key: status,
          label: showCount ? `${STATUS_META[status].label} (${count})` : STATUS_META[status].label,
        };
      }),
    [counts]
  );

  const visibleOrders = useMemo(() => orders.filter((order) => order.status === tab), [orders, tab]);

  const handleRefresh = async () => {
    setRefreshing(true);
    setActionError(null);
    await refreshOnlineOrders(storeId, { silent: true });
    setRefreshing(false);
  };

  const processPromptFor = (order: OnlineOrder): string | null => {
    const hasOtherCart = currentCartQty > 0 && linkedOrder?.id !== order.id;
    const alreadyInProgress = order.status === 'processing' || order.status === 'ready';
    if (hasOtherCart && alreadyInProgress) {
      return `Keranjang kasir masih berisi ${currentCartQty} item dan pesanan ini sudah diproses. Ganti isi keranjang?`;
    }
    if (hasOtherCart) {
      return `Keranjang kasir masih berisi ${currentCartQty} item. Ganti keranjang dengan pesanan ini?`;
    }
    if (alreadyInProgress) {
      return 'Pesanan ini sudah diproses (pastikan belum dibayar di perangkat lain). Muat ke keranjang kasir?';
    }
    return null;
  };

  const executeProcess = async (order: OnlineOrder) => {
    setConfirmProcessId(null);
    setBusyId(order.id);
    setActionError(null);
    const err = await onProcessOrder(order);
    if (err) setActionError(err);
    setBusyId(null);
  };

  const handleProcessClick = (order: OnlineOrder) => {
    if (processPromptFor(order)) {
      setConfirmCancelId(null);
      setConfirmProcessId(order.id);
      return;
    }
    void executeProcess(order);
  };

  const handleStatusChange = async (orderId: string, nextStatus: OnlineOrderStatus) => {
    setBusyId(orderId);
    setActionError(null);
    const res = await changeOnlineOrderStatus(orderId, nextStatus);
    if (!res.ok) setActionError(res.error ?? 'Gagal mengubah status pesanan.');
    setConfirmCancelId(null);
    setConfirmProcessId(null);
    setBusyId(null);
  };

  return (
    <div class="flex flex-col gap-4">
      {!online && (
        <Alert tone="warning">
          Daftar pesanan online membutuhkan koneksi internet. Pesanan baru akan tampil saat perangkat kembali online.
        </Alert>
      )}

      <div class="flex flex-wrap items-center justify-between gap-2">
        <FilterChips label="Filter status pesanan" options={filterOptions} value={tab} onChange={setTab} />
        <Button variant="outline" size="sm" disabled={!online || refreshing} onClick={handleRefresh}>
          {refreshing ? 'Memuat...' : 'Muat ulang'}
        </Button>
      </div>

      {loadError && <Alert tone="error">{loadError}</Alert>}
      {actionError && <Alert tone="error">{actionError}</Alert>}

      {loading && orders.length === 0 ? (
        <Card>
          <Spinner label="Memuat pesanan..." />
        </Card>
      ) : visibleOrders.length === 0 ? (
        <Card>
          <EmptyState
            icon={ReceiptIcon}
            title={STATUS_META[tab].emptyTitle}
            description={STATUS_META[tab].emptyDesc}
          />
        </Card>
      ) : (
        <ul class="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {visibleOrders.map((order) => (
            <li key={order.id}>
              <OrderCard
                order={order}
                storeName={storeName}
                busy={busyId === order.id}
                processPrompt={confirmProcessId === order.id ? processPromptFor(order) : null}
                confirmingCancel={confirmCancelId === order.id}
                onProcess={() => handleProcessClick(order)}
                onAbortProcess={() => setConfirmProcessId(null)}
                onConfirmProcess={() => void executeProcess(order)}
                onMarkReady={() => handleStatusChange(order.id, 'ready')}
                onMarkDone={() => handleStatusChange(order.id, 'done')}
                onAskCancel={() => {
                  setConfirmProcessId(null);
                  setConfirmCancelId(order.id);
                }}
                onAbortCancel={() => setConfirmCancelId(null)}
                onConfirmCancel={() => handleStatusChange(order.id, 'cancelled')}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface OrderCardProps {
  order: OnlineOrder;
  storeName: string;
  busy: boolean;
  processPrompt: string | null;
  confirmingCancel: boolean;
  onProcess: () => void;
  onAbortProcess: () => void;
  onConfirmProcess: () => void;
  onMarkReady: () => void;
  onMarkDone: () => void;
  onAskCancel: () => void;
  onAbortCancel: () => void;
  onConfirmCancel: () => void;
}

function OrderCard({
  order,
  storeName,
  busy,
  processPrompt,
  confirmingCancel,
  onProcess,
  onAbortProcess,
  onConfirmProcess,
  onMarkReady,
  onMarkDone,
  onAskCancel,
  onAbortCancel,
  onConfirmCancel,
}: OrderCardProps) {
  const code = orderCode(order.id);
  const meta = STATUS_META[order.status];
  const isOpen = order.status === 'new' || order.status === 'processing' || order.status === 'ready';
  const waAction = whatsappActionFor(order.status);
  const waUrl = buildWhatsappUrl(
    order.customer_phone,
    buildSellerWhatsappMessage(storeName, order, waAction.kind)
  );

  return (
    <Card class="flex flex-col gap-3 p-4">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex items-center gap-2">
            <span class="text-sm font-bold tracking-wide text-ink">{code}</span>
            <Badge tone={meta.tone}>{meta.label}</Badge>
            <Badge tone="neutral">{paymentMethodLabel(order.payment_method)}</Badge>
          </div>
          <p class="mt-1 text-xs text-ink-muted">{formatDateTime(order.created_at)}</p>
        </div>
        <p class="text-base font-bold tabular-nums text-brand">{formatRupiah(order.total_amount)}</p>
      </div>

      <div class="rounded-xl border border-line bg-surface-alt px-3 py-2.5 text-sm">
        <p class="font-semibold text-ink">{order.customer_name}</p>
        <p class="text-xs text-ink-muted">{order.customer_phone}</p>
        {order.customer_address && <p class="mt-1 text-xs text-ink">{order.customer_address}</p>}
        {order.note && <p class="mt-1 text-xs italic text-ink-muted">Catatan: {order.note}</p>}
      </div>

      <ul class="divide-y divide-line text-sm">
        {order.items.map((item) => (
          <li key={`${order.id}-${item.product_id}`} class="flex items-center justify-between gap-2 py-1.5">
            <span class="min-w-0 truncate text-ink">
              <span class="font-semibold tabular-nums">{item.qty}×</span> {item.name}
            </span>
            <span class="shrink-0 tabular-nums text-ink-muted">{formatRupiah(item.price * item.qty)}</span>
          </li>
        ))}
      </ul>

      {order.status === 'done' && order.transaction_id && (
        <p class="text-xs text-brand">Sudah tercatat sebagai transaksi kasir.</p>
      )}

      {processPrompt && (
        <div class="flex flex-col gap-2 rounded-xl border border-warning-line bg-warning-bg px-3 py-2.5">
          <p class="text-xs font-medium text-warning">{processPrompt}</p>
          <div class="flex justify-end gap-1.5">
            <Button variant="ghost" size="sm" disabled={busy} onClick={onAbortProcess}>
              Batal
            </Button>
            <Button size="sm" disabled={busy} onClick={onConfirmProcess}>
              Ya, Muat ke Kasir
            </Button>
          </div>
        </div>
      )}

      <div class="flex flex-wrap gap-2 pt-1">
        {isOpen && (
          <Button size="sm" disabled={busy} onClick={onProcess} class="flex-1">
            <ShoppingBagIcon class="size-4" />
            {busy ? 'Memuat...' : 'Proses ke Kasir'}
          </Button>
        )}

        {(order.status === 'new' || order.status === 'processing') && (
          <Button variant="secondary" size="sm" disabled={busy} onClick={onMarkReady}>
            Siap Diantar
          </Button>
        )}

        {(order.status === 'processing' || order.status === 'ready') && (
          <Button variant="secondary" size="sm" disabled={busy} onClick={onMarkDone}>
            <CheckIcon class="size-4" />
            Tandai Selesai
          </Button>
        )}

        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          class={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 ${
            order.status === 'done'
              ? 'flex-1 bg-accent-tint text-brand hover:bg-accent/20'
              : 'border border-line bg-surface text-tag-gray-fg hover:bg-surface-alt'
          }`}
        >
          <ExternalLinkIcon class="size-4" />
          {waAction.label}
        </a>

        {isOpen &&
          (confirmingCancel ? (
            <div class="flex w-full items-center justify-between gap-2 rounded-xl border border-danger-line bg-danger-bg px-3 py-2">
              <span class="text-xs font-medium text-danger">Batalkan pesanan ini?</span>
              <div class="flex gap-1.5">
                <Button variant="ghost" size="sm" disabled={busy} onClick={onAbortCancel}>
                  Tidak
                </Button>
                <Button variant="danger" size="sm" disabled={busy} onClick={onConfirmCancel}>
                  Ya, Batalkan
                </Button>
              </div>
            </div>
          ) : (
            <Button variant="dangerOutline" size="sm" disabled={busy} onClick={onAskCancel}>
              Batalkan
            </Button>
          ))}
      </div>
    </Card>
  );
}
