import { useState } from 'preact/hooks';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import TextField from '@/components/ui/TextField';
import { describeError } from '@/lib/errors';

export interface StoreFormValues {
  storeName: string;
  address: string;
}

interface StoreFormProps {
  initial?: StoreFormValues;
  submitLabel: string;
  onSubmit: (values: StoreFormValues) => Promise<void>;
}

export default function StoreForm({ initial, submitLabel, onSubmit }: StoreFormProps) {
  const [storeName, setStoreName] = useState(initial?.storeName ?? '');
  const [address, setAddress] = useState(initial?.address ?? '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ storeName, address });
    } catch (err) {
      setError(describeError(err, 'Gagal menyimpan profil'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form class="flex flex-col gap-4" onSubmit={submit}>
      <TextField
        label="Nama toko"
        required
        value={storeName}
        onValue={setStoreName}
        placeholder="mis. Toko Berkah Jaya"
      />
      <TextField
        label="Alamat toko (opsional, tampil di struk)"
        value={address}
        onValue={setAddress}
        placeholder="mis. Jl. Merdeka No. 10, Bandung"
      />
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" disabled={submitting}>
        {submitting ? 'Menyimpan...' : submitLabel}
      </Button>
    </form>
  );
}
