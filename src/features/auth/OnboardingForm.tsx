import { useState } from 'preact/hooks';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import SegmentedControl from '@/components/ui/SegmentedControl';
import TextField from '@/components/ui/TextField';
import { describeError } from '@/lib/errors';
import AuthShell from './AuthShell';
import { joinStore } from './cashiers';
import { createProfile, loadProfile } from './profile';
import { signOut } from './session';
import StoreForm from './StoreForm';

const ROLES = [
  { key: 'owner', label: 'Pemilik toko' },
  { key: 'cashier', label: 'Kasir' },
] as const;

export default function OnboardingForm({ userId }: { userId: string }) {
  const [role, setRole] = useState<'owner' | 'cashier'>('owner');

  return (
    <AuthShell title="Anda masuk sebagai apa?" subtitle="Satu langkah lagi sebelum mulai berjualan.">
      <div class="flex flex-col gap-4">
        <SegmentedControl label="Peran" options={ROLES} value={role} onChange={setRole} />
        {role === 'owner' ? (
          <StoreForm
            submitLabel="Simpan & Mulai"
            onSubmit={({ storeName, address }) => createProfile(userId, storeName, address)}
          />
        ) : (
          <JoinStoreForm userId={userId} />
        )}
        <Button variant="ghost" size="sm" onClick={() => signOut()}>
          Keluar
        </Button>
      </div>
    </AuthShell>
  );
}

function JoinStoreForm({ userId }: { userId: string }) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e: Event) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await joinStore(code, name);
      await loadProfile(userId);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form class="flex flex-col gap-4" onSubmit={submit}>
      <TextField label="Nama Anda" required value={name} onValue={setName} placeholder="mis. Sari" />
      <TextField
        label="Kode undangan dari pemilik toko"
        required
        autocomplete="off"
        value={code}
        onValue={setCode}
        placeholder="8 karakter"
      />
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" disabled={submitting}>
        {submitting ? 'Memproses...' : 'Gabung ke Toko'}
      </Button>
    </form>
  );
}
