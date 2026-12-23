import { useStore } from '@nanostores/preact';
import { useEffect, useState } from 'preact/hooks';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';
import AuthShell from '@/features/auth/AuthShell';
import LoginForm from '@/features/auth/LoginForm';
import OnboardingForm from '@/features/auth/OnboardingForm';
import { clearProfile, loadProfile, profileState, storeOwnerId, type Profile } from '@/features/auth/profile';
import { currentUser, sessionLoading, signOut } from '@/features/auth/session';
import CashierPage from '@/features/cart/CashierPage';
import { loadOrderIntoCart } from '@/features/cart/cartStore';
import {
  changeOnlineOrderStatus,
  newOrderCount,
  startOnlineOrdersSync,
} from '@/features/orders/onlineOrdersStore';
import type { OnlineOrder } from '@/features/orders/ordersApi';
import OrdersPage from '@/features/orders/OrdersPage';
import { refreshCatalog } from '@/features/products/productCache';
import ProductsPage from '@/features/products/ProductsPage';
import ReportsPage from '@/features/reports/ReportsPage';
import SettingsPage from '@/features/settings/SettingsPage';
import { startSyncEngine } from '@/lib/sync';
import AppShell from './AppShell';
import type { View } from './navigation';
import SyncBanner from './SyncBanner';

export default function PosApp() {
  const user = useStore(currentUser);
  const loadingSession = useStore(sessionLoading);
  const state = useStore(profileState);
  const userId = user?.id;

  useEffect(() => {
    if (loadingSession) return; // profil tersimpan jangan terhapus sebelum sesi selesai dibaca
    if (userId) void loadProfile(userId);
    else clearProfile();
  }, [userId, loadingSession]);

  if (!loadingSession && !userId) return <LoginForm />;

  if (loadingSession || !userId || state.status === 'loading') {
    return (
      <AuthShell>
        <Spinner />
      </AuthShell>
    );
  }

  if (state.status === 'error') {
    return (
      <AuthShell title="Profil toko belum bisa dimuat" subtitle="Periksa koneksi internet Anda, lalu coba lagi.">
        <div class="flex flex-col gap-2">
          <Button onClick={() => loadProfile(userId)}>Coba lagi</Button>
          <Button variant="ghost" onClick={() => signOut()}>
            Keluar
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (state.status === 'missing') return <OnboardingForm userId={userId} />;

  return <AuthenticatedApp key={userId} profile={state.profile} />;
}

function AuthenticatedApp({ profile }: { profile: Profile }) {
  const [view, setView] = useState<View>('kasir');
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const unreadOrders = useStore(newOrderCount);
  const userId = profile.id;
  const storeId = storeOwnerId(profile);

  useEffect(() => {
    const stopSync = startSyncEngine({ userId, storeId });
    const stopOrders = startOnlineOrdersSync(storeId);
    const refresh = async () => setCatalogError(await refreshCatalog(storeId));
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };

    void refresh();
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      stopSync();
      stopOrders();
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [userId, storeId]);

  const handleProcessOrder = async (order: OnlineOrder): Promise<string | null> => {
    if (navigator.onLine) {
      await refreshCatalog(storeId);
    }
    const result = await loadOrderIntoCart(order, storeId);
    if (!result.ok) return result.error ?? 'Gagal memuat pesanan ke keranjang.';

    if (order.status === 'new') {
      void changeOnlineOrderStatus(order.id, 'processing');
    }
    setView('kasir');
    window.scrollTo(0, 0);
    return null;
  };

  return (
    <AppShell
      profile={profile}
      view={view}
      badges={{ pesanan: unreadOrders }}
      onViewChange={(next) => {
        setView(next);
        window.scrollTo(0, 0);
      }}
    >
      <SyncBanner userId={userId} storeId={storeId} />
      {catalogError && (
        <Alert tone="error" class="mb-4">
          Gagal memuat produk terbaru: {catalogError}
        </Alert>
      )}

      {view === 'kasir' && <CashierPage profile={profile} />}
      {view === 'pesanan' && (
        <OrdersPage storeId={storeId} storeName={profile.store_name} onProcessOrder={handleProcessOrder} />
      )}
      {view === 'produk' && <ProductsPage storeId={storeId} />}
      {view === 'laporan' && (
        <ReportsPage storeId={storeId} store={{ name: profile.store_name, address: profile.address }} />
      )}
      {view === 'pengaturan' && <SettingsPage profile={profile} />}
    </AppShell>
  );
}
