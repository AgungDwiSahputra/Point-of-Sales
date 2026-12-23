import { describe, expect, it } from 'vitest';
import {
  buildCatalogUrl,
  buildOrderWhatsappMessage,
  buildPromoMessage,
  buildWhatsappUrl,
  extractStoragePath,
  isValidSlug,
  isValidWhatsapp,
  normalizeSlug,
  normalizeWhatsapp,
  orderCode,
  paymentMethodLabel,
  safeHttpsUrl,
  sanitizePaymentMethods,
} from './catalogUtils';

describe('catalogUtils', () => {
  it('menormalisasi dan memvalidasi slug toko', () => {
    expect(normalizeSlug('  Dapur Bunda! #1  ')).toBe('dapur-bunda-1');
    expect(normalizeSlug('Warung---Kopi')).toBe('warung-kopi');
    expect(isValidSlug('dapur-bunda')).toBe(true);
    expect(isValidSlug('ab')).toBe(false);
    expect(isValidSlug('-abc')).toBe(false);
    expect(isValidSlug('Dapur')).toBe(false);
  });

  it('menormalisasi nomor WhatsApp Indonesia ke format 62', () => {
    expect(normalizeWhatsapp('0812-3456-7890')).toBe('6281234567890');
    expect(normalizeWhatsapp('+62 812 3456 7890')).toBe('6281234567890');
    expect(isValidWhatsapp('6281234567890')).toBe(true);
    expect(isValidWhatsapp('12345')).toBe(false);
  });

  it('membentuk URL katalog dengan base path tanpa garis miring ganda', () => {
    expect(buildCatalogUrl('dapur-bunda', 'https://agungdwisahputra.github.io', '/Point-of-Sales/')).toBe(
      'https://agungdwisahputra.github.io/Point-of-Sales/toko/?s=dapur-bunda'
    );
  });

  it('menyusun teks promosi WA dengan dan tanpa catatan', () => {
    const withNote = buildPromoMessage('Dapur Bunda', 'https://contoh/toko/?s=dapur-bunda', 'PO tutup jam 10.00');
    expect(withNote).toContain('*Dapur Bunda*');
    expect(withNote).toContain('https://contoh/toko/?s=dapur-bunda');
    expect(withNote).toContain('PO tutup jam 10.00');

    const withoutNote = buildPromoMessage('Dapur Bunda', 'https://contoh/toko/?s=dapur-bunda', null);
    expect(withoutNote).not.toContain('null');
  });

  it('menormalisasi metode pembayaran katalog yang valid', () => {
    expect(sanitizePaymentMethods(['cash', 'qris', 'cash', 'lainnya'])).toEqual(['cash', 'qris']);
    expect(sanitizePaymentMethods(null)).toEqual(['cash']);
    expect(paymentMethodLabel('qris')).toBe('QRIS');
    expect(paymentMethodLabel('transfer')).toBe('Transfer / E-Wallet');
  });

  it('membentuk kode pesanan pendek dan menyertakannya pada pesan WA', () => {
    expect(orderCode('3fa9c210-0000-4000-8000-000000000001')).toBe('#3FA9C2');

    const msg = buildOrderWhatsappMessage(
      'Dapur Bunda',
      [
        { name: 'Nasi Uduk', price: 12000, qty: 2 },
        { name: 'Es Teh', price: 5000, qty: 1 },
      ],
      {
        name: 'Rina',
        phone: '08123456789',
        address: 'Blok C2/15',
        note: 'tanpa sambal',
        paymentMethod: 'transfer',
        orderCode: '#3FA9C2',
      }
    );
    expect(msg).toContain('Halo *Dapur Bunda*, saya sudah kirim pesanan *#3FA9C2* lewat katalog:');
    expect(msg).toContain('2x Nasi Uduk');
    expect(msg).toContain('1x Es Teh');
    expect(msg).toContain('29.000');
    expect(msg).toContain('Pembayaran: Transfer / E-Wallet');
    expect(msg).toContain('Nama: Rina');
    expect(msg).toContain('No. HP: 08123456789');
    expect(msg).toContain('Alamat/Blok: Blok C2/15');
    expect(msg).toContain('Catatan: tanpa sambal');

    const waUrl = buildWhatsappUrl('6281234567890', msg);
    expect(waUrl.startsWith('https://wa.me/6281234567890?text=')).toBe(true);
  });

  it('menyaring URL non-https dan mengekstrak path Supabase Storage', () => {
    expect(safeHttpsUrl('https://xyz.supabase.co/storage/v1/object/public/product-images/u1/a.webp')).toBe(
      'https://xyz.supabase.co/storage/v1/object/public/product-images/u1/a.webp'
    );
    expect(safeHttpsUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpsUrl('http://contoh.com/a.jpg')).toBeNull();
    expect(safeHttpsUrl('data:text/html,<script>alert(1)</script>')).toBeNull();

    expect(
      extractStoragePath('https://xyz.supabase.co/storage/v1/object/public/product-images/owner1/qris-123.webp?v=1')
    ).toBe('owner1/qris-123.webp');
    expect(extractStoragePath('https://contoh.com/bukan-storage.jpg')).toBeNull();
  });
});
