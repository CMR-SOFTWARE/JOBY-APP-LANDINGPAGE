import { Platform } from 'react-native';
import type { Href } from 'expo-router';

/** Pantalla a la que se vuelve después de ingresar. En web se guarda en la pestaña: Google recarga la página. */
const KEY = 'joby.returnTo';
const TTL_MS = 30 * 60 * 1000;
const HOME: Href = '/client/home';
type Saved = { workerId: string; at: number };

const tab = Platform.OS === 'web' && typeof window !== 'undefined' ? window.sessionStorage : null;
let memory: string | null = null;

const write = (value: string | null) => {
  memory = value;
  if (value === null) tab?.removeItem(KEY);
  else tab?.setItem(KEY, value);
};

export const returnToWorker = (workerId: string) => write(JSON.stringify({ workerId, at: Date.now() } satisfies Saved));
export const forgetReturn = () => write(null);

/** Destino después de ingresar como cliente. Se usa una sola vez. */
export function takeClientDestination(): Href {
  const raw = memory ?? tab?.getItem(KEY) ?? null;
  write(null);
  try {
    const saved = JSON.parse(raw ?? 'null') as Saved | null;
    if (!saved?.workerId || Date.now() - saved.at > TTL_MS) return HOME;
    return `/client/worker-profile?workerId=${encodeURIComponent(saved.workerId)}` as Href;
  } catch {
    return HOME;
  }
}
