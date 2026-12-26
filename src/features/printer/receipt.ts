import ReceiptPrinterEncoder from '@point-of-sale/receipt-printer-encoder';
import type { ConnectedBluetoothPrinter } from '@point-of-sale/webbluetooth-receipt-printer';
import { deriveTax } from '@/features/cart/pricing';
import type { PaymentMethod, TransactionItem } from '@/lib/db';
import { formatThousands } from '@/lib/format';

// Longgar dengan sengaja (bukan LocalTransaction penuh) supaya bisa menerima transaksi dari
// sumber mana pun yang punya bentuk ini - keranjang (LocalTransaction) maupun laporan (ReportTransaction).
export interface PrintableTransaction {
  id: string;
  items: TransactionItem[];
  total_amount: number;
  discount_amount: number;
  shipping_amount: number;
  extra_fee_amount?: number;
  extra_fee_note?: string | null;
  payment_method: PaymentMethod;
  cash_received?: number | null;
  client_created_at: string;
}

export interface StoreInfo {
  name: string;
  address?: string | null;
}

// Daftar codepageMapping yang benar-benar dikenal oleh @point-of-sale/receipt-printer-encoder@3.0.3
// per bahasa printer. WebBluetoothReceiptPrinter mendeteksi model printer dari database-nya sendiri
// (paket terpisah, versi terpisah), jadi nilai yang dikembalikan bisa saja belum dikenal si encoder -
// makanya perlu divalidasi dulu, bukan diteruskan mentah-mentah (itu yang menyebabkan error
// "Unknown codepage mapping" sebelumnya).
const KNOWN_CODEPAGE_MAPPINGS: Record<string, string[]> = {
  'esc-pos': [
    'bixolon/legacy', 'bixolon', 'citizen', 'epson/legacy', 'epson',
    'fujitsu', 'hp', 'metapace', 'mpt', 'pos-5890', 'pos-8360',
    'star', 'xprinter', 'youku',
  ],
  'star-prnt': ['star'],
};

function resolveCodepageMapping(language: string, codepageMapping: string): string {
  const known = KNOWN_CODEPAGE_MAPPINGS[language] ?? [];
  if (known.includes(codepageMapping)) return codepageMapping;

  console.warn(
    `Codepage mapping "${codepageMapping}" untuk printer bahasa "${language}" tidak dikenal encoder, ` +
      `memakai fallback. Teks ASCII biasa (huruf latin, angka) tetap tercetak normal.`
  );
  return language === 'star-prnt' ? 'star' : 'epson'; // fallback paling umum utk printer ESC/POS generik
}

const NAME_COLUMN_WIDTH = 12; // lebar kolom nama produk & label ringkasan (Diskon/Pajak/Ongkir/GRAND TOTAL)

// Kertas 58mm - printer thermal kecil yang umum dipakai. Tanpa ini, encoder default ke 42 kolom
// (ukuran kertas 80mm) yang kepanjangan/terpotong di printer 58mm. Cross-check ke seluruh model 58mm
// asli di database pustaka ini (Epson TM-P20II, POS-5890, Star mC-Print2/mPOP/SM-L200) - semuanya
// konsisten 32 kolom untuk font standar 12x24 di 203 DPI, bukan angka tebakan.
const RECEIPT_COLUMNS = 32;

// Tanpa spasi setelah "Rp" (beda dari formatRupiah di layar) supaya hemat kolom kertas.
function receiptRupiah(amount: number): string {
  return `Rp${formatThousands(amount)}`;
}

// Label diratakan ke kolom tetap lalu ": nilai" - mis. "Diskon      : (2.000)", "GRAND TOTAL : Rp23.000".
function labelLine(label: string, value: string): string {
  const padded = label.length < NAME_COLUMN_WIDTH ? label.padEnd(NAME_COLUMN_WIDTH) : label;
  return `${padded}: ${value}`;
}

export function buildReceipt(
  transaction: PrintableTransaction,
  store: StoreInfo,
  device: ConnectedBluetoothPrinter
): Uint8Array {
  const encoder = new ReceiptPrinterEncoder({
    language: device.language,
    codepageMapping: resolveCodepageMapping(device.language, device.codepageMapping),
    columns: RECEIPT_COLUMNS,
  });

  const columns = encoder.columns;
  const divider = '-'.repeat(columns);

  const tax = deriveTax(transaction);
  const address = store.address?.trim();
  const transactionIdShort = transaction.id.slice(0, 8);
  const dateLabel = new Date(transaction.client_created_at).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  encoder
    .initialize()
    .align('center')
    .bold(true)
    .line(store.name.toUpperCase())
    .bold(false)
    .align('left');

  if (address) encoder.line(address);

  encoder
    .line(divider)
    .line(`ID Transaksi: ${transactionIdShort}`)
    .line(`Tanggal: ${dateLabel}`)
    .line(divider);

  for (const item of transaction.items) {
    const detail = `${item.qty} x ${formatThousands(item.price)} = ${formatThousands(item.price * item.qty)}`;
    const namePart = item.name.length < NAME_COLUMN_WIDTH ? item.name.padEnd(NAME_COLUMN_WIDTH) : item.name;
    const combined = `${namePart} | ${detail}`;

    if (combined.length <= columns) {
      encoder.line(combined);
    } else {
      // Nama produk kepanjangan utk muat satu baris (mis. printer 32 kolom) - pisah jadi dua baris
      // daripada terpotong/terbungkus di tengah kata.
      encoder.line(item.name);
      encoder.line(`  | ${detail}`);
    }
  }

  encoder.line(divider);

  if (transaction.discount_amount > 0) {
    encoder.line(labelLine('Diskon', `(${formatThousands(transaction.discount_amount)})`));
  }
  if (tax > 0) {
    encoder.line(labelLine('Pajak', formatThousands(tax)));
  }
  if ((transaction.extra_fee_amount ?? 0) > 0) {
    encoder.line(labelLine('Tambahan', formatThousands(transaction.extra_fee_amount ?? 0)));
    const extraNote = transaction.extra_fee_note?.trim();
    if (extraNote) {
      encoder.line(`  (${extraNote.slice(0, columns - 4)})`);
    }
  }
  if (transaction.shipping_amount > 0) {
    encoder.line(labelLine('Ongkir', formatThousands(transaction.shipping_amount)));
  }

  encoder
    .line(divider)
    .bold(true)
    .line(labelLine('GRAND TOTAL', receiptRupiah(transaction.total_amount)))
    .bold(false);

  if (transaction.payment_method === 'qris') {
    encoder.line(labelLine('Bayar', 'QRIS'));
  } else if (transaction.cash_received != null) {
    encoder
      .line(labelLine('Tunai', formatThousands(transaction.cash_received)))
      .line(labelLine('Kembali', formatThousands(transaction.cash_received - transaction.total_amount)));
  }

  encoder
    .line(divider)
    .align('center')
    .line('Terima Kasih')
    .newline()
    .newline()
    .cut();

  return encoder.encode();
}
