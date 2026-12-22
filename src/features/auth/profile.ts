import { atom } from 'nanostores';
import { sanitizePaymentMethods, type CatalogPaymentMethod } from '@/features/catalog/catalogUtils';
import { supabase } from '@/lib/supabase';

export interface Profile {
  id: string;
  store_name: string;
  address: string | null;
  role: 'owner' | 'cashier';
  owner_id: string | null;
  display_name: string | null;
  slug: string | null;
  whatsapp: string | null;
  catalog_enabled: boolean;
  catalog_note: string | null;
  catalog_payment_methods: CatalogPaymentMethod[];
  catalog_qris_url: string | null;
  catalog_transfer_info: string | null;
}

type ProfileState =
  | { status: 'loading' }
  | { status: 'missing' } // sudah masuk, tetapi belum punya toko
  | { status: 'error' }
  | { status: 'ready'; profile: Profile };

export const profileState = atom<ProfileState>({ status: 'loading' });

const CACHE_KEY = 'sahma-pos-profile';

function readCache(userId: string): Profile | null {
  try {
    const cached: Profile | null = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    return cached?.id === userId
      ? {
          ...cached,
          slug: cached.slug ?? null,
          whatsapp: cached.whatsapp ?? null,
          catalog_enabled: cached.catalog_enabled ?? false,
          catalog_note: cached.catalog_note ?? null,
          catalog_payment_methods: sanitizePaymentMethods(cached.catalog_payment_methods),
          catalog_qris_url: cached.catalog_qris_url ?? null,
          catalog_transfer_info: cached.catalog_transfer_info ?? null,
        }
      : null;
  } catch {
    return null;
  }
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const profile: Profile = {
    ...data,
    display_name: data.display_name ?? null,
    slug: data.slug ?? null,
    whatsapp: data.whatsapp ?? null,
    catalog_enabled: Boolean(data.catalog_enabled),
    catalog_note: data.catalog_note ?? null,
    catalog_payment_methods: sanitizePaymentMethods(data.catalog_payment_methods),
    catalog_qris_url: data.catalog_qris_url ?? null,
    catalog_transfer_info: data.catalog_transfer_info ?? null,
  };
  if (profile.role !== 'cashier' || !profile.owner_id) return profile;

  // Struk kasir memakai nama & alamat toko terbaru milik pemilik.
  const store = await supabase
    .from('profiles')
    .select('store_name, address')
    .eq('id', profile.owner_id)
    .maybeSingle();
  if (store.error) throw store.error;
  return { ...profile, ...store.data };
}

let latestRequest = 0;

// Profil tersimpan ditampilkan lebih dulu supaya aplikasi langsung terbuka, termasuk saat offline.
export async function loadProfile(userId: string): Promise<void> {
  const request = ++latestRequest;
  const cached = readCache(userId);
  profileState.set(cached ? { status: 'ready', profile: cached } : { status: 'loading' });

  try {
    const profile = await fetchProfile(userId);
    if (request !== latestRequest) return;
    if (profile) {
      localStorage.setItem(CACHE_KEY, JSON.stringify(profile));
      profileState.set({ status: 'ready', profile });
    } else {
      clearProfile();
      profileState.set({ status: 'missing' });
    }
  } catch (error) {
    if (request !== latestRequest) return;
    console.error('Gagal memuat profil toko:', error);
    if (!cached) profileState.set({ status: 'error' });
  }
}

export async function createProfile(userId: string, storeName: string, address?: string): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .insert({ id: userId, store_name: storeName, address: address || null, role: 'owner' });
  if (error) throw error;
  await loadProfile(userId);
}

export async function updateProfile(userId: string, input: { store_name: string; address?: string }): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({ store_name: input.store_name, address: input.address || null })
    .eq('id', userId);
  if (error) throw error;
  await loadProfile(userId);
}

export interface CatalogSettingsInput {
  slug: string | null;
  whatsapp: string | null;
  catalog_enabled: boolean;
  catalog_note: string | null;
  catalog_payment_methods: CatalogPaymentMethod[];
  catalog_qris_url: string | null;
  catalog_transfer_info: string | null;
}

export async function updateCatalogSettings(userId: string, input: CatalogSettingsInput): Promise<void> {
  const { error } = await supabase
    .from('profiles')
    .update({
      slug: input.slug,
      whatsapp: input.whatsapp,
      catalog_enabled: input.catalog_enabled,
      catalog_note: input.catalog_note,
      catalog_payment_methods: input.catalog_payment_methods,
      catalog_qris_url: input.catalog_qris_url,
      catalog_transfer_info: input.catalog_transfer_info,
    })
    .eq('id', userId);
  if (error) {
    if (error.code === '23505') {
      throw new Error('Link toko ini sudah dipakai toko lain. Coba nama lain.');
    }
    throw error;
  }
  await loadProfile(userId);
}

export function clearProfile(): void {
  latestRequest++;
  localStorage.removeItem(CACHE_KEY);
  profileState.set({ status: 'loading' });
}

// Data toko (produk, transaksi) selalu tercatat atas nama pemilik, termasuk saat kasir yang login.
export function storeOwnerId(profile: Profile): string {
  return profile.role === 'cashier' && profile.owner_id ? profile.owner_id : profile.id;
}
