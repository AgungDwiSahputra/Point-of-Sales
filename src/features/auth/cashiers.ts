import { supabase } from '@/lib/supabase';

export interface Cashier {
  id: string;
  display_name: string | null;
}

export interface CashierInvite {
  code: string;
  expires_at: string;
}

export async function fetchCashiers(ownerId: string): Promise<Cashier[]> {
  const { data, error } = await supabase.from('profiles').select('*').eq('owner_id', ownerId).eq('role', 'cashier');
  if (error) throw error;
  return data;
}

export async function createCashierInvite(): Promise<CashierInvite> {
  const { data, error } = await supabase.rpc('create_cashier_invite').single<CashierInvite>();
  if (error) throw error;
  return data;
}

export async function removeCashier(cashierId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_cashier', { p_cashier_id: cashierId });
  if (error) throw error;
}

export async function joinStore(code: string, displayName: string): Promise<void> {
  const { error } = await supabase.rpc('join_store', { p_code: code, p_display_name: displayName });
  if (error) throw error;
}
