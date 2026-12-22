import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: { '@': '/src' }, // relatif terhadap root project, sama dengan paths di tsconfig.json
  },
  test: {
    include: ['src/**/*.test.ts', 'supabase/tests/*.test.ts'],
    // Batas hari pada laporan mengikuti waktu lokal toko - zona dikunci supaya hasil tes sama di CI (UTC).
    env: { TZ: 'Asia/Jakarta' },
  },
});
