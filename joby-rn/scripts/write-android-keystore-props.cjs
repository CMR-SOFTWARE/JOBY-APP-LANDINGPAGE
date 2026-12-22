/**
 * Genera android/keystore.properties desde credentials.json (mismo origen que EAS).
 * No subir keystore.properties a git (está en .gitignore).
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const credPath = path.join(root, 'credentials.json');
const androidRoot = path.join(root, 'android');
const outPath = path.join(androidRoot, 'keystore.properties');

if (!fs.existsSync(credPath)) {
  console.error('Falta joby-rn/credentials.json');
  process.exit(1);
}
const cred = JSON.parse(fs.readFileSync(credPath, 'utf8'));
const kp = cred.android?.keystore;
if (!kp?.keystorePath || !kp.keystorePassword || !kp.keyAlias || !kp.keyPassword) {
  console.error('credentials.json: falta android.keystore completo');
  process.exit(1);
}

const keystoreAbs = path.resolve(root, kp.keystorePath);
if (!fs.existsSync(keystoreAbs)) {
  console.error('No existe el keystore:', keystoreAbs);
  process.exit(1);
}

// Ruta absoluta (evita romper ../ si el proyecto está en un junction/SUBST)
const storeFileForGradle = keystoreAbs.split(path.sep).join('/');
const lines = [
  `storeFile=${storeFileForGradle}`,
  `storePassword=${kp.keystorePassword}`,
  `keyAlias=${kp.keyAlias}`,
  `keyPassword=${kp.keyPassword}`,
];
fs.writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');
console.log('OK: android/keystore.properties');
