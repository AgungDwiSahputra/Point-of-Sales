import { CheckIcon } from '@/components/icons';
import Button from '@/components/ui/Button';
import PrintButton from '@/features/printer/PrintButton';
import PrinterStatus from '@/features/printer/PrinterStatus';
import type { StoreInfo } from '@/features/printer/receipt';
import type { LocalTransaction } from '@/lib/db';
import { formatRupiah } from '@/lib/format';

interface CheckoutSuccessProps {
  transaction: LocalTransaction;
  store: StoreInfo;
  onNew: () => void;
}

export default function CheckoutSuccess({ transaction, store, onNew }: CheckoutSuccessProps) {
  const change = (transaction.cash_received ?? transaction.total_amount) - transaction.total_amount;

  return (
    <div class="flex flex-col gap-4">
      <div role="status" class="flex flex-col items-center gap-1 pt-2 text-center">
        <span class="mb-2 grid size-14 place-items-center rounded-full bg-accent-tint text-brand">
          <CheckIcon class="size-7" />
        </span>
        <p class="text-base font-semibold">Transaksi tersimpan</p>
        <p class="text-sm text-ink-muted">
          {formatRupiah(transaction.total_amount)} · {transaction.payment_method === 'qris' ? 'QRIS' : 'Cash'}
        </p>
      </div>

      {transaction.payment_method === 'cash' && change > 0 && (
        <div class="rounded-xl bg-accent-tint px-4 py-3 text-center text-brand">
          <p class="text-sm font-medium">Kembalian</p>
          <p class="text-3xl font-bold tabular-nums">{formatRupiah(change)}</p>
        </div>
      )}

      <Button size="lg" onClick={onNew}>
        Transaksi Baru
      </Button>
      <PrintButton transaction={transaction} store={store} />
      <PrinterStatus />
    </div>
  );
}
