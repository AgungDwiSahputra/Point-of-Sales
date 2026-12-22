export interface ActionResult {
  ok: boolean;
  error?: string;
}

interface ErrorLike {
  message?: string;
  code?: string;
}

const NETWORK_ERROR = /failed to fetch|networkerror|load failed|network request failed/i;

const KNOWN_MESSAGES: [RegExp, string][] = [
  [NETWORK_ERROR, 'Tidak ada koneksi internet. Coba lagi setelah tersambung.'],
  [/invalid login credentials/i, 'Email atau password salah.'],
  [/email not confirmed/i, 'Email belum dikonfirmasi. Cek kotak masuk Anda.'],
  [/rate limit/i, 'Terlalu banyak percobaan. Tunggu beberapa saat lalu coba lagi.'],
  [/password should be at least/i, 'Password minimal 6 karakter.'],
];

// Fungsi database belum ada = migrasi Supabase belum dijalankan untuk versi aplikasi ini.
const FUNCTION_NOT_FOUND = 'PGRST202';

// Error dari database selalu membawa kode; tanpa kode berarti permintaannya tidak sampai (jaringan/gateway).
export function isRetryable(error: ErrorLike): boolean {
  return !error.code || error.code === FUNCTION_NOT_FOUND;
}

export function describeError(error: unknown, fallback = 'Terjadi kesalahan. Coba lagi.'): string {
  const { message = '', code } = (error ?? {}) as ErrorLike;
  if (code === FUNCTION_NOT_FOUND) return 'Database belum diperbarui untuk versi aplikasi ini.';
  return KNOWN_MESSAGES.find(([pattern]) => pattern.test(message))?.[1] ?? (message || fallback);
}
