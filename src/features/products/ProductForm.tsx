import { useRef, useState } from 'preact/hooks';
import { ImageIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import MoneyInput from '@/components/ui/MoneyInput';
import Switch from '@/components/ui/Switch';
import TextField, { inputClass } from '@/components/ui/TextField';
import type { LocalProduct } from '@/lib/db';
import { deleteStoreImage, uploadProductImage } from './productImage';
import { createProduct, updateProduct } from './productManagement';

interface ProductFormProps {
  storeId: string;
  product: LocalProduct | null;
  onDone: () => void;
}

export default function ProductForm({ storeId, product, onDone }: ProductFormProps) {
  const initialImageUrl = product?.image_url ?? null;
  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState<number | null>(product?.price ?? null);
  const [stock, setStock] = useState(product ? String(product.stock) : '');
  const [sku, setSku] = useState(product?.sku ?? '');
  const [description, setDescription] = useState(product?.description ?? '');
  const [imageUrl, setImageUrl] = useState<string | null>(initialImageUrl);
  const [showInCatalog, setShowInCatalog] = useState(product?.show_in_catalog ?? true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;

    setError(null);
    setUploading(true);
    const result = await uploadProductImage(storeId, file);
    setUploading(false);

    if (result.ok) {
      // Jika sebelumnya sempat upload foto baru lalu diganti lagi sebelum simpan, hapus file sementara itu.
      if (imageUrl && imageUrl !== initialImageUrl) void deleteStoreImage(imageUrl);
      setImageUrl(result.url);
    } else {
      setError(result.error);
    }
  };

  const submit = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const input = {
      name: name.trim(),
      price: price ?? 0,
      stock: Number(stock),
      sku: sku.trim(),
      description: description.trim(),
      image_url: imageUrl,
      show_in_catalog: showInCatalog,
    };
    const result = product ? await updateProduct(product, input) : await createProduct(storeId, input);

    setSubmitting(false);
    if (result.ok) {
      if (initialImageUrl && initialImageUrl !== imageUrl) {
        void deleteStoreImage(initialImageUrl);
      }
      onDone();
    } else {
      setError(result.error ?? 'Gagal menyimpan produk');
    }
  };

  return (
    <form class="grid grid-cols-2 gap-4" onSubmit={submit}>
      <TextField
        class="col-span-2"
        label="Nama produk"
        required
        value={name}
        onValue={setName}
        placeholder="mis. Kopi Susu Gula Aren"
      />
      <label class="flex flex-col gap-1.5">
        <span class="text-xs font-medium text-tag-gray-fg">Harga (Rp)</span>
        <MoneyInput required value={price} onValue={setPrice} />
      </label>
      <TextField
        label="Stok"
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        required
        value={stock}
        onValue={setStock}
        placeholder="0"
      />
      <TextField
        class="col-span-2"
        label="SKU atau barcode (opsional)"
        value={sku}
        onValue={setSku}
        placeholder="mis. KSG-001"
      />

      <div class="col-span-2 flex flex-col gap-1.5">
        <span class="text-xs font-medium text-tag-gray-fg">Foto produk (opsional)</span>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          class="sr-only"
          onChange={handleFileChange}
        />
        <div class="flex items-center gap-3 rounded-xl border border-line bg-surface-alt p-3">
          {imageUrl ? (
            <img src={imageUrl} alt={name || 'Foto produk'} class="size-16 shrink-0 rounded-xl object-cover" />
          ) : (
            <div class="grid size-16 shrink-0 place-items-center rounded-xl bg-tag-gray-bg text-ink-subtle">
              <ImageIcon class="size-6" />
            </div>
          )}
          <div class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              {uploading ? 'Mengunggah...' : imageUrl ? 'Ganti Foto' : 'Pilih Foto'}
            </Button>
            {imageUrl && (
              <Button variant="ghost" size="sm" disabled={uploading} onClick={() => setImageUrl(null)}>
                Hapus
              </Button>
            )}
            <p class="w-full text-xs text-ink-muted">Otomatis diperkecil supaya cepat dibuka warga.</p>
          </div>
        </div>
      </div>

      <label class="col-span-2 flex flex-col gap-1.5">
        <span class="text-xs font-medium text-tag-gray-fg">Deskripsi katalog (opsional)</span>
        <textarea
          rows={2}
          maxLength={240}
          value={description}
          onInput={(e) => setDescription(e.currentTarget.value)}
          placeholder="mis. Isi 2 potong, sudah termasuk sambal"
          class={`${inputClass} resize-none`}
        />
      </label>

      <div class="col-span-2 flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-alt px-3.5 py-2">
        <div class="min-w-0">
          <p class="text-sm font-medium text-ink">Tampilkan di katalog online</p>
          <p class="text-xs text-ink-muted">Hanya muncul jika katalog toko aktif dan produk dijual.</p>
        </div>
        <Switch label="Tampilkan di katalog online" checked={showInCatalog} onChange={setShowInCatalog} />
      </div>

      {error && (
        <Alert tone="error" class="col-span-2">
          {error}
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={submitting || uploading} class="col-span-2">
        {submitting ? 'Menyimpan...' : 'Simpan'}
      </Button>
    </form>
  );
}
