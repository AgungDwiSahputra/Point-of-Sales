import { useStore } from '@nanostores/preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { CheckIcon, ExternalLinkIcon, ImageIcon, ReceiptIcon, ShoppingBagIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import EmptyState from '@/components/ui/EmptyState';
import FilterChips from '@/components/ui/FilterChips';
import Sheet from '@/components/ui/Sheet';
import Spinner from '@/components/ui/Spinner';
import { cartItemCount } from '@/features/cart/cartStore';
import {
  buildWhatsappUrl,
  orderCode,
  paymentMethodLabel,
} from '@/features/catalog/catalogUtils';
import { deleteStoreImage, uploadDeliveryProofImage } from '@/features/products/productImage';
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
    emptyDesc: 'Pesanan yang sudah masuk kasir atau dimulai prosesnya akan tampil di sini.',
  },
  ready: {
    label: 'Siap Diantar',
    tone: 'brand',
    emptyTitle: 'Tidak ada pesanan siap diantar',
    emptyDesc: 'Klik "Siap Diantar" pada tab Diproses saat pesanan sudah siap dikirim ke pembeli.',
  },
  done: {
    label: 'Selesai',
    tone: 'brand',
    emptyTitle: 'Belum ada pesanan selesai',
    emptyDesc: 'Pesanan yang sudah selesai diantar akan tampil di sini beserta foto buktinya.',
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
  const [completingOrder, setCompletingOrder] = useState<OnlineOrder | null>(null);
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
    if (hasOtherCart) {
      return `Keranjang kasir masih berisi ${currentCartQty} item. Ganti keranjang dengan pesanan ini?`;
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
    else if (nextStatus === 'ready') setTab('ready');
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
                onStartProcessing={() => handleStatusChange(order.id, 'processing')}
                onMarkReady={() => handleStatusChange(order.id, 'ready')}
                onOpenComplete={() => {
                  setConfirmCancelId(null);
                  setConfirmProcessId(null);
                  setCompletingOrder(order);
                }}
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

      <CompleteOrderSheet
        order={completingOrder}
        storeId={storeId}
        storeName={storeName}
        onClose={() => setCompletingOrder(null)}
      />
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
  onStartProcessing: () => void;
  onMarkReady: () => void;
  onOpenComplete: () => void;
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
  onStartProcessing,
  onMarkReady,
  onOpenComplete,
  onAskCancel,
  onAbortCancel,
  onConfirmCancel,
}: OrderCardProps) {
  const code = orderCode(order.id);
  const meta = STATUS_META[order.status];
  const isOpen = order.status === 'new' || order.status === 'processing' || order.status === 'ready';
  const canSendToCashier = isOpen && !order.transaction_id;
  const waAction = whatsappActionFor(order.status);
  const waUrl = buildWhatsappUrl(
    order.customer_phone,
    buildSellerWhatsappMessage(storeName, order, waAction.kind)
  );

  return (
    <Card class="flex flex-col gap-3 p-4">
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <div class="flex flex-wrap items-center gap-1.5">
            <span class="text-sm font-bold tracking-wide text-ink">{code}</span>
            <Badge tone={meta.tone}>{meta.label}</Badge>
            <Badge tone="neutral">{paymentMethodLabel(order.payment_method)}</Badge>
            {order.transaction_id && <Badge tone="info">Masuk Kasir</Badge>}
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

      {order.delivery_proof_url && (
        <div class="flex items-center gap-3 rounded-xl border border-line bg-surface-alt p-2.5">
          <img
            src={order.delivery_proof_url}
            alt={`Bukti antar ${code}`}
            loading="lazy"
            class="size-14 shrink-0 rounded-lg object-cover"
          />
          <div class="min-w-0 flex-1">
            <p class="text-xs font-semibold text-ink">Foto bukti pengantaran</p>
            <a
              href={order.delivery_proof_url}
              target="_blank"
              rel="noopener noreferrer"
              class="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              <ExternalLinkIcon class="size-3.5" />
              Lihat foto penuh
            </a>
          </div>
        </div>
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
        {order.status === 'new' && (
          <>
            {canSendToCashier && (
              <Button size="sm" disabled={busy} onClick={onProcess} class="flex-1">
                <ShoppingBagIcon class="size-4" />
                {busy ? 'Memuat...' : 'Proses ke Kasir'}
              </Button>
            )}
            <Button variant="secondary" size="sm" disabled={busy} onClick={onStartProcessing}>
              Mulai Proses
            </Button>
          </>
        )}

        {order.status === 'processing' && (
          <>
            <Button size="sm" disabled={busy} onClick={onMarkReady} class="flex-1">
              Siap Diantar
            </Button>
            {canSendToCashier && (
              <Button variant="secondary" size="sm" disabled={busy} onClick={onProcess}>
                <ShoppingBagIcon class="size-4" />
                Proses ke Kasir
              </Button>
            )}
          </>
        )}

        {order.status === 'ready' && (
          <>
            <Button size="sm" disabled={busy} onClick={onOpenComplete} class="flex-1">
              <CheckIcon class="size-4" />
              Selesaikan Pesanan
            </Button>
            {canSendToCashier && (
              <Button variant="secondary" size="sm" disabled={busy} onClick={onProcess}>
                <ShoppingBagIcon class="size-4" />
                Proses ke Kasir
              </Button>
            )}
          </>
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

interface CompleteOrderSheetProps {
  order: OnlineOrder | null;
  storeId: string;
  storeName: string;
  onClose: () => void;
}

function CompleteOrderSheet({ order, storeId, storeName, onClose }: CompleteOrderSheetProps) {
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<OnlineOrder | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setProofUrl(order?.delivery_proof_url ?? null);
    setUploading(false);
    setSaving(false);
    setError(null);
    setCompletedOrder(null);
  }, [order?.id]);

  const handleClose = () => {
    // Jika sempat upload foto lalu batal menyelesaikan, hapus file sementara di Storage.
    if (!completedOrder && proofUrl && proofUrl !== order?.delivery_proof_url) {
      void deleteStoreImage(proofUrl);
    }
    onClose();
  };

  const handleUpload = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    setError(null);
    setUploading(true);
    const result = await uploadDeliveryProofImage(storeId, file);
    setUploading(false);

    if (result.ok) {
      if (proofUrl && proofUrl !== order?.delivery_proof_url) void deleteStoreImage(proofUrl);
      setProofUrl(result.url);
    } else {
      setError(result.error);
    }
  };

  const handleRemovePhoto = () => {
    if (proofUrl && proofUrl !== order?.delivery_proof_url) void deleteStoreImage(proofUrl);
    setProofUrl(null);
  };

  const handleFinish = async () => {
    if (!order || saving || uploading) return;
    setError(null);
    setSaving(true);
    const res = await changeOnlineOrderStatus(order.id, 'done', { deliveryProofUrl: proofUrl });
    setSaving(false);

    if (!res.ok) {
      setError(res.error ?? 'Gagal menyelesaikan pesanan.');
      return;
    }

    setCompletedOrder({ ...order, status: 'done', delivery_proof_url: proofUrl });
  };

  const code = order ? orderCode(order.id) : '';
  const doneWaUrl = completedOrder
    ? buildWhatsappUrl(
        completedOrder.customer_phone,
        buildSellerWhatsappMessage(storeName, completedOrder, 'done')
      )
    : '';

  return (
    <Sheet
      open={Boolean(order)}
      title={completedOrder ? 'Pesanan Selesai' : `Selesaikan Pesanan ${code}`}
      onClose={handleClose}
    >
      {!order ? null : completedOrder ? (
        <div class="flex flex-col items-center gap-4 text-center">
          <div class="grid size-14 place-items-center rounded-full bg-accent-tint text-brand">
            <CheckIcon class="size-7" />
          </div>
          <div class="space-y-1">
            <p class="text-base font-bold text-ink">
              Pesanan {code} · {completedOrder.customer_name}
            </p>
            <p class="text-sm text-ink-muted">
              Status sudah ditandai selesai.
              {completedOrder.delivery_proof_url ? ' Link foto bukti antar otomatis ikut di pesan WA.' : ''}
            </p>
          </div>
          <div class="flex w-full flex-col gap-2">
            <a
              href={doneWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-12 w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-5 text-base font-semibold text-white shadow-cta transition hover:bg-brand-strong focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25"
            >
              <ExternalLinkIcon class="size-4" />
              Kirim WA Pesanan Selesai
            </a>
            <Button variant="outline" class="w-full" onClick={handleClose}>
              Tutup
            </Button>
          </div>
        </div>
      ) : (
        <div class="flex flex-col gap-4">
          <div class="rounded-xl border border-line bg-surface-alt px-3.5 py-2.5 text-sm">
            <p class="font-semibold text-ink">{order.customer_name}</p>
            <p class="text-xs tabular-nums text-ink-muted">
              {formatRupiah(order.total_amount)} · {paymentMethodLabel(order.payment_method)}
            </p>
            {!order.transaction_id && (
              <p class="mt-1 text-xs font-medium text-warning">
                Catatan: pesanan ini belum dicatat di Kasir (stok belum terpotong).
              </p>
            )}
          </div>

          <div class="flex flex-col gap-2">
            <span class="text-xs font-medium text-tag-gray-fg">Foto bukti pengantaran (opsional)</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="sr-only"
              onChange={handleUpload}
            />
            <div class="flex items-center gap-3 rounded-xl border border-line bg-surface-alt p-3">
              {proofUrl ? (
                <img src={proofUrl} alt="Bukti pengantaran" class="size-20 shrink-0 rounded-xl object-cover" />
              ) : (
                <div class="grid size-20 shrink-0 place-items-center rounded-xl bg-tag-gray-bg text-ink-subtle">
                  <ImageIcon class="size-7" />
                </div>
              )}
              <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={uploading || saving}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {uploading ? 'Mengunggah...' : proofUrl ? 'Ganti Foto' : 'Ambil / Pilih Foto'}
                </Button>
                {proofUrl && (
                  <Button variant="ghost" size="sm" disabled={uploading || saving} onClick={handleRemovePhoto}>
                    Hapus
                  </Button>
                )}
                <p class="w-full text-xs text-ink-muted">
                  Tersimpan di riwayat pesanan dan link-nya otomatis masuk ke pesan WA selesai.
                </p>
              </div>
            </div>
          </div>

          {error && <Alert tone="error">{error}</Alert>}

          <div class="flex flex-col gap-2">
            <Button size="lg" class="w-full" disabled={saving || uploading} onClick={handleFinish}>
              <CheckIcon class="size-5" />
              {saving ? 'Menyimpan...' : 'Simpan & Tandai Selesai'}
            </Button>
            <Button variant="ghost" class="w-full" disabled={saving} onClick={handleClose}>
              Batal
            </Button>
          </div>
        </div>
      )}
    </Sheet>
  );
}
