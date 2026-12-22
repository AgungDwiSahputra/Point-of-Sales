import { useStore } from '@nanostores/preact';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { LogoutIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { updateProfile, type Profile } from '@/features/auth/profile';
import { currentUser, signOut } from '@/features/auth/session';
import StoreForm from '@/features/auth/StoreForm';
import { clearCart, lastTransaction } from '@/features/cart/cartStore';
import { connectPrinter, isBluetoothPrintingSupported, printerConnected } from '@/features/printer/printer';
import PrinterStatus from '@/features/printer/PrinterStatus';
import CashierSection from './CashierSection';
import CatalogSection from './CatalogSection';

export default function SettingsPage({ profile }: { profile: Profile }) {
  return (
    <div class="grid max-w-3xl gap-4">
      {profile.role === 'owner' && (
        <>
          <StoreSection profile={profile} />
          <Section
            title="Katalog online"
            description="Bagikan satu link toko ke grup WhatsApp supaya warga bisa melihat menu dan langsung memesan."
          >
            <CatalogSection profile={profile} />
          </Section>
          <Section title="Kasir" description="Kasir bisa berjualan, tetapi tidak bisa mengubah produk atau melihat laporan.">
            <CashierSection ownerId={profile.id} />
          </Section>
        </>
      )}
      <PrinterSection />
      <AccountSection />
    </div>
  );
}

interface SectionProps {
  title: string;
  description?: string;
  children: ComponentChildren;
}

function Section({ title, description, children }: SectionProps) {
  return (
    <Card class="flex flex-col gap-4 p-4 sm:p-6">
      <div>
        <h2 class="text-base font-semibold">{title}</h2>
        {description && <p class="mt-1 text-sm text-ink-muted">{description}</p>}
      </div>
      {children}
    </Card>
  );
}

function StoreSection({ profile }: { profile: Profile }) {
  const [saved, setSaved] = useState(false);

  return (
    <Section title="Profil toko" description="Nama dan alamat ini tercetak di struk.">
      <StoreForm
        initial={{ storeName: profile.store_name, address: profile.address ?? '' }}
        submitLabel="Simpan"
        onSubmit={async ({ storeName, address }) => {
          setSaved(false);
          await updateProfile(profile.id, { store_name: storeName, address });
          setSaved(true);
        }}
      />
      {saved && <Alert tone="success">Profil toko tersimpan.</Alert>}
    </Section>
  );
}

function PrinterSection() {
  const connected = useStore(printerConnected);
  const [error, setError] = useState<string | null>(null);

  const connect = async () => {
    setError(null);
    const result = await connectPrinter();
    if (!result.ok) setError(result.error ?? 'Gagal menyambungkan printer');
  };

  return (
    <Section title="Printer struk">
      <PrinterStatus />
      {error && <Alert tone="error">{error}</Alert>}
      {isBluetoothPrintingSupported() && !connected && (
        <Button variant="secondary" class="self-start" onClick={connect}>
          Sambungkan Printer
        </Button>
      )}
    </Section>
  );
}

function AccountSection() {
  const user = useStore(currentUser);
  const [error, setError] = useState<string | null>(null);

  const handleSignOut = async () => {
    const message = await signOut();
    if (message) {
      setError(message);
      return;
    }
    // Perangkat bisa dipakai pengguna berikutnya; transaksi yang belum terkirim tetap tersimpan.
    lastTransaction.set(null);
    await clearCart();
  };

  return (
    <Section title="Akun" description={user?.email}>
      {error && <Alert tone="error">{error}</Alert>}
      <Button variant="dangerOutline" class="self-start" onClick={handleSignOut}>
        <LogoutIcon class="size-4" />
        Keluar
      </Button>
    </Section>
  );
}
