import { expect, it } from 'vitest';
import { describeError, isRetryable } from './errors';

it('menerjemahkan error umum dan meneruskan pesan dari database', () => {
  expect(describeError({ message: 'TypeError: Failed to fetch' })).toMatch(/koneksi internet/);
  expect(describeError({ message: 'Invalid login credentials' })).toBe('Email atau password salah.');
  expect(describeError({ message: 'Nama kasir wajib diisi.', code: 'P0001' })).toBe('Nama kasir wajib diisi.');
  expect(describeError(null, 'Gagal')).toBe('Gagal');
});

it('membedakan gangguan jaringan dari penolakan database', () => {
  expect(isRetryable({ message: 'Failed to fetch', code: '' })).toBe(true);
  expect(isRetryable({ message: 'x', code: 'PGRST202' })).toBe(true);
  expect(isRetryable({ message: 'x', code: '42501' })).toBe(false);
});
