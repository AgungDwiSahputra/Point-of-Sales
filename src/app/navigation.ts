import type { ComponentType } from 'preact';
import { BoxIcon, ChartIcon, SettingsIcon, ShoppingBagIcon } from '@/components/icons';
import type { Profile } from '@/features/auth/profile';

export type View = 'kasir' | 'produk' | 'laporan' | 'pengaturan';

export interface NavItem {
  key: View;
  label: string;
  icon: ComponentType<{ class?: string }>;
  ownerOnly?: boolean;
}

const NAV_ITEMS: readonly NavItem[] = [
  { key: 'kasir', label: 'Kasir', icon: ShoppingBagIcon },
  { key: 'produk', label: 'Produk', icon: BoxIcon, ownerOnly: true },
  { key: 'laporan', label: 'Laporan', icon: ChartIcon, ownerOnly: true },
  { key: 'pengaturan', label: 'Pengaturan', icon: SettingsIcon },
];

export function navItemsFor(role: Profile['role']): readonly NavItem[] {
  return NAV_ITEMS.filter((item) => !item.ownerOnly || role === 'owner');
}
