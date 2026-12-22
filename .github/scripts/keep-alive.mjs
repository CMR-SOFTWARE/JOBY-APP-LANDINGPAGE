/**
 * Consulta las dos bases de Joby para que Supabase no las pause por falta de uso (7 días en el plan gratis).
 * Solo lee, con las claves públicas. No llama a Google, así que no gasta consultas.
 * Si una base no responde termina con error, y GitHub avisa por correo.
 *
 * Uso manual, desde joby-rn: node --env-file=.env ../.github/scripts/keep-alive.mjs
 */
const env = process.env;
const DATABASES = [
  { name: 'clientes', url: env.EXPO_PUBLIC_SUPABASE_URL, key: env.EXPO_PUBLIC_SUPABASE_ANON_KEY },
  { name: 'trabajadores', url: env.EXPO_PUBLIC_WORKER_SUPABASE_URL, key: env.EXPO_PUBLIC_WORKER_SUPABASE_ANON_KEY },
];
const QUERIES = ['areas', 'workers', 'advertisements'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function query({ url, key }, table) {
  const res = await fetch(`${url.trim().replace(/\/$/, '')}/rest/v1/${table}?select=id&limit=1`, {
    headers: { apikey: key.trim(), Authorization: `Bearer ${key.trim()}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`${table}: HTTP ${res.status}`);
  await res.json();
}

async function check(db) {
  if (!db.url || !db.key) return `faltan la dirección o la clave de ${db.name}`;
  let problem = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    const results = await Promise.allSettled(QUERIES.map((t) => query(db, t)));
    const failed = results.filter((r) => r.status === 'rejected').map((r) => r.reason.message);
    if (failed.length === 0) return '';
    problem = failed.join(' · ');
    if (attempt < 3) await wait(5_000);
  }
  return problem;
}

const problems = await Promise.all(DATABASES.map(check));
problems.forEach((p, i) => console.log(p ? `FALLA ${DATABASES[i].name}: ${p}` : `OK ${DATABASES[i].name}`));
if (problems.some(Boolean)) process.exitCode = 1;
