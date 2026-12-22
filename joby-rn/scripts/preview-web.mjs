/**
 * Vista previa local: landing en :8093 y app web en :8092, como van a quedar publicadas.
 * Uso: npm run web:preview   (antes: npm run web:build)
 * La carpeta de la landing se puede cambiar con la variable JOBY_LANDING.
 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../..');
const APP_DIR = join(root, 'dist');
const LANDING_DIR = resolve(process.env.JOBY_LANDING || join(root, '../../CMR/SISTEMAS/LANDING PAGE JOBY/files'));
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.ttf': 'font/ttf',
};

function serve(name, dir, port, { index, redirects = {} }) {
  createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (redirects[path]) return res.writeHead(302, { Location: redirects[path] }).end();
    const file = resolve(dir, '.' + (path === '/' ? `/${index}` : path));
    if (file !== dir && !file.startsWith(dir + sep)) return res.writeHead(403).end();
    for (const candidate of [file, `${file}.html`]) {
      try {
        const body = await readFile(candidate);
        return res.writeHead(200, { 'Content-Type': TYPES[extname(candidate)] ?? 'application/octet-stream' }).end(body);
      } catch {
        // probar el siguiente
      }
    }
    res.writeHead(404, { 'Content-Type': TYPES['.html'] }).end('<h1>404</h1>');
  }).listen(port, 'localhost', () => console.log(`${name}: http://localhost:${port}`));
}

serve('App web', APP_DIR, 8092, { index: 'index.html' });
serve('Landing', LANDING_DIR, 8093, { index: 'joby_landing.html', redirects: { '/app': 'http://localhost:8092/' } });
