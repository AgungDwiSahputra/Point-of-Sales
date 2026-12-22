import { useState } from 'preact/hooks';
import { ReceiptIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import type { ActionResult } from '@/lib/errors';
import { connectAndPrint, isBluetoothPrintingSupported } from './printer';
import type { PrintableTransaction, StoreInfo } from './receipt';

interface PrintButtonProps {
  transaction: PrintableTransaction;
  store: StoreInfo;
}

export default function PrintButton({ transaction, store }: PrintButtonProps) {
  const [printing, setPrinting] = useState(false);
  const [result, setResult] = useState<ActionResult | null>(null);

  if (!isBluetoothPrintingSupported()) return null;

  const print = async () => {
    setResult(null);
    setPrinting(true);
    setResult(await connectAndPrint(transaction, store));
    setPrinting(false);
  };

  return (
    <>
      <Button variant="secondary" disabled={printing} onClick={print}>
        <ReceiptIcon class="size-4" />
        {printing ? 'Mencetak...' : 'Cetak Struk'}
      </Button>
      {result && (
        <Alert tone={result.ok ? 'success' : 'error'}>
          {result.ok ? 'Struk berhasil dicetak.' : (result.error ?? 'Gagal mencetak struk')}
        </Alert>
      )}
    </>
  );
}
