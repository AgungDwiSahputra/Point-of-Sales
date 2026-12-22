import { useStore } from '@nanostores/preact';
import Button from '@/components/ui/Button';
import MoneyInput from '@/components/ui/MoneyInput';
import SegmentedControl from '@/components/ui/SegmentedControl';
import type { PaymentMethod } from '@/lib/db';
import { formatRupiah, formatThousands } from '@/lib/format';
import { cartTotals, cashReceived, paymentMethod } from './cartStore';
import { suggestCashAmounts } from './pricing';

const PAYMENT_METHODS: readonly { key: PaymentMethod; label: string }[] = [
  { key: 'cash', label: 'Cash' },
  { key: 'qris', label: 'QRIS' },
];

export default function PaymentSection() {
  const { total } = useStore(cartTotals);
  const method = useStore(paymentMethod);
  const received = useStore(cashReceived);
  const change = (received ?? total) - total;

  return (
    <div class="flex flex-col gap-3">
      <SegmentedControl
        label="Metode bayar"
        options={PAYMENT_METHODS}
        value={method}
        onChange={(m) => paymentMethod.set(m)}
      />

      {method === 'cash' && (
        <>
          <label class="flex flex-col gap-1.5">
            <span class="text-xs font-medium text-tag-gray-fg">Uang diterima (Rp)</span>
            <MoneyInput
              value={received}
              onValue={(v) => cashReceived.set(v)}
              placeholder={`Uang pas ${formatThousands(total)}`}
            />
          </label>
          <div class="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" class="flex-1" onClick={() => cashReceived.set(total)}>
              Pas
            </Button>
            {suggestCashAmounts(total).map((amount) => (
              <Button
                key={amount}
                variant="secondary"
                size="sm"
                class="flex-1 tabular-nums"
                onClick={() => cashReceived.set(amount)}
              >
                {formatThousands(amount)}
              </Button>
            ))}
          </div>
          {received !== null && (
            <div
              aria-live="polite"
              class={`flex items-center justify-between rounded-xl px-3 py-2.5 font-semibold ${
                change < 0 ? 'bg-danger-bg text-danger' : 'bg-accent-tint text-brand'
              }`}
            >
              <span class="text-sm">{change < 0 ? 'Uang kurang' : 'Kembalian'}</span>
              <span class="text-lg tabular-nums">{formatRupiah(Math.abs(change))}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
