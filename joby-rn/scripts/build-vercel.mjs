/**
 * Arma el sitio que publica Vercel en `public-web/`: la landing en `/` y la app en `/app`.
 * Las direcciones y claves públicas salen de eas.json (production), salvo que Vercel tenga las suyas.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = resolve(fileURLToPath(import.meta.url), '../..');
const site = resolve(app, '../public-web');
const defaults = JSON.parse(readFileSync(join(app, 'eas.json'), 'utf8')).build.production.env;

rmSync(site, { recursive: true, force: true });
const { status } = spawnSync(
  process.execPath,
  [join(app, 'node_modules/expo/bin/cli'), 'export', '--platform', 'web', '--output-dir', '../public-web/app'],
  { cwd: app, stdio: 'inherit', env: { ...defaults, ...process.env, CI: '1', JOBY_WEB_BASE: '/app' } }
);
if (status !== 0) process.exit(status ?? 1);

cpSync(resolve(app, '../files'), site, { recursive: true });
renameSync(join(site, 'joby_landing.html'), join(site, 'index.html'));
