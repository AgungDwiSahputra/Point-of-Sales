import { describe, expect, it } from 'vitest';
import { presetRange, toIsoBounds } from './dateRange';

describe('presetRange', () => {
  const wednesday = new Date(2026, 6, 15, 10, 30);

  it('hari ini', () => {
    expect(presetRange('today', wednesday)).toEqual({ from: '2026-07-15', to: '2026-07-15' });
  });

  it('kemarin melewati batas bulan', () => {
    expect(presetRange('yesterday', new Date(2026, 7, 1, 9))).toEqual({ from: '2026-07-31', to: '2026-07-31' });
  });

  it('minggu ini dimulai hari Senin', () => {
    expect(presetRange('week', wednesday)).toEqual({ from: '2026-07-13', to: '2026-07-15' });
  });

  it('bulan ini dimulai tanggal 1', () => {
    expect(presetRange('month', wednesday)).toEqual({ from: '2026-07-01', to: '2026-07-15' });
  });

  it('hari Minggu masih termasuk minggu yang dimulai Senin sebelumnya', () => {
    expect(presetRange('week', new Date(2026, 6, 19, 20))).toEqual({ from: '2026-07-13', to: '2026-07-19' });
  });
});

it('toIsoBounds mencakup satu hari penuh waktu lokal (WIB)', () => {
  expect(toIsoBounds({ from: '2026-07-15', to: '2026-07-15' })).toEqual({
    fromIso: '2026-07-14T17:00:00.000Z',
    toIso: '2026-07-15T16:59:59.999Z',
  });
});
