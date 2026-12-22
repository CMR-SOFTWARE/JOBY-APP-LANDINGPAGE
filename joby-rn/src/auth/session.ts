import type { User } from '@supabase/supabase-js';
import { supabase } from '../config/supabase';

let cachedUser: User | null = null;
let initDone = false;

export function initAuthListener(): void {
  if (initDone) return;
  initDone = true;

  supabase.auth.onAuthStateChange((_event, session) => {
    cachedUser = session?.user ?? null;
  });

  void supabase.auth.getSession().then(({ data: { session } }) => {
    cachedUser = session?.user ?? null;
  });
}

/** Usuario actual (cache actualizado por onAuthStateChange). */
export function getAuthUser(): User | null {
  return cachedUser;
}

export async function refreshAuthUser(): Promise<User | null> {
  const { data: { session } } = await supabase.auth.getSession();
  cachedUser = session?.user ?? null;
  return cachedUser;
}
