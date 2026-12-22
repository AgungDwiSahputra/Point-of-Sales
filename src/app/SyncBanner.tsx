import { useEffect, useState } from 'preact/hooks';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import { db } from '@/lib/db';
import { belongsTo, retryFailedTransactions, type SyncIdentity } from '@/lib/sync';
import { useLiveQuery } from '@/lib/useLiveQuery';

const NONE = { pending: 0, failed: 0, reason: undefined as string | undefined };

export default function SyncBanner({ userId, storeId }: SyncIdentity) {
  const [online, setOnline] = useState(navigator.onLine);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  const { pending, failed, reason } = useLiveQuery(
    async () => {
      const unsynced = await db.transactions
        .where('sync_status')
        .anyOf('pending', 'sync_error')
        .and((tx) => belongsTo(tx, { userId, storeId }))
        .toArray();
      const failedCount = unsynced.filter((tx) => tx.sync_status === 'sync_error').length;
      return {
        pending: unsynced.length - failedCount,
        failed: failedCount,
        reason: unsynced.find((tx) => tx.sync_error_message)?.sync_error_message,
      };
    },
    [userId, storeId],
    NONE
  );

  if (!online) {
    return (
      <Alert tone="warning" class="mb-4">
        Anda sedang offline. Penjualan tetap bisa dicatat
        {pending > 0 ? `; ${pending} transaksi akan dikirim saat tersambung.` : '.'}
      </Alert>
    );
  }

  if (failed > 0) {
    return (
      <div class="mb-4 flex flex-wrap items-center gap-2">
        <Alert tone="error" class="flex-1">
          {failed} transaksi gagal dikirim ke server. {reason}
        </Alert>
        <Button
          variant="outline"
          disabled={retrying}
          onClick={async () => {
            setRetrying(true);
            await retryFailedTransactions(storeId);
            setRetrying(false);
          }}
        >
          {retrying ? 'Mengirim...' : 'Coba lagi'}
        </Button>
      </div>
    );
  }

  // Tanpa pesan error berarti sedang dikirim - tidak perlu mengganggu kasir di tiap checkout.
  return pending > 0 && reason ? (
    <Alert tone="warning" class="mb-4">
      {pending} transaksi belum terkirim. {reason} Dicoba lagi otomatis.
    </Alert>
  ) : null;
}
