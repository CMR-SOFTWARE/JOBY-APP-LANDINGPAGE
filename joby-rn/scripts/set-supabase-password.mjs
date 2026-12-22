/**
 * Fija la contraseña de un usuario en Supabase Auth (local, con service role).
 * Uso desde joby-rn/:
 *   node scripts/set-supabase-password.mjs admin@joby.com "TuNuevaClaveSegura"
 *
 * Requiere .env.migrate con SUPABASE_SERVICE_ROLE_KEY y URL (o .env con EXPO_PUBLIC_SUPABASE_URL).
 */

import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

function loadEnvFile(fileUrl) {
  const filepath = fileURLToPath(fileUrl);
  if (!existsSync(filepath)) return;
  let raw = readFileSync(filepath, 'utf8');
  if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const k = trimmed.slice(0, eq).trim();
    let v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvFile(new URL('../.env.migrate', import.meta.url));
loadEnvFile(new URL('../.env', import.meta.url));

async function findUserByEmail(supabase, email) {
  const want = email.trim().toLowerCase();
  let page = 1;
  const perPage = 1000;
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const u = data?.users?.find((x) => (x.email || '').toLowerCase() === want);
    if (u) return u;
    if (!data?.users?.length || data.users.length < perPage) return null;
    page += 1;
  }
}

async function main() {
  const email = process.argv[2];
  const password = process.argv[3];
  if (!email || !password) {
    console.error('Uso: node scripts/set-supabase-password.mjs <email> <nueva_contraseña>');
    process.exit(1);
  }
  if (password.length < 6) {
    console.error('Supabase exige al menos 6 caracteres.');
    process.exit(1);
  }

  const url = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Falta SUPABASE_URL (o EXPO_PUBLIC_SUPABASE_URL) y SUPABASE_SERVICE_ROLE_KEY en .env.migrate');
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const user = await findUserByEmail(supabase, email);
  if (!user) {
    console.error('No hay usuario en Authentication con email:', email);
    console.error('Creá uno en Supabase → Authentication → Add user, o registrate desde la app.');
    process.exit(1);
  }

  const { data, error } = await supabase.auth.admin.updateUserById(user.id, {
    password,
    email_confirm: true,
  });
  if (error) throw error;

  console.log('Listo. Contraseña actualizada para:', data.user.email);
  console.log('Probá iniciar sesión en la app con esa misma contraseña.');
  process.exit(0);
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
