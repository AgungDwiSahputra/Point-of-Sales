import { useStore } from '@nanostores/preact';
import { BluetoothIcon } from '@/components/icons';
import { isBluetoothPrintingSupported, printerConnected } from './printer';

export default function PrinterStatus() {
  const connected = useStore(printerConnected);

  if (!isBluetoothPrintingSupported()) {
    return (
      <p class="flex gap-2 text-xs text-ink-muted">
        <BluetoothIcon class="size-4 shrink-0" />
        <span>
          Browser ini tidak mendukung cetak Bluetooth. Gunakan Chrome atau Edge di Android, Windows, atau Mac. iPhone
          dan iPad belum didukung di browser apa pun.
        </span>
      </p>
    );
  }

  return connected ? (
    <p class="flex items-center gap-2 text-xs font-medium text-brand">
      <span class="size-2 rounded-full bg-accent-soft ring-4 ring-accent/15" />
      Printer tersambung
    </p>
  ) : (
    <p class="flex items-center gap-2 text-xs text-ink-muted">
      <BluetoothIcon class="size-4 shrink-0" />
      Printer disambungkan saat Anda mencetak struk.
    </p>
  );
}
