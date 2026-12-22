# Point-of-Sales

Static POS System (Jamstack) — Astro, Tailwind CSS, Preact, Supabase, Dexie.js.

Lihat spesifikasi lengkap di [docs/PRD_POS_Static_Jamstack_v2.md](docs/PRD_POS_Static_Jamstack_v2.md).

## Commands

| Command           | Action                                       |
| :----------------- | :-------------------------------------------- |
| `npm install`       | Install dependencies                          |
| `npm run dev`       | Start local dev server at `localhost:4321`    |
| `npm run build`     | Build production site to `./dist/`            |
| `npm run preview`   | Preview build locally                         |
| `npm test`          | Unit test + tes migrasi/RLS di Postgres lokal (PGlite), tanpa menyentuh Supabase |
| `npm run check`     | Type check Astro + TypeScript                 |

## Struktur

```
src/
  app/              # Kerangka aplikasi: gerbang login, header, navigasi
  components/ui/    # Komponen dasar tanpa logika bisnis (Button, Card, TextField, ...)
  features/         # Satu folder per fitur: auth, cart, products, printer, reports, settings
  lib/              # Dipakai lintas fitur: Dexie, Supabase, sync engine, format
  styles/global.css # Design token (warna, bayangan, font)
supabase/
  migrations/       # Skema, RLS, dan fungsi database
  tests/            # Tes keamanan antar-toko dan sinkronisasi
```

Warna hanya diambil dari token di `global.css` (`bg-brand`, `text-ink-muted`, ...), bukan warna bawaan Tailwind.

## Urutan rilis

Migrasi Supabase dijalankan **sebelum** aplikasi yang membutuhkannya di-deploy. Migrasi dibuat kompatibel dengan versi aplikasi sebelumnya, jadi kasir yang belum memuat ulang tetap bisa berjualan. Jika urutannya terbalik, transaksi tetap tersimpan di perangkat dan terkirim otomatis setelah migrasi dijalankan.
