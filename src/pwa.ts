import { registerSW } from 'virtual:pwa-register';

registerSW({ immediate: true });

// Versi lama menyimpan respons Supabase di cache ini dan menampilkannya sebagai data terbaru.
if ('caches' in window) void caches.delete('supabase-api-get');
