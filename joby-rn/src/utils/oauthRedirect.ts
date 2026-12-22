/**
 * Extrae el `code` PKCE de la URL de retorno OAuth (Supabase + Google).
 * En Android a veces viene en el fragment (#) o el esquema custom rompe `new URL()`.
 */
export function parseOAuthCodeFromUrl(url: string): string | null {
  if (!url || typeof url !== 'string') return null;
  let u = url.trim();
  try {
    u = decodeURIComponent(u);
  } catch {
    /* usar raw */
  }
  const m = u.match(/(?:^|[?&#])code=([^&#]+)/);
  if (!m?.[1]) return null;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' '));
  } catch {
    return m[1];
  }
}

export function parseOAuthErrorFromUrl(url: string): string | null {
  if (!url) return null;
  const m = url.match(/(?:^|[?&#])error_description=([^&#]+)/);
  if (m?.[1]) {
    try {
      return decodeURIComponent(m[1].replace(/\+/g, ' '));
    } catch {
      return m[1];
    }
  }
  const e = url.match(/(?:^|[?&#])error=([^&#]+)/);
  if (e?.[1]) {
    try {
      return decodeURIComponent(e[1]);
    } catch {
      return e[1];
    }
  }
  return null;
}

export function parseOAuthTokensFromUrl(
  url: string
): { access_token?: string; refresh_token?: string } {
  if (!url) return {};
  const access = url.match(/(?:^|[?&#])access_token=([^&#]+)/)?.[1];
  const refresh = url.match(/(?:^|[?&#])refresh_token=([^&#]+)/)?.[1];
  const decode = (value?: string) => {
    if (!value) return undefined;
    try {
      return decodeURIComponent(value.replace(/\+/g, ' '));
    } catch {
      return value;
    }
  };
  return {
    access_token: decode(access),
    refresh_token: decode(refresh),
  };
}
