/**
 * Migración Firebase → Supabase (Auth + Firestore + Storage)
 *
 * Requisitos:
 * 1. En Supabase: ejecutar 001_joby_initial.sql y luego 002_firestore_string_ids.sql (SQL Editor).
 * 2. Descargar la clave de servicio de Firebase (Project settings → Service accounts → Generate new private key).
 * 3. Variables de entorno (archivo .env.migrate en joby-rn/ o exportar en shell):
 *
 *    FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json
 *    SUPABASE_URL=https://xxxx.supabase.co
 *    SUPABASE_SERVICE_ROLE_KEY=eyJ...   (Settings → API → service_role, NUNCA en la app)
 *
 * 4. Ejecutar desde joby-rn/:
 *    node scripts/migrate-firebase-to-supabase.mjs
 *
 * Notas:
 * - Crea usuarios en Supabase Auth con contraseña aleatoria; los usuarios deben usar
 *   "Olvidé mi contraseña" o Google para entrar (las contraseñas de Firebase no se copian).
 * - Si un email ya existe en Supabase, se reutiliza ese usuario y se mapea el UID de Firebase.
 * - Trabajadores/solicitudes que antes faltaban: el script usa d.uid (si doc.id ≠ Auth UID),
 *   email del documento y Firebase Auth getUser() para mapear. Volvé a ejecutar para upsert.
 */

import { readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { createClient } from '@supabase/supabase-js';
import admin from 'firebase-admin';
import { createInterface } from 'readline';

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

function loadEnv() {
  // Orden: .env.migrate primero (secretos de migración), luego .env (EXPO_PUBLIC_SUPABASE_URL, etc.)
  loadEnvFile(new URL('../.env.migrate', import.meta.url));
  loadEnvFile(new URL('../.env', import.meta.url));
}

loadEnv();

const FIREBASE_SA_PATH = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.EXPO_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE = process.env.SUPABASE_SERVICE_ROLE_KEY;
const FIREBASE_STORAGE_BUCKET =
  process.env.FIREBASE_STORAGE_BUCKET || 'joby-eee06.firebasestorage.app';
const SUPABASE_BUCKET = 'joby';

function tsToIso(v) {
  if (v == null) return null;
  if (typeof v.toDate === 'function') return v.toDate().toISOString();
  if (v._seconds != null) return new Date(v._seconds * 1000).toISOString();
  if (v instanceof Date) return v.toISOString();
  return null;
}

function geoToLatLng(v) {
  if (v == null) return { lat: 0, lng: 0 };
  if (typeof v.latitude === 'number' && typeof v.longitude === 'number') return { lat: v.latitude, lng: v.longitude };
  if (typeof v._latitude === 'number') return { lat: v._latitude, lng: v._longitude };
  return { lat: 0, lng: 0 };
}

function randomPassword() {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
  let s = '';
  for (let i = 0; i < 24; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

async function confirm(question) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((resolve) => rl.question(question, resolve));
  rl.close();
  return String(answer).toLowerCase().trim() === 'y' || String(answer).toLowerCase().trim() === 'sí' || String(answer).toLowerCase().trim() === 'si';
}

/** Busca usuario por email recorriendo páginas (migración / duplicados). */
async function findSupabaseUserByEmail(supabase, email) {
  const want = (email || '').trim().toLowerCase();
  if (!want) return null;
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
  if (!FIREBASE_SA_PATH || !existsSync(FIREBASE_SA_PATH)) {
    console.error('Falta FIREBASE_SERVICE_ACCOUNT_PATH apuntando al JSON de cuenta de servicio de Firebase.');
    process.exit(1);
  }
  if (!SUPABASE_URL || !SERVICE_ROLE) {
    console.error('Falta SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.');
    process.exit(1);
  }

  const sa = JSON.parse(readFileSync(FIREBASE_SA_PATH, 'utf8'));
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert(sa),
      storageBucket: FIREBASE_STORAGE_BUCKET,
    });
  }

  const db = admin.firestore();
  const bucket = admin.storage().bucket(FIREBASE_STORAGE_BUCKET);
  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log('Conectado a Firebase y Supabase.');

  const ok = await confirm(
    '¿Seguro que querés migrar? Esto inserta datos en Supabase (puede duplicar si ya migraste). Escribí y/sí: '
  );
  if (!ok) {
    console.log('Cancelado.');
    process.exit(0);
  }

  /** @type {Record<string, string>} firebaseUid -> supabase uuid */
  const uidMap = {};

  console.log('\n--- Auth: usuarios Firebase → Supabase ---');
  let nextPageToken;
  do {
    const list = await admin.auth().listUsers(1000, nextPageToken);
    for (const u of list.users) {
      const email = u.email;
      if (!email) {
        console.warn('  Omitido (sin email):', u.uid);
        continue;
      }
      try {
        const { data, error } = await supabase.auth.admin.createUser({
          email,
          password: randomPassword(),
          email_confirm: true,
          user_metadata: { firebase_uid: u.uid, migrated_from_firebase: true },
        });
        if (error) throw error;
        uidMap[u.uid] = data.user.id;
        console.log('  Creado:', email, '→', data.user.id);
      } catch (e) {
        const msg = e?.message || String(e);
        if (msg.includes('already been registered') || msg.includes('already exists')) {
          const found = await findSupabaseUserByEmail(supabase, email);
          if (found) {
            uidMap[u.uid] = found.id;
            console.log('  Ya existía:', email, '→', found.id);
          } else {
            console.error('  Error mapeando existente:', email, msg);
          }
        } else {
          console.error('  Error:', email, msg);
        }
      }
    }
    nextPageToken = list.pageToken;
  } while (nextPageToken);

  console.log('Usuarios mapeados:', Object.keys(uidMap).length);

  /**
   * Si no hay mapeo (doc distinto a UID de Auth, o usuario solo en Firestore),
   * busca/crea usuario Supabase por email (Firestore, o Firebase Auth getUser).
   */
  async function ensureMappedFirebaseUid(firebaseUid, emailHint) {
    if (!firebaseUid) return null;
    if (uidMap[firebaseUid]) return uidMap[firebaseUid];
    let email = (emailHint || '').trim();
    if (!email) {
      try {
        const fu = await admin.auth().getUser(firebaseUid);
        email = (fu.email || '').trim();
      } catch {
        /* usuario no existe en Firebase Auth */
      }
    }
    if (!email) {
      console.warn('  Sin email para UID Firebase (ni en doc ni en Auth):', firebaseUid);
      return null;
    }
    const em = email.toLowerCase();
    let found = await findSupabaseUserByEmail(supabase, em);
    if (found) {
      uidMap[firebaseUid] = found.id;
      console.log('  Mapeo tardío por email:', em, '→', found.id);
      return found.id;
    }
    try {
      const { data, error } = await supabase.auth.admin.createUser({
        email: em,
        password: randomPassword(),
        email_confirm: true,
        user_metadata: { firebase_uid: firebaseUid, migrated_late: true },
      });
      if (error) {
        if (String(error.message || '').includes('already')) {
          found = await findSupabaseUserByEmail(supabase, em);
          if (found) {
            uidMap[firebaseUid] = found.id;
            return found.id;
          }
        }
        console.error('  createUser (mapeo tardío)', em, error.message);
        return null;
      }
      uidMap[firebaseUid] = data.user.id;
      console.log('  Usuario creado (mapeo tardío):', em, '→', data.user.id);
      return data.user.id;
    } catch (e) {
      console.error('  ensureMappedFirebaseUid', firebaseUid, e?.message || e);
      return null;
    }
  }

  function mapUid(fb) {
    if (!fb) return null;
    return uidMap[fb] || null;
  }

  async function resolveSupabaseUserId(firebaseUid, emailHint) {
    const direct = mapUid(firebaseUid);
    if (direct) return direct;
    return ensureMappedFirebaseUid(String(firebaseUid), emailHint);
  }

  console.log('\n--- Firestore: areas ---');
  const areasSnap = await db.collection('areas').get();
  for (const doc of areasSnap.docs) {
    const d = doc.data();
    const row = {
      id: doc.id,
      name: d.name ?? '',
      icon: d.icon ?? '',
      description: d.description ?? '',
      image_url: d.imageUrl || d.image_url || null,
    };
    const { error } = await supabase.from('areas').upsert(row, { onConflict: 'id' });
    if (error) console.error('  areas', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: advertisements ---');
  const adsSnap = await db.collection('advertisements').get();
  for (const doc of adsSnap.docs) {
    const d = doc.data();
    const row = {
      id: doc.id,
      name: d.name ?? '',
      image_url: d.imageUrl || d.image_url || '',
      is_available: d.isAvailable !== false,
      is_external_url: !!d.isExternalUrl,
      link: d.link ?? null,
      phone_number: d.phoneNumber ?? null,
    };
    const { error } = await supabase.from('advertisements').upsert(row, { onConflict: 'id' });
    if (error) console.error('  ads', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: users (client_profiles) ---');
  const usersSnap = await db.collection('users').get();
  for (const doc of usersSnap.docs) {
    const d = doc.data();
    const fbUid = String(d.uid || doc.id || '').trim();
    let newId = mapUid(fbUid);
    if (!newId) newId = await resolveSupabaseUserId(fbUid, d.email || d.Email);
    if (!newId) {
      console.warn('  Sin mapeo Auth para users/', doc.id, '- omitido');
      continue;
    }
    const row = {
      id: newId,
      email: d.email || d.Email || null,
      display_name: d.displayName || d.display_name || null,
      photo_url: d.photoURL || d.photo_url || null,
      role: d.role === 'admin' ? 'admin' : d.role || 'user',
      created_at: tsToIso(d.createdAt) || new Date().toISOString(),
      last_login_at: tsToIso(d.lastLoginAt) || null,
    };
    const { error } = await supabase.from('client_profiles').upsert(row, { onConflict: 'id' });
    if (error) console.error('  users', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: workers ---');
  const workersSnap = await db.collection('workers').get();
  for (const doc of workersSnap.docs) {
    const d = doc.data();
    /** UID real en Firebase Auth: suele ser doc.id, a veces solo está en d.uid */
    const firebaseAuthUid = String(d.uid || d.userId || doc.id || '').trim();
    let newId = mapUid(firebaseAuthUid);
    if (!newId) newId = await resolveSupabaseUserId(firebaseAuthUid, d.email);
    if (!newId) {
      console.warn('  Sin mapeo Supabase para workers/', doc.id, 'firebaseUid=', firebaseAuthUid, '- omitido');
      continue;
    }
    let approvedByRow = d.approvedBy ?? null;
    if (approvedByRow) {
      const m = mapUid(approvedByRow) || (await resolveSupabaseUserId(String(approvedByRow), null));
      approvedByRow = m || approvedByRow;
    }
    const geo = geoToLatLng(d.location);
    const row = {
      id: newId,
      uid: newId,
      name: d.name ?? '',
      image_url: d.imageUrl || '',
      rating: typeof d.rating === 'string' ? parseFloat(d.rating) : d.rating ?? 0,
      description: d.description ?? '',
      phone: d.phone ?? '',
      email: String(d.email ?? '')
        .trim()
        .toLowerCase(),
      category: d.category ?? 'Particular',
      is_available: d.isAvailable ?? true,
      area_ids: Array.isArray(d.areaIds) ? d.areaIds : [],
      location_lat: geo.lat,
      location_lng: geo.lng,
      status: d.status != null ? String(d.status).trim().toLowerCase() : 'pending',
      rejection_reason: d.rejectionReason ?? null,
      approved_by: approvedByRow,
      processed_at: tsToIso(d.processedAt),
      created_at: tsToIso(d.createdAt),
      document: d.document ?? null,
      password: d.password ?? null,
      city: d.city ?? null,
      province: d.province ?? null,
      country: d.country ?? null,
      geohash: d.geohash ?? null,
      last_location_update: tsToIso(d.lastLocationUpdate),
      profession: d.profession ?? null,
      availability_status: d.availabilityStatus ?? 'offline',
      last_seen: tsToIso(d.lastSeen),
      max_job_distance: d.maxJobDistance ?? 20,
    };
    const { error } = await supabase.from('workers').upsert(row, { onConflict: 'id' });
    if (error) console.error('  workers', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: client_locations ---');
  const locSnap = await db.collection('client_locations').get();
  for (const doc of locSnap.docs) {
    const d = doc.data();
    const fbUid = String(d.uid || doc.id || '').trim();
    let newUid = mapUid(fbUid);
    if (!newUid) newUid = await resolveSupabaseUserId(fbUid, d.email);
    if (!newUid) {
      console.warn('  Sin mapeo para client_locations/', doc.id);
      continue;
    }
    const row = {
      uid: newUid,
      email: d.email ?? null,
      latitude: d.latitude ?? 0,
      longitude: d.longitude ?? 0,
      city: d.city ?? null,
      province: d.province ?? null,
      country: d.country ?? null,
      address: d.address ?? null,
      geohash: d.geohash ?? null,
      created_at: tsToIso(d.createdAt) || new Date().toISOString(),
      updated_at: tsToIso(d.updatedAt) || new Date().toISOString(),
    };
    const { error } = await supabase.from('client_locations').upsert(row, { onConflict: 'uid' });
    if (error) console.error('  client_locations', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: user_points ---');
  const pointsSnap = await db.collection('user_points').get();
  for (const doc of pointsSnap.docs) {
    const d = doc.data();
    const fbUid = String(d.uid || doc.id || '').trim();
    let newUid = mapUid(fbUid);
    if (!newUid) newUid = await resolveSupabaseUserId(fbUid, d.email);
    if (!newUid) {
      console.warn('  Sin mapeo para user_points/', doc.id);
      continue;
    }
    const badges = Array.isArray(d.badges)
      ? d.badges.map((b) => ({
          ...b,
          earnedAt: tsToIso(b.earnedAt) || (b.earnedAt?.toDate ? b.earnedAt.toDate().toISOString() : null),
        }))
      : [];
    const history = Array.isArray(d.pointsHistory)
      ? d.pointsHistory.map((h) => ({
          ...h,
          date: tsToIso(h.date) || (h.date?.toDate ? h.date.toDate().toISOString() : null),
        }))
      : [];
    const row = {
      user_id: newUid,
      display_name: d.displayName ?? null,
      name: d.name ?? null,
      email: d.email ?? null,
      total_points: d.totalPoints ?? 0,
      current_streak: d.currentStreak ?? 0,
      longest_streak: d.longestStreak ?? 0,
      last_login_date: tsToIso(d.lastLoginDate),
      created_at: tsToIso(d.createdAt) || new Date().toISOString(),
      updated_at: tsToIso(d.updatedAt) || new Date().toISOString(),
      badges,
      points_history: history,
    };
    const { error } = await supabase.from('user_points').upsert(row, { onConflict: 'user_id' });
    if (error) console.error('  user_points', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: user_passwords ---');
  const pwSnap = await db.collection('user_passwords').get();
  for (const doc of pwSnap.docs) {
    const row = {
      email: doc.id,
      password: doc.data().password ?? '',
      updated_at: doc.data().updatedAt ? tsToIso(doc.data().updatedAt) : new Date().toISOString(),
    };
    const { error } = await supabase.from('user_passwords').upsert(row, { onConflict: 'email' });
    if (error) console.error('  user_passwords', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: job_requests ---');
  const jrSnap = await db.collection('job_requests').get();
  for (const doc of jrSnap.docs) {
    const d = doc.data();
    const notified = Array.isArray(d.notifiedWorkers) ? d.notifiedWorkers : [];
    let clientId = mapUid(d.clientId);
    if (!clientId && d.clientId) clientId = await resolveSupabaseUserId(String(d.clientId), d.clientEmail);
    let acceptedBy = d.acceptedByWorkerId ? mapUid(d.acceptedByWorkerId) : null;
    if (!acceptedBy && d.acceptedByWorkerId) {
      acceptedBy = await resolveSupabaseUserId(String(d.acceptedByWorkerId), null);
    }
    const notifiedMapped = [];
    for (const x of notified) {
      let m = mapUid(x);
      if (!m && x) m = await resolveSupabaseUserId(String(x), null);
      notifiedMapped.push(m || String(x));
    }
    const row = {
      id: doc.id,
      client_id: clientId || String(d.clientId || ''),
      client_name: d.clientName ?? '',
      client_phone: d.clientPhone ?? '',
      client_email: d.clientEmail ?? '',
      description: d.description ?? '',
      category: d.category ?? '',
      urgency: d.urgency ?? 'low',
      client_lat: d.clientLat ?? 0,
      client_lon: d.clientLon ?? 0,
      client_address: d.clientAddress ?? '',
      created_at: tsToIso(d.createdAt) || new Date().toISOString(),
      expires_at: tsToIso(d.expiresAt),
      status: d.status != null ? String(d.status).trim().toLowerCase() : 'pending',
      accepted_by_worker_id: acceptedBy || null,
      accepted_at: tsToIso(d.acceptedAt),
      offered_price: d.offeredPrice ?? null,
      notified_workers: notifiedMapped,
      max_distance: d.maxDistance ?? 20,
    };
    const { error } = await supabase.from('job_requests').upsert(row, { onConflict: 'id' });
    if (error) console.error('  job_requests', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: jobs ---');
  const jobsSnap = await db.collection('jobs').get();
  for (const doc of jobsSnap.docs) {
    const d = doc.data();
    let uid = mapUid(d.userId);
    if (!uid && d.userId) uid = await resolveSupabaseUserId(String(d.userId), null);
    let wid = mapUid(d.workerId);
    if (!wid && d.workerId) wid = await resolveSupabaseUserId(String(d.workerId), null);
    const row = {
      id: doc.id,
      user_id: uid || String(d.userId || ''),
      worker_id: wid || String(d.workerId || ''),
      done: !!d.done,
      description: d.description ?? '',
      created_at: tsToIso(d.createdAt) || new Date().toISOString(),
      updated_at: tsToIso(d.updatedAt) || new Date().toISOString(),
    };
    const { error } = await supabase.from('jobs').upsert(row, { onConflict: 'id' });
    if (error) console.error('  jobs', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Firestore: admin_notifications ---');
  const anSnap = await db.collection('admin_notifications').get();
  for (const doc of anSnap.docs) {
    const d = doc.data();
    const row = {
      id: doc.id,
      type: d.type ?? null,
      worker_id: d.workerId ?? null,
      worker_name: d.workerName ?? null,
      status: d.status ?? 'unread',
      created_at: tsToIso(d.createdAt) || new Date().toISOString(),
    };
    const { error } = await supabase.from('admin_notifications').upsert(row, { onConflict: 'id' });
    if (error) console.error('  admin_notifications', doc.id, error.message);
    else console.log('  OK', doc.id);
  }

  console.log('\n--- Storage: Firebase → Supabase bucket', SUPABASE_BUCKET, '---');
  let uploaded = 0;
  try {
    const [files] = await bucket.getFiles({ autoPaginate: true });
    for (const f of files) {
      const name = f.name;
      if (name.endsWith('/')) continue;
      try {
        const [buf] = await f.download();
        const path = name;
        const { error } = await supabase.storage.from(SUPABASE_BUCKET).upload(path, buf, {
          upsert: true,
          contentType: f.metadata.contentType || 'application/octet-stream',
        });
        if (error) console.error('  storage', name, error.message);
        else {
          uploaded++;
          if (uploaded % 20 === 0) console.log('  ...', uploaded, 'archivos');
        }
      } catch (e) {
        console.error('  storage error', name, e?.message || e);
      }
    }
    console.log('  Total subidos:', uploaded);
  } catch (e) {
    const msg = e?.message || String(e);
    if (msg.includes('does not exist') || e?.code === 404) {
      console.warn('  Bucket Firebase no encontrado:', FIREBASE_STORAGE_BUCKET);
      console.warn(
        '  En Firebase → Storage mirá el nombre del bucket (ej. proyecto.firebasestorage.app) y agregá en .env.migrate:',
      );
      console.warn('  FIREBASE_STORAGE_BUCKET=nombre-exacto-del-bucket');
    } else {
      throw e;
    }
  }

  console.log('\nListo. Recordá: los usuarios deben restablecer contraseña o entrar con Google.');
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
