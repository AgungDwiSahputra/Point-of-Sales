import { isAuthRetryableFetchError, type Session } from '@supabase/supabase-js';
import { atom } from 'nanostores';
import { describeError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export interface CurrentUser {
  id: string;
  email: string;
}

export const currentUser = atom<CurrentUser | null>(null);
export const sessionLoading = atom(true);

// Token Supabase kedaluwarsa tiap jam dan tidak bisa diperbarui saat offline. Pengguna terakhir disimpan
// supaya kasir tetap bisa berjualan; server tetap menolak permintaan apa pun tanpa token yang sah.
const LAST_USER_KEY = 'sahma-pos-last-user';

function setUser(user: CurrentUser | null): void {
  if (user) localStorage.setItem(LAST_USER_KEY, JSON.stringify(user));
  else localStorage.removeItem(LAST_USER_KEY);

  if (currentUser.get()?.id !== user?.id) currentUser.set(user);
  sessionLoading.set(false);
}

function readLastUser(): CurrentUser | null {
  try {
    return JSON.parse(localStorage.getItem(LAST_USER_KEY) ?? 'null');
  } catch {
    return null;
  }
}

function toUser(session: Session): CurrentUser {
  return { id: session.user.id, email: session.user.email ?? '' };
}

async function restoreSession(): Promise<void> {
  const lastUser = readLastUser();
  // Tanpa ini layar menunggu percobaan refresh token Supabase yang bisa memakan puluhan detik saat offline.
  if (lastUser && !navigator.onLine) setUser(lastUser);

  const { data, error } = await supabase.auth.getSession();
  if (data.session) setUser(toUser(data.session));
  else if (lastUser && error && isAuthRetryableFetchError(error)) setUser(lastUser);
  else setUser(null);
}

supabase.auth.onAuthStateChange((event, session) => {
  if (session) setUser(toUser(session));
  else if (event === 'SIGNED_OUT') setUser(null);
});
void restoreSession();

export interface SignUpResult {
  error: string | null;
  // Supabase tidak mengembalikan error untuk email yang sudah terdaftar (mencegah user enumeration).
  // `identities` kosong pada respons signUp adalah satu-satunya penanda kasus ini.
  alreadyRegistered: boolean;
}

export async function signUpWithPassword(email: string, password: string): Promise<SignUpResult> {
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return { error: describeError(error), alreadyRegistered: false };
  return { error: null, alreadyRegistered: (data.user?.identities?.length ?? 0) === 0 };
}

export async function signInWithPassword(email: string, password: string): Promise<string | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? describeError(error) : null;
}

// Mengembalikan pesan error, atau null kalau berhasil.
export async function signOut(): Promise<string | null> {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  return error ? describeError(error) : null;
}
