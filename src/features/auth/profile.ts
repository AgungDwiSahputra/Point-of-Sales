import { atom } from 'nanostores';
import { supabase } from '@/lib/supabase';

export interface Profile {
  id: string;
  store_name: string;
  address: string | null;
  role: 'owner' | 'cashier';
  owner_id: string | null;
  display_name: string | null;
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
    return cached?.id === userId ? cached : null;
  } catch {
    return null;
  }
}

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  if (!data) return null;

  const profile: Profile = { ...data, display_name: data.display_name ?? null };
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

export function clearProfile(): void {
  latestRequest++;
  localStorage.removeItem(CACHE_KEY);
  profileState.set({ status: 'loading' });
}

// Data toko (produk, transaksi) selalu tercatat atas nama pemilik, termasuk saat kasir yang login.
export function storeOwnerId(profile: Profile): string {
  return profile.role === 'cashier' && profile.owner_id ? profile.owner_id : profile.id;
}
