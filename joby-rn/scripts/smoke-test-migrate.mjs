/**
 * Prueba rápida (sin migrar): Firebase Storage lista archivos y Supabase Storage responde.
 * Desde joby-rn: npm run test:migrate-smoke
 */

import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import admin from 'firebase-admin';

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

const FIREBASE_SA_PATH = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const FIREBASE_STORAGE_BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET || 'joby-eee06.firebasestorage.app';
const SUPABASE_BUCKET = 'joby';

async function main() {
  if (!FIREBASE_SA_PATH || !existsSync(FIREBASE_SA_PATH)) {
    console.error('Falta FIREBASE_SERVICE_ACCOUNT_PATH (JSON de Firebase).');
    process.exit(1);
  }
  if (!SUPABASE_URL || !SERVICE_ROLE) {
    console.error('Falta SUPABASE_URL / EXPO_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }

  const sa = JSON.parse(readFileSync(FIREBASE_SA_PATH, 'utf8'));
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert(sa),
      storageBucket: FIREBASE_STORAGE_BUCKET,
    });
  }

  const fbBucket = admin.storage().bucket(FIREBASE_STORAGE_BUCKET);
  const [files] = await fbBucket.getFiles({ maxResults: 8, autoPaginate: false });
  console.log('Firebase bucket:', FIREBASE_STORAGE_BUCKET);
  console.log('  Primeros archivos (máx. 8):', files.map((f) => f.name).join(', ') || '(vacío)');

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data: sbList, error: sbErr } = await supabase.storage.from(SUPABASE_BUCKET).list('', {
    limit: 8,
  });
  if (sbErr) {
    console.error('Supabase Storage error:', sbErr.message);
    process.exit(1);
  }
  console.log('Supabase bucket:', SUPABASE_BUCKET);
  console.log(
    '  Raíz / primeros ítems:',
    (sbList || []).map((x) => x.name).join(', ') || '(vacío)',
  );

  console.log('\nOK: conexión Firebase + Supabase Storage.');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
