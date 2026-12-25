import { useStore } from '@nanostores/preact';
import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { CheckIcon, DownloadIcon, LogoutIcon } from '@/components/icons';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import { updateProfile, type Profile } from '@/features/auth/profile';
import { currentUser, signOut } from '@/features/auth/session';
import StoreForm from '@/features/auth/StoreForm';
import { clearCart, lastTransaction } from '@/features/cart/cartStore';
import { connectPrinter, isBluetoothPrintingSupported, printerConnected } from '@/features/printer/printer';
import PrinterStatus from '@/features/printer/PrinterStatus';
import { appInstalled, canInstallApp, promptInstallApp } from '@/features/pwa/installStore';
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
      <AppInstallSection />
      <PrinterSection />
      <AccountSection />
    </div>
  );
}

function AppInstallSection() {
  const installed = useStore(appInstalled);
  const installable = useStore(canInstallApp);
  const [installing, setInstalling] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const handleInstall = async () => {
    setInstalling(true);
    setStatusNote(null);
    const outcome = await promptInstallApp();
    setInstalling(false);
    if (outcome === 'accepted') {
      setStatusNote('Aplikasi sedang dipasang. Cek layar utama atau daftar semua aplikasi (App Drawer).');
    } else if (outcome === 'dismissed') {
      setStatusNote('Pemasangan dibatalkan. Anda bisa mencoba lagi kapan saja.');
    }
  };

  return (
    <Section
      title="Aplikasi di HP (PWA)"
      description="Pasang Sahma.id di HP agar bisa dibuka cepat tanpa browser dan tetap berjalan saat offline."
    >
      {installed ? (
        <div class="flex items-center gap-2 text-sm font-medium text-brand">
          <CheckIcon class="size-4 shrink-0" />
          <span>Aplikasi sudah terpasang di perangkat ini.</span>
        </div>
      ) : installable ? (
        <div class="flex flex-col gap-2">
          <Button class="self-start" disabled={installing} onClick={handleInstall}>
            <DownloadIcon class="size-4" />
            {installing ? 'Memasang...' : 'Install Aplikasi ke HP'}
          </Button>
          <p class="text-xs text-ink-muted">
            Jika setelah install ikon belum muncul di layar depan, cek daftar semua aplikasi (App Drawer) lalu seret ke layar utama.
          </p>
        </div>
      ) : (
        <div class="space-y-1.5 text-xs leading-relaxed text-ink-muted">
          <p>
            Tombol install otomatis sedang tidak tersedia (biasanya karena aplikasi sudah terpasang di{' '}
            <strong class="text-ink">App Drawer</strong> atau belum dibuka langsung di Chrome/Safari).
          </p>
          <p>
            <strong class="text-ink">Chrome Android:</strong> ketuk menu <strong class="text-ink">⋮</strong> →{' '}
            <strong class="text-ink">Tambahkan ke layar utama / Install aplikasi</strong>. Di Xiaomi/Oppo/Vivo, pastikan
            izin <strong class="text-ink">Pintasan layar utama</strong> untuk Chrome sudah aktif.
          </p>
        </div>
      )}
      {statusNote && <Alert tone="success">{statusNote}</Alert>}
    </Section>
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
