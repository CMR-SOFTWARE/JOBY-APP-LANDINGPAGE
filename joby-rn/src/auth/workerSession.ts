import type { User } from '@supabase/supabase-js';
import { workerSupabase } from '../config/supabase';

let cachedWorkerUser: User | null = null;
let initDone = false;

export function initWorkerAuthListener(): void {
  if (initDone) return;
  initDone = true;

  workerSupabase.auth.onAuthStateChange((_event, session) => {
    cachedWorkerUser = session?.user ?? null;
  });

  void workerSupabase.auth.getSession().then(({ data: { session } }) => {
    cachedWorkerUser = session?.user ?? null;
  });
}

export function getWorkerAuthUser(): User | null {
  return cachedWorkerUser;
}

export async function refreshWorkerAuthUser(): Promise<User | null> {
  const {
    data: { session },
  } = await workerSupabase.auth.getSession();
  cachedWorkerUser = session?.user ?? null;
  return cachedWorkerUser;
}
