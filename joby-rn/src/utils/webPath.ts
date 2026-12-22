/**
 * En la web publicada la app vive en /app. El router lo resuelve solo; esto es para las
 * direcciones que se arman a mano con `window.location`.
 */
const BASE = process.env.EXPO_BASE_URL ?? '';

export const webPath = (path: string): string => `${BASE}${path}`;
export const webUrl = (path: string): string => `${window.location.origin}${BASE}${path}`;
