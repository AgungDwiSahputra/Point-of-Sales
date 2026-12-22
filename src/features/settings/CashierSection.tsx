import { useEffect, useState } from 'preact/hooks';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import {
  createCashierInvite,
  fetchCashiers,
  removeCashier,
  type Cashier,
  type CashierInvite,
} from '@/features/auth/cashiers';
import { describeError } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';

export default function CashierSection({ ownerId }: { ownerId: string }) {
  const [cashiers, setCashiers] = useState<Cashier[] | null>(null);
  const [invite, setInvite] = useState<CashierInvite | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  };

  const load = async () => setCashiers(await fetchCashiers(ownerId));

  useEffect(() => {
    void run(load);
  }, [ownerId]);

  return (
    <div class="flex flex-col gap-4">
      {cashiers?.length === 0 && <p class="text-sm text-ink-muted">Belum ada kasir.</p>}
      {cashiers && cashiers.length > 0 && (
        <ul class="divide-y divide-line rounded-xl border border-line">
          {cashiers.map((cashier) => (
            <li key={cashier.id} class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span class="text-sm font-medium">{cashier.display_name ?? 'Tanpa nama'}</span>
              {confirmingId === cashier.id ? (
                <span class="flex gap-2">
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={busy}
                    onClick={() =>
                      run(async () => {
                        await removeCashier(cashier.id);
                        setConfirmingId(null);
                        await load();
                      })
                    }
                  >
                    Ya, hapus
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setConfirmingId(null)}>
                    Batal
                  </Button>
                </span>
              ) : (
                <Button variant="dangerOutline" size="sm" onClick={() => setConfirmingId(cashier.id)}>
                  Hapus
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      {confirmingId && (
        <Alert tone="warning">
          Pastikan semua transaksi di perangkat kasir ini sudah tersinkron. Yang belum terkirim akan ditolak setelah
          aksesnya dihapus.
        </Alert>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      {invite && (
        <div class="rounded-xl border border-line bg-surface-alt p-4 text-center">
          <p class="text-sm text-ink-muted">Kode undangan</p>
          <p class="my-1 select-all font-mono text-2xl font-bold tracking-widest">{invite.code}</p>
          <p class="text-sm text-ink-muted">
            Minta kasir mendaftar, pilih "Kasir", lalu masukkan kode ini. Berlaku untuk satu orang sampai{' '}
            {formatDateTime(invite.expires_at)}.
          </p>
        </div>
      )}

      <Button
        variant="secondary"
        class="self-start"
        disabled={busy}
        onClick={() => run(async () => setInvite(await createCashierInvite()))}
      >
        {invite ? 'Buat Kode Baru' : 'Undang Kasir'}
      </Button>
    </div>
  );
}
