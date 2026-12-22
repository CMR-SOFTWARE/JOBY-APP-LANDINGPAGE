/**
 * Sincroniza usuarios de Authentication para trabajadores a partir de user_passwords + workers.
 *
 * Uso:
 *   node scripts/sync-worker-auth-users.mjs --dry-run
 *   node scripts/sync-worker-auth-users.mjs
 *
 * Requiere:
 *   - SUPABASE_SERVICE_ROLE_KEY
 *   - SUPABASE_URL o EXPO_PUBLIC_WORKER_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_URL
 */

import { existsSync, readFileSync } from 'fs';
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
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnvFile(new URL('../.env.migrate', import.meta.url));
loadEnvFile(new URL('../.env', import.meta.url));

const isDryRun = process.argv.includes('--dry-run');
const BATCH_SIZE = 1000;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

async function listAllAuthUsersByEmail(adminClient) {
  const map = new Map();
  let page = 1;
  for (;;) {
    const { data, error } = await adminClient.auth.admin.listUsers({
      page,
      perPage: BATCH_SIZE,
    });
    if (error) throw error;
    const users = data?.users || [];
    for (const user of users) {
      const email = normalizeEmail(user.email);
      if (email) map.set(email, user.id);
    }
    if (users.length < BATCH_SIZE) break;
    page += 1;
  }
  return map;
}

async function main() {
  const url =
    process.env.EXPO_PUBLIC_WORKER_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.EXPO_PUBLIC_SUPABASE_URL;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRole) {
    console.error(
      'Faltan variables de entorno. Necesitás SUPABASE_SERVICE_ROLE_KEY y URL (SUPABASE_URL o EXPO_PUBLIC_WORKER_SUPABASE_URL).'
    );
    process.exit(1);
  }

  const supabase = createClient(url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const [{ data: workers, error: workersErr }, { data: userPasswords, error: passwordsErr }] =
    await Promise.all([
      supabase.from('workers').select('email'),
      supabase.from('user_passwords').select('email,password'),
    ]);

  if (workersErr) throw workersErr;
  if (passwordsErr) throw passwordsErr;

  const workerEmails = new Set(
    (workers || []).map((row) => normalizeEmail(row.email)).filter(Boolean)
  );

  const passwordByEmail = new Map();
  for (const row of userPasswords || []) {
    const email = normalizeEmail(row.email);
    const password = String(row.password || '');
    if (!email || !password) continue;
    if (password.length < 6) continue;
    passwordByEmail.set(email, password);
  }

  const targetEmails = Array.from(workerEmails).filter((email) => passwordByEmail.has(email));
  const authEmailMap = await listAllAuthUsersByEmail(supabase);

  const missing = targetEmails.filter((email) => !authEmailMap.has(email));
  const already = targetEmails.length - missing.length;

  console.log('--- Sync worker auth users ---');
  console.log(`Workers con email: ${workerEmails.size}`);
  console.log(`Con password utilizable en user_passwords: ${targetEmails.length}`);
  console.log(`Ya existentes en auth.users: ${already}`);
  console.log(`Faltantes a crear: ${missing.length}`);
  console.log(`Modo: ${isDryRun ? 'DRY RUN (sin cambios)' : 'REAL (crea usuarios)'}`);

  if (missing.length === 0) {
    console.log('Nada para crear. Base consistente.');
    process.exit(0);
  }

  let created = 0;
  let failed = 0;

  for (const email of missing) {
    const password = passwordByEmail.get(email);
    if (!password) continue;

    if (isDryRun) {
      console.log(`[dry-run] crearía usuario: ${email}`);
      continue;
    }

    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (error) {
      failed += 1;
      console.error(`[error] ${email}: ${error.message}`);
      continue;
    }

    created += 1;
    console.log(`[ok] creado: ${data.user?.email || email}`);
  }

  if (isDryRun) {
    console.log(`Dry run finalizado. Usuarios a crear: ${missing.length}`);
    process.exit(0);
  }

  console.log('--- Resultado ---');
  console.log(`Creados: ${created}`);
  console.log(`Fallidos: ${failed}`);
}

main().catch((error) => {
  console.error(error?.message || error);
  process.exit(1);
});

