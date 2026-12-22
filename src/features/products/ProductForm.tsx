import { useState } from 'preact/hooks';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import MoneyInput from '@/components/ui/MoneyInput';
import TextField from '@/components/ui/TextField';
import type { LocalProduct } from '@/lib/db';
import { createProduct, updateProduct } from './productManagement';

interface ProductFormProps {
  storeId: string;
  product: LocalProduct | null;
  onDone: () => void;
}

export default function ProductForm({ storeId, product, onDone }: ProductFormProps) {
  const [name, setName] = useState(product?.name ?? '');
  const [price, setPrice] = useState<number | null>(product?.price ?? null);
  const [stock, setStock] = useState(product ? String(product.stock) : '');
  const [sku, setSku] = useState(product?.sku ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const input = { name: name.trim(), price: price ?? 0, stock: Number(stock), sku: sku.trim() };
    const result = product ? await updateProduct(product, input) : await createProduct(storeId, input);

    setSubmitting(false);
    if (result.ok) onDone();
    else setError(result.error ?? 'Gagal menyimpan produk');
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
      {error && (
        <Alert tone="error" class="col-span-2">
          {error}
        </Alert>
      )}
      <Button type="submit" size="lg" disabled={submitting} class="col-span-2">
        {submitting ? 'Menyimpan...' : 'Simpan'}
      </Button>
    </form>
  );
}
