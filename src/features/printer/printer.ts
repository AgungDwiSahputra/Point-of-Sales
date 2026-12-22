import WebBluetoothReceiptPrinter, {
  type ConnectedBluetoothPrinter,
} from '@point-of-sale/webbluetooth-receipt-printer';
import { atom } from 'nanostores';
import type { ActionResult } from '@/lib/errors';
import { buildReceipt, type PrintableTransaction, type StoreInfo } from './receipt';

export function isBluetoothPrintingSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
}

// Instance tunggal - Web Bluetooth API mengelola satu koneksi perangkat pada satu waktu.
const printer = isBluetoothPrintingSupported() ? new WebBluetoothReceiptPrinter() : null;
let connectedDevice: ConnectedBluetoothPrinter | null = null;

export const printerConnected = atom(false);

const LAST_DEVICE_STORAGE_KEY = 'sahma-pos-last-printer-device';

function saveLastDevice(device: ConnectedBluetoothPrinter): void {
  try {
    localStorage.setItem(LAST_DEVICE_STORAGE_KEY, JSON.stringify({ id: device.id }));
  } catch {
    // localStorage bisa gagal (mode privat dsb) - reconnect otomatis bukan fitur esensial, abaikan saja.
  }
}

function getLastDevice(): { id: string } | null {
  try {
    const raw = localStorage.getItem(LAST_DEVICE_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Pustaka printer tidak menyediakan cara melepas listener, jadi cukup satu pasang di level modul;
// komponen membaca statusnya lewat store printerConnected.
printer?.addEventListener('connected', (device) => {
  connectedDevice = device;
  printerConnected.set(true);
  saveLastDevice(device);
});

printer?.addEventListener('disconnected', () => {
  connectedDevice = null;
  printerConnected.set(false);
  void tryAutoReconnect(); // printer mungkin cuma sesaat di luar jangkauan - coba sambung ulang sendiri
});

// Coba sambung ulang TANPA menampilkan dialog pemilihan perangkat (jadi bisa dipanggil otomatis,
// tidak perlu klik pengguna). Ini hanya berhasil kalau browser mendukung navigator.bluetooth.getDevices()
// (izin Bluetooth persisten) - per 2026 API ini masih di belakang flag eksperimental Chrome
// (chrome://flags/#enable-web-bluetooth-new-permissions-backend), belum aktif default di kebanyakan
// browser. Kalau tidak didukung/perangkat tidak ditemukan, fungsi ini gagal diam-diam (aman, tidak
// merusak apa pun) - pengguna tinggal klik "Sambungkan Printer" seperti biasa.
export async function tryAutoReconnect(): Promise<boolean> {
  if (!printer) return false;
  const lastDevice = getLastDevice();
  if (!lastDevice) return false;

  try {
    await printer.reconnect(lastDevice);
  } catch {
    return false;
  }
  return printerConnected.get();
}

// Wajib dipanggil langsung dari event klik pengguna - persyaratan Web Bluetooth API,
// tidak bisa dipanggil otomatis saat halaman dimuat (§6.2 PRD).
export async function connectPrinter(): Promise<ActionResult> {
  if (!printer) {
    return {
      ok: false,
      error: 'Web Bluetooth tidak didukung di browser ini. Gunakan Chrome/Edge di Android atau Desktop.',
    };
  }

  try {
    await printer.connect();
    return { ok: true };
  } catch (error) {
    return { ok: false, error: describePrinterError(error) };
  }
}

export async function printReceipt(
  transaction: PrintableTransaction,
  store: StoreInfo
): Promise<ActionResult> {
  if (!printer) {
    return { ok: false, error: 'Web Bluetooth tidak didukung di browser ini.' };
  }
  if (!connectedDevice) {
    return { ok: false, error: 'Belum terhubung ke printer. Sambungkan printer terlebih dahulu.' };
  }

  try {
    const data = buildReceipt(transaction, store, connectedDevice);
    await printer.print(data);
    return { ok: true };
  } catch (error) {
    return { ok: false, error: describePrinterError(error) };
  }
}

// Gabungkan sambung + cetak jadi satu klik pengguna: requestDevice() (di dalam connectPrinter())
// tetap terpicu langsung dari gesture klik ini (belum ada await lain sebelumnya), jadi tidak melanggar
// persyaratan user-activation Web Bluetooth - operasi GATT connect/print setelahnya tidak butuh gesture baru.
export async function connectAndPrint(
  transaction: PrintableTransaction,
  store: StoreInfo
): Promise<ActionResult> {
  if (!printerConnected.get()) {
    const connectResult = await connectPrinter();
    if (!connectResult.ok) return connectResult;
  }
  return printReceipt(transaction, store);
}

// Menangani GATTServerDisconnectedError & NotFoundError (user membatalkan pairing) secara eksplisit (§6.5 PRD).
function describePrinterError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';

  if (name === 'NotFoundError') return 'Pemilihan printer dibatalkan.';
  if (name === 'NetworkError' || name.includes('GATT')) {
    return 'Koneksi ke printer terputus. Pastikan printer menyala dan berada dekat perangkat.';
  }
  return error instanceof Error ? error.message : 'Gagal terhubung ke printer.';
}
