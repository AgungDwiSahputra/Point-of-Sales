import { liveQuery } from 'dexie';
import { useEffect, useState } from 'preact/hooks';

// Membaca cache Dexie secara reaktif: komponen dirender ulang saat tabel yang dibaca berubah.
export function useLiveQuery<T>(query: () => Promise<T>, deps: readonly unknown[], initial: T): T {
  const [value, setValue] = useState(initial);

  useEffect(() => {
    const subscription = liveQuery(query).subscribe({
      next: setValue,
      error: (err) => console.error('Gagal membaca data lokal:', err),
    });
    return () => subscription.unsubscribe();
  }, deps);

  return value;
}
