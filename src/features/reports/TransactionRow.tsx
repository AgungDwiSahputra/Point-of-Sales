import { useState } from 'preact/hooks';
import { ChevronDownIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Badge, { type BadgeTone } from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { cardClass } from '@/components/ui/Card';
import { deriveTax, sumQty } from '@/features/cart/pricing';
import PrintButton from '@/features/printer/PrintButton';
import type { StoreInfo } from '@/features/printer/receipt';
import type { PaymentMethod } from '@/lib/db';
import { formatDateTime, formatRupiah } from '@/lib/format';
import { voidTransaction, type ReportTransaction } from './reports';

interface BadgeSpec {
  label: string;
  tone: BadgeTone;
}

const STATUS_BADGES: Record<string, BadgeSpec> = {
  synced: { label: 'Tersinkron', tone: 'brand' },
  needs_review: { label: 'Perlu ditinjau', tone: 'warning' },
  pending: { label: 'Belum terkirim', tone: 'neutral' },
  sync_error: { label: 'Gagal terkirim', tone: 'danger' },
};

const PAYMENT_BADGES: Record<PaymentMethod, BadgeSpec> = {
  cash: { label: 'Cash', tone: 'neutral' },
  qris: { label: 'QRIS', tone: 'info' },
};

interface TransactionRowProps {
  transaction: ReportTransaction;
  store: StoreInfo;
  expanded: boolean;
  canVoid: boolean;
  onToggle: () => void;
  onVoided: () => void;
}

export default function TransactionRow({
  transaction: tx,
  store,
  expanded,
  canVoid,
  onToggle,
  onVoided,
}: TransactionRowProps) {
  const [busy, setBusy] = useState(false);
  const [confirmingVoid, setConfirmingVoid] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const voided = tx.voided_at !== null;
  const onServer = tx.sync_status === 'synced' || tx.sync_status === 'needs_review';
  const tax = deriveTax(tx);
  const payment = PAYMENT_BADGES[tx.payment_method];
  const status: BadgeSpec = voided
    ? { label: 'Dibatalkan', tone: 'neutral' }
    : (STATUS_BADGES[tx.sync_status] ?? { label: tx.sync_status, tone: 'neutral' });

  const handleVoid = async () => {
    setBusy(true);
    setError(null);
    const result = await voidTransaction(tx.id);
    setBusy(false);
    setConfirmingVoid(false);
    if (result.ok) onVoided();
    else setError(result.error ?? 'Gagal membatalkan transaksi');
  };

  return (
    <li class={cardClass}>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={onToggle}
        class="flex w-full items-center justify-between gap-3 rounded-2xl p-4 text-left focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25"
      >
        <div class="min-w-0">
          <p class="text-sm font-medium text-ink">{formatDateTime(tx.client_created_at)}</p>
          <div class="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span class="text-xs text-ink-muted">
              {sumQty(tx.items)} item{tx.cashier_name && ` · ${tx.cashier_name}`}
            </span>
            <Badge tone={payment.tone}>{payment.label}</Badge>
            <Badge tone={status.tone}>{status.label}</Badge>
          </div>
        </div>
        <div class="flex shrink-0 items-center gap-2">
          <p class={`text-sm font-semibold tabular-nums ${voided ? 'text-ink-muted line-through' : 'text-ink'}`}>
            {formatRupiah(tx.total_amount)}
          </p>
          <ChevronDownIcon class={`size-4 text-ink-muted transition ${expanded ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {expanded && (
        <div class="flex flex-col gap-3 border-t border-line p-4">
          <ul class="flex flex-col gap-1.5 text-sm text-ink-muted">
            {tx.items.map((item) => (
              <li key={item.product_id} class="flex items-start justify-between gap-3">
                <span>
                  {item.name} &times; {item.qty}
                </span>
                <span class="shrink-0 tabular-nums">{formatRupiah(item.price * item.qty)}</span>
              </li>
            ))}
          </ul>

          <dl class="flex flex-col gap-1.5 border-t border-line pt-3 text-sm text-ink-muted empty:hidden">
            {tx.discount_amount > 0 && <DetailRow label="Diskon" value={-tx.discount_amount} />}
            {tax > 0 && <DetailRow label="Pajak" value={tax} />}
            {tx.extra_fee_amount > 0 && (
              <DetailRow
                label={tx.extra_fee_note ? `Tambahan (${tx.extra_fee_note})` : 'Tambahan'}
                value={tx.extra_fee_amount}
              />
            )}
            {tx.shipping_amount > 0 && <DetailRow label="Ongkir" value={tx.shipping_amount} />}
            {tx.cash_received !== null && (
              <>
                <DetailRow label="Uang diterima" value={tx.cash_received} />
                <DetailRow label="Kembalian" value={tx.cash_received - tx.total_amount} />
              </>
            )}
          </dl>

          {tx.sync_status === 'needs_review' && !voided && (
            <Alert tone="warning">
              Stok tercatat tidak cukup saat transaksi ini masuk. Cocokkan stok fisik, lalu perbarui di menu Produk.
            </Alert>
          )}
          {error && <Alert tone="error">{error}</Alert>}

          {!voided && (
            <div class="flex flex-wrap gap-2">
              <PrintButton transaction={tx} store={store} />
              {canVoid && onServer && !confirmingVoid && (
                <Button variant="dangerOutline" onClick={() => setConfirmingVoid(true)}>
                  Batalkan Transaksi
                </Button>
              )}
              {confirmingVoid && (
                <>
                  <Button variant="danger" disabled={busy} onClick={handleVoid}>
                    {busy ? 'Memproses...' : 'Ya, batalkan'}
                  </Button>
                  <Button variant="outline" disabled={busy} onClick={() => setConfirmingVoid(false)}>
                    Tidak
                  </Button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function DetailRow({ label, value }: { label: string; value: number }) {
  return (
    <div class="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd class="tabular-nums">{formatRupiah(value)}</dd>
    </div>
  );
}
