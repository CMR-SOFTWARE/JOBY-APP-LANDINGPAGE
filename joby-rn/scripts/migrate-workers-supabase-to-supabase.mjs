/**
 * Migra trabajadores entre dos proyectos Supabase.
 *
 * Tablas:
 * - workers
 * - user_passwords (opcional, por flag)
 *
 * Uso:
 *   node scripts/migrate-workers-supabase-to-supabase.mjs --dry-run
 *   node scripts/migrate-workers-supabase-to-supabase.mjs --execute
 *   node scripts/migrate-workers-supabase-to-supabase.mjs --execute --skip-passwords
 *
 * Env requeridas:
 *   NEW_SUPABASE_URL
 *   NEW_SUPABASE_SERVICE_ROLE_KEY
 *
 * Env origen (fallback compatibles con repo actual):
 *   OLD_SUPABASE_URL                (fallback: EXPO_PUBLIC_SUPABASE_URL)
 *   OLD_SUPABASE_SERVICE_ROLE_KEY   (fallback: SUPABASE_SERVICE_ROLE_KEY)
 */

import { existsSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const WORKERS_TABLE = 'workers';
const PASSWORDS_TABLE = 'user_passwords';
const PAGE_SIZE = 1000;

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
    const v = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!process.env[k]) process.env[k] = v;
  }
}

function loadEnv() {
  loadEnvFile(new URL('../.env.migrate', import.meta.url));
  loadEnvFile(new URL('../.env', import.meta.url));
}

function parseFlags(argv) {
  const flags = new Set(argv.slice(2));
  return {
    dryRun: flags.has('--dry-run') || !flags.has('--execute'),
    execute: flags.has('--execute'),
    skipPasswords: flags.has('--skip-passwords'),
  };
}

async function fetchAllRows(client, table) {
  const rows = [];
  let from = 0;
  for (;;) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await client.from(table).select('*').range(from, to);
    if (error) throw new Error(`[${table}] fetch failed: ${error.message}`);
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return rows;
}

function maskUrl(url) {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.hostname}`;
  } catch {
    return '(invalid-url)';
  }
}

async function upsertInChunks(client, table, rows, conflictKey) {
  let done = 0;
  for (let i = 0; i < rows.length; i += PAGE_SIZE) {
    const chunk = rows.slice(i, i + PAGE_SIZE);
    const { error } = await client.from(table).upsert(chunk, { onConflict: conflictKey });
    if (error) throw new Error(`[${table}] upsert failed: ${error.message}`);
    done += chunk.length;
  }
  return done;
}

async function main() {
  loadEnv();
  const flags = parseFlags(process.argv);

  const oldUrl = process.env.OLD_SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
  const oldKey = process.env.OLD_SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const newUrl = process.env.NEW_SUPABASE_URL;
  const newKey = process.env.NEW_SUPABASE_SERVICE_ROLE_KEY;

  if (!oldUrl || !oldKey) {
    throw new Error(
      'Faltan OLD_SUPABASE_URL/OLD_SUPABASE_SERVICE_ROLE_KEY (o fallback EXPO_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).'
    );
  }
  if (!newUrl || !newKey) {
    throw new Error('Faltan NEW_SUPABASE_URL y NEW_SUPABASE_SERVICE_ROLE_KEY.');
  }

  const oldClient = createClient(oldUrl, oldKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const newClient = createClient(newUrl, newKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log('Origen:', maskUrl(oldUrl));
  console.log('Destino:', maskUrl(newUrl));
  console.log('Modo:', flags.execute ? 'EXECUTE' : 'DRY-RUN');
  console.log('Incluir user_passwords:', flags.skipPasswords ? 'NO' : 'SI');

  const [oldWorkers, newWorkers] = await Promise.all([
    fetchAllRows(oldClient, WORKERS_TABLE),
    fetchAllRows(newClient, WORKERS_TABLE),
  ]);

  let oldPasswords = [];
  let newPasswords = [];
  if (!flags.skipPasswords) {
    [oldPasswords, newPasswords] = await Promise.all([
      fetchAllRows(oldClient, PASSWORDS_TABLE),
      fetchAllRows(newClient, PASSWORDS_TABLE),
    ]);
  }

  console.log('\nConteos actuales');
  console.log(`- ${WORKERS_TABLE} origen: ${oldWorkers.length}`);
  console.log(`- ${WORKERS_TABLE} destino: ${newWorkers.length}`);
  if (!flags.skipPasswords) {
    console.log(`- ${PASSWORDS_TABLE} origen: ${oldPasswords.length}`);
    console.log(`- ${PASSWORDS_TABLE} destino: ${newPasswords.length}`);
  }

  if (flags.dryRun) {
    console.log('\nDry-run finalizado. No se escribieron datos.');
    return;
  }

  const workersDone = await upsertInChunks(newClient, WORKERS_TABLE, oldWorkers, 'id');
  let passwordsDone = 0;
  if (!flags.skipPasswords) {
    passwordsDone = await upsertInChunks(newClient, PASSWORDS_TABLE, oldPasswords, 'email');
  }

  const finalWorkers = await fetchAllRows(newClient, WORKERS_TABLE);
  const finalPasswords = flags.skipPasswords ? [] : await fetchAllRows(newClient, PASSWORDS_TABLE);

  console.log('\nMigracion completada');
  console.log(`- ${WORKERS_TABLE} upsert: ${workersDone}`);
  console.log(`- ${WORKERS_TABLE} destino final: ${finalWorkers.length}`);
  if (!flags.skipPasswords) {
    console.log(`- ${PASSWORDS_TABLE} upsert: ${passwordsDone}`);
    console.log(`- ${PASSWORDS_TABLE} destino final: ${finalPasswords.length}`);
  }
}

main().catch((e) => {
  console.error(e?.message || e);
  process.exit(1);
});
