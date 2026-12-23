import { useEffect, useRef, useState } from 'preact/hooks';
import { BrandLogo } from '@/components/BrandLogo';
import { CheckIcon, CopyIcon, DownloadIcon, ExternalLinkIcon, ImageIcon, QrCodeIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Sheet from '@/components/ui/Sheet';
import Switch from '@/components/ui/Switch';
import TextField, { inputClass } from '@/components/ui/TextField';
import { updateCatalogSettings, type Profile } from '@/features/auth/profile';
import {
  buildCatalogUrl,
  buildPromoMessage,
  CATALOG_PAYMENT_OPTIONS,
  isValidSlug,
  isValidWhatsapp,
  normalizeSlug,
  normalizeWhatsapp,
  safeHttpsUrl,
  type CatalogPaymentMethod,
} from '@/features/catalog/catalogUtils';
import { deleteStoreImage, uploadQrisImage } from '@/features/products/productImage';
import { describeError } from '@/lib/errors';

export default function CatalogSection({ profile }: { profile: Profile }) {
  const savedQrisUrl = safeHttpsUrl(profile.catalog_qris_url);
  const [enabled, setEnabled] = useState(profile.catalog_enabled);
  const [slug, setSlug] = useState(profile.slug ?? normalizeSlug(profile.store_name));
  const [whatsapp, setWhatsapp] = useState(profile.whatsapp ?? '');
  const [note, setNote] = useState(profile.catalog_note ?? '');
  const [paymentMethods, setPaymentMethods] = useState<CatalogPaymentMethod[]>(
    profile.catalog_payment_methods.length > 0 ? profile.catalog_payment_methods : ['cash']
  );
  const [qrisUrl, setQrisUrl] = useState<string | null>(savedQrisUrl);
  const [transferInfo, setTransferInfo] = useState(profile.catalog_transfer_info ?? '');
  const [uploadingQris, setUploadingQris] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'link' | 'promo' | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const qrisInputRef = useRef<HTMLInputElement>(null);

  const normalizedSlug = normalizeSlug(slug);
  const normalizedWa = normalizeWhatsapp(whatsapp);
  const savedCatalogUrl = profile.catalog_enabled && profile.slug ? buildCatalogUrl(profile.slug) : null;
  const hasQris = paymentMethods.includes('qris');
  const hasTransfer = paymentMethods.includes('transfer');

  const toggleMethod = (method: CatalogPaymentMethod) => {
    setPaymentMethods((prev) =>
      prev.includes(method) ? prev.filter((item) => item !== method) : [...prev, method]
    );
  };

  const handleQrisUpload = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    setError(null);
    setUploadingQris(true);
    const result = await uploadQrisImage(profile.id, file);
    setUploadingQris(false);

    if (result.ok) {
      if (qrisUrl && qrisUrl !== savedQrisUrl) void deleteStoreImage(qrisUrl);
      setQrisUrl(result.url);
    } else {
      setError(result.error);
    }
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setSaved(false);

    if (enabled && !isValidSlug(normalizedSlug)) {
      setError('Link toko minimal 3 karakter, hanya huruf kecil, angka, dan tanda hubung (-).');
      return;
    }
    if (slug.trim() && !isValidSlug(normalizedSlug)) {
      setError('Link toko minimal 3 karakter, hanya huruf kecil, angka, dan tanda hubung (-).');
      return;
    }
    if (enabled && !isValidWhatsapp(normalizedWa)) {
      setError('Nomor WhatsApp wajib diisi untuk menerima pesanan (8–16 digit, mis. 08123456789).');
      return;
    }
    if (whatsapp.trim() && !isValidWhatsapp(normalizedWa)) {
      setError('Nomor WhatsApp tidak valid (gunakan 8–16 digit angka).');
      return;
    }
    if (paymentMethods.length === 0) {
      setError('Pilih minimal 1 metode pembayaran yang diterima toko.');
      return;
    }

    const cleanQrisUrl = safeHttpsUrl(qrisUrl);
    setSaving(true);
    try {
      await updateCatalogSettings(profile.id, {
        slug: normalizedSlug || null,
        whatsapp: normalizedWa || null,
        catalog_enabled: enabled,
        catalog_note: note.trim() || null,
        catalog_payment_methods: paymentMethods,
        catalog_qris_url: cleanQrisUrl,
        catalog_transfer_info: transferInfo.trim() || null,
      });
      if (savedQrisUrl && savedQrisUrl !== cleanQrisUrl) {
        void deleteStoreImage(savedQrisUrl);
      }
      setSlug(normalizedSlug);
      setWhatsapp(normalizedWa);
      setSaved(true);
    } catch (err) {
      setError(describeError(err, 'Gagal menyimpan pengaturan katalog.'));
    } finally {
      setSaving(false);
    }
  };

  const copyText = async (type: 'link' | 'promo', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(type);
      setTimeout(() => setCopied((current) => (current === type ? null : current)), 2000);
    } catch {
      setError('Tidak bisa menyalin otomatis. Salin link secara manual.');
    }
  };

  return (
    <div class="flex flex-col gap-4">
      <form class="flex flex-col gap-4" onSubmit={submit}>
        <div class="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-alt px-3.5 py-2.5">
          <div class="min-w-0">
            <p class="text-sm font-medium text-ink">Aktifkan katalog online</p>
            <p class="text-xs text-ink-muted">Warga bisa membuka daftar produk dan pesan langsung ke WhatsApp.</p>
          </div>
          <Switch label="Aktifkan katalog online" checked={enabled} onChange={setEnabled} />
        </div>

        <div class="flex flex-col gap-1.5">
          <TextField
            label="Link toko (slug)"
            value={slug}
            onValue={setSlug}
            placeholder="mis. dapur-bunda"
            autoCapitalize="none"
            autoCorrect="off"
          />
          {normalizedSlug && (
            <p class="break-all text-xs text-ink-muted">
              Alamat: <span class="font-medium text-ink">{buildCatalogUrl(normalizedSlug)}</span>
            </p>
          )}
        </div>

        <TextField
          label="Nomor WhatsApp penerima pesanan"
          type="tel"
          inputMode="tel"
          value={whatsapp}
          onValue={setWhatsapp}
          placeholder="mis. 081234567890"
        />

        <label class="flex flex-col gap-1.5">
          <span class="text-xs font-medium text-tag-gray-fg">Info jam buka / area antar (opsional)</span>
          <textarea
            rows={2}
            maxLength={300}
            value={note}
            onInput={(e) => setNote(e.currentTarget.value)}
            placeholder="mis. PO tutup jam 10.00 · Antar gratis se-perumahan"
            class={`${inputClass} resize-none`}
          />
        </label>

        <div class="flex flex-col gap-2">
          <span class="text-xs font-medium text-tag-gray-fg">Metode pembayaran yang diterima</span>
          <div class="flex flex-wrap gap-2" role="group" aria-label="Metode pembayaran yang diterima">
            {CATALOG_PAYMENT_OPTIONS.map((option) => {
              const active = paymentMethods.includes(option.key);
              return (
                <button
                  key={option.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleMethod(option.key)}
                  class={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25 ${
                    active
                      ? 'border-brand bg-accent-tint text-brand'
                      : 'border-line bg-surface text-tag-gray-fg hover:bg-surface-alt'
                  }`}
                >
                  {active && <CheckIcon class="size-4" />}
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {hasQris && (
          <div class="flex flex-col gap-1.5">
            <span class="text-xs font-medium text-tag-gray-fg">Gambar QRIS toko (opsional)</span>
            <input
              ref={qrisInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              class="sr-only"
              onChange={handleQrisUpload}
            />
            <div class="flex items-center gap-3 rounded-xl border border-line bg-surface-alt p-3">
              {qrisUrl ? (
                <img src={qrisUrl} alt="Gambar QRIS toko" class="size-16 shrink-0 rounded-xl bg-surface object-contain p-1" />
              ) : (
                <div class="grid size-16 shrink-0 place-items-center rounded-xl bg-tag-gray-bg text-ink-subtle">
                  <ImageIcon class="size-6" />
                </div>
              )}
              <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={uploadingQris}
                  onClick={() => qrisInputRef.current?.click()}
                >
                  {uploadingQris ? 'Mengunggah...' : qrisUrl ? 'Ganti QRIS' : 'Unggah QRIS'}
                </Button>
                {qrisUrl && (
                  <Button variant="ghost" size="sm" disabled={uploadingQris} onClick={() => setQrisUrl(null)}>
                    Hapus
                  </Button>
                )}
                <p class="w-full text-xs text-ink-muted">Akan ditampilkan saat warga memilih pembayaran QRIS.</p>
              </div>
            </div>
          </div>
        )}

        {hasTransfer && (
          <label class="flex flex-col gap-1.5">
            <span class="text-xs font-medium text-tag-gray-fg">Info rekening / e-wallet (opsional)</span>
            <textarea
              rows={3}
              maxLength={300}
              value={transferInfo}
              onInput={(e) => setTransferInfo(e.currentTarget.value)}
              placeholder={'mis. BCA 1234567890 a.n. Dapur Bunda\nDANA 081234567890 a.n. Siti'}
              class={`${inputClass} resize-none`}
            />
          </label>
        )}

        {error && <Alert tone="error">{error}</Alert>}
        {saved && <Alert tone="success">Pengaturan katalog tersimpan.</Alert>}

        <Button type="submit" disabled={saving || uploadingQris} class="self-start">
          {saving ? 'Menyimpan...' : 'Simpan Pengaturan Katalog'}
        </Button>
      </form>

      {savedCatalogUrl && (
        <div class="flex flex-col gap-3 rounded-2xl border border-line bg-accent-tint/50 p-4">
          <div class="min-w-0">
            <p class="text-xs font-semibold uppercase tracking-wide text-brand">Katalog Aktif</p>
            <p class="mt-1 break-all text-sm font-medium text-ink">{savedCatalogUrl}</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <Button size="sm" variant="primary" onClick={() => copyText('link', savedCatalogUrl)}>
              {copied === 'link' ? <CheckIcon class="size-4" /> : <CopyIcon class="size-4" />}
              {copied === 'link' ? 'Link Tersalin' : 'Salin Link'}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => copyText('promo', buildPromoMessage(profile.store_name, savedCatalogUrl, profile.catalog_note))}
            >
              {copied === 'promo' ? <CheckIcon class="size-4" /> : <CopyIcon class="size-4" />}
              {copied === 'promo' ? 'Teks Tersalin' : 'Salin Teks Promosi WA'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setQrOpen(true)}>
              <QrCodeIcon class="size-4" />
              Poster QR
            </Button>
            <a
              href={savedCatalogUrl}
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-semibold text-tag-gray-fg transition hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-accent/25"
            >
              <ExternalLinkIcon class="size-4" />
              Buka
            </a>
          </div>
        </div>
      )}

      <QrPosterSheet
        open={qrOpen}
        storeName={profile.store_name}
        note={profile.catalog_note}
        catalogUrl={savedCatalogUrl ?? ''}
        onClose={() => setQrOpen(false)}
      />
    </div>
  );
}

interface QrPosterSheetProps {
  open: boolean;
  storeName: string;
  note: string | null;
  catalogUrl: string;
  onClose: () => void;
}

function QrPosterSheet({ open, storeName, note, catalogUrl, onClose }: QrPosterSheetProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !catalogUrl) return;
    let cancelled = false;
    import('qrcode').then((QRCode) =>
      QRCode.toDataURL(catalogUrl, {
        width: 320,
        margin: 2,
        color: { dark: '#1e293b', light: '#ffffff' },
      }).then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
    );
    return () => {
      cancelled = true;
    };
  }, [open, catalogUrl]);

  const downloadPoster = async () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 960;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header emerald
    ctx.fillStyle = '#16795a';
    ctx.fillRect(0, 0, canvas.width, 190);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = 'bold 42px system-ui, sans-serif';
    ctx.fillText(storeName.slice(0, 28), canvas.width / 2, 92);
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillText('Scan untuk lihat katalog & pesan via WhatsApp', canvas.width / 2, 144);

    // QR Code
    const img = new Image();
    img.src = qrDataUrl;
    await new Promise((resolve) => {
      img.onload = resolve;
    });
    const qrSize = 440;
    ctx.drawImage(img, (canvas.width - qrSize) / 2, 240, qrSize, qrSize);

    // Note & URL
    ctx.fillStyle = '#1e293b';
    ctx.font = '600 24px system-ui, sans-serif';
    if (note?.trim()) {
      ctx.fillText(note.trim().slice(0, 52), canvas.width / 2, 745);
    }

    ctx.fillStyle = '#64748b';
    ctx.font = '500 18px system-ui, sans-serif';
    ctx.fillText(catalogUrl.replace(/^https?:\/\//, '').slice(0, 64), canvas.width / 2, 815);

    ctx.fillStyle = '#16795a';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillText('Sahma.id — POS System', canvas.width / 2, 900);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `poster-qr-${normalizeSlug(storeName) || 'toko'}.png`;
    a.click();
  };

  return (
    <Sheet open={open} title="Poster QR Katalog" onClose={onClose}>
      <div class="flex flex-col items-center gap-4 text-center">
        <div class="w-full rounded-2xl border border-line bg-surface p-5 shadow-card">
          <div class="mb-3 flex justify-center">
            <BrandLogo />
          </div>
          <p class="text-lg font-bold text-ink">{storeName}</p>
          <p class="mt-0.5 text-xs text-ink-muted">Scan QR untuk lihat produk &amp; pesan via WhatsApp</p>
          <div class="my-4 flex justify-center">
            {qrDataUrl ? (
              <img src={qrDataUrl} alt="Kode QR katalog toko" class="size-56 rounded-xl border border-line p-2" />
            ) : (
              <div class="grid size-56 place-items-center rounded-xl bg-surface-alt text-xs text-ink-muted">
                Membuat QR...
              </div>
            )}
          </div>
          {note && <p class="text-xs font-medium text-ink">{note}</p>}
          <p class="mt-2 break-all text-xs text-ink-muted">{catalogUrl}</p>
        </div>

        <Button size="lg" class="w-full" disabled={!qrDataUrl} onClick={downloadPoster}>
          <DownloadIcon class="size-5" />
          Unduh Poster PNG (Siap Cetak)
        </Button>
      </div>
    </Sheet>
  );
}
