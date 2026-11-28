import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = join(project, 'dist');
const files = ['index.html', 'app-icon.svg', 'config.js', 'manifest.webmanifest', 'pwa.js', 'sw.js'];
const frontendModules = (await readdir(project)).filter(file => /\.(?:js|css)$/.test(file) && !files.includes(file));
const feedValue = process.env.CRYPTO_LAB_DATA_BASE || './data/';
const liveFeed = feedValue === './data/' ? null : new URL(feedValue);
if (liveFeed && (liveFeed.protocol !== 'https:' || liveFeed.username || liveFeed.password || liveFeed.search || liveFeed.hash)) {
  throw new Error('CRYPTO_LAB_DATA_BASE doit désigner un dossier HTTPS public.');
}
if (liveFeed && !liveFeed.pathname.endsWith('/')) liveFeed.pathname += '/';

await rm(target, { recursive: true, force: true });
await mkdir(target, { recursive: true });
const shellFiles = [...files, ...frontendModules].sort();
for (const file of shellFiles) await cp(join(project, file), join(target, file));
for (const folder of ['assets', 'data']) {
  await cp(join(project, folder), join(target, folder), {
    recursive: true,
    filter: file => !file.split('/').some(part => part.startsWith('.'))
  });
}

const config = 'window.CRYPTO_LAB_CONFIG = Object.freeze(' + JSON.stringify({
  dataBase: liveFeed?.href ?? feedValue
}) + ');\n';
await writeFile(join(target, 'config.js'), config);
const revision = createHash('sha256');
for (const file of shellFiles) revision.update(await readFile(join(target, file)));
const workerPath = join(target, 'sw.js');
const worker = (await readFile(workerPath, 'utf8')).replace('__BUILD_REVISION__', revision.digest('hex').slice(0, 16));
await writeFile(workerPath, worker.replace("'./app.js', './styles.css', './analytics.js'", frontendModules.map(file => JSON.stringify('./' + file)).join(', ')));
const contentPolicy = [
  "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://coin-images.coingecko.com https://assets.coingecko.com",
  "connect-src 'self' https://api.coingecko.com https://api.kraken.com" + (liveFeed ? ' ' + liveFeed.origin : ''),
  "base-uri 'none'", "form-action 'none'", "object-src 'none'", "frame-ancestors 'none'", "worker-src 'self'"
].join('; ');
await writeFile(join(target, '_headers'), `/*
  Content-Security-Policy: ${contentPolicy}
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
  X-Frame-Options: DENY
  Cache-Control: public, max-age=0, must-revalidate
/sw.js
  Cache-Control: no-cache
`);
console.log('Netlify — distribution créée dans dist/');
