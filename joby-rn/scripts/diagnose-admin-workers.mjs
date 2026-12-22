/**
 * Diagnóstico cross-project: login admin en proyecto CLIENTE → invoke admin-workers (trabajadores).
 *
 * Uso:
 *   node scripts/diagnose-admin-workers.mjs admin@joby.com "tu_password"
 *
 * Lee .env (cliente) y .env.migrate (worker anon si hace falta).
 */
import { readFileSync, existsSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');

function loadEnvFile(name) {
  const p = resolve(root, name);
  if (!existsSync(p)) return;
  for (const line of readFileSync(p, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i < 0) continue;
    const k = t.slice(0, i).trim();
    const v = t.slice(i + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvFile('.env');
loadEnvFile('.env.migrate');

const email = process.argv[2]?.trim();
const password = process.argv[3];

const clientUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const clientAnon = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
const workerUrl = process.env.EXPO_PUBLIC_WORKER_SUPABASE_URL;
let workerAnon =
  process.env.EXPO_PUBLIC_WORKER_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZvYnh4dm5jeG92aHd4bG56Z3poIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4MjgwMTMsImV4cCI6MjA5MjQwNDAxM30.O7Pj8H1Ba5ZOGfQr7fFTMtYV-YK5uYO3QLPjvC2Fadg';

if (!clientUrl || !clientAnon || !workerUrl) {
  console.error('Faltan EXPO_PUBLIC_SUPABASE_* o EXPO_PUBLIC_WORKER_SUPABASE_URL en .env');
  process.exit(1);
}

if (!email || !password) {
  console.error('Uso: node scripts/diagnose-admin-workers.mjs <email_admin> <password>');
  process.exit(1);
}

// eas.json usa JWT legacy; .env local puede tener sb_publishable (no sirve para invoke)
if (workerAnon.startsWith('sb_publishable_')) {
  console.warn(
    '⚠ EXPO_PUBLIC_WORKER_SUPABASE_ANON_KEY en .env es sb_publishable_; usando anon JWT de eas.json para invoke.'
  );
  workerAnon =
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZvYnh4dm5jeG92aHd4bG56Z3poIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzY4MjgwMTMsImV4cCI6MjA5MjQwNDAxM30.O7Pj8H1Ba5ZOGfQr7fFTMtYV-YK5uYO3QLPjvC2Fadg';
}

const client = createClient(clientUrl, clientAnon, {
  auth: { persistSession: false, autoRefreshToken: false },
});

console.log('→ Login proyecto CLIENTE:', clientUrl);
const { data: signIn, error: signErr } = await client.auth.signInWithPassword({ email, password });
if (signErr) {
  console.error('❌ Login cliente falló:', signErr.message);
  process.exit(1);
}
const token = signIn.session?.access_token;
if (!token) {
  console.error('❌ Sin access_token tras login');
  process.exit(1);
}
console.log('✓ Login OK, uid:', signIn.user?.id);

console.log('→ GET /auth/v1/user (cliente) con JWT recién emitido...');
const userRes = await fetch(`${clientUrl.replace(/\/+$/, '')}/auth/v1/user`, {
  headers: { Authorization: `Bearer ${token}`, apikey: clientAnon },
});
const userBody = await userRes.text();
console.log(`  status ${userRes.status}:`, userBody.slice(0, 200));
if (!userRes.ok) {
  console.error('❌ El JWT no valida en el proyecto cliente (revisá anon key / URL).');
  process.exit(1);
}

console.log('→ POST admin-workers (proyecto trabajadores)...');
const fnUrl = `${workerUrl.replace(/\/+$/, '')}/functions/v1/admin-workers`;
const fnRes = await fetch(fnUrl, {
  method: 'POST',
  headers: {
    apikey: workerAnon,
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ action: 'list_pending' }),
});
const fnText = await fnRes.text();
console.log(`  status ${fnRes.status}:`, fnText.slice(0, 500));

if (fnRes.ok) {
  console.log('\n✅ admin-workers respondió OK. El panel debería cargar con build + deploy actualizados.');
  process.exit(0);
}

if (fnRes.status === 401 && fnText.includes('JWT')) {
  console.error(`
❌ La función en producción rechaza el JWT del cliente.
   Causas habituales:
   1) La sesión venció: volvé a ingresar.
   2) Falta publicar admin-workers: npm run deploy:admin-workers
`);
}

if (fnRes.status === 403) {
  console.error('❌ JWT válido pero ADMIN_EMAILS en la función no incluye:', email);
}

process.exit(fnRes.ok ? 0 : 1);
