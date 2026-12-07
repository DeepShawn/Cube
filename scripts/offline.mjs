import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { writePortable } from './portable.mjs';

const dist = 'dist';
const notices = [];
for (const [label, path] of [
  ['cubing.js 0.66.1 · puzzle geometry and search data · https://github.com/cubing/cubing.js', 'notices/cubing-MPL-2.0.txt'],
  ['DeepShawn/LiquidUI', 'vendor/liquid-ui/LICENSE'],
  ['DeepShawn/liquid-glass', 'vendor/liquid-glass/LICENSE'],
  ...['cubejs', 'react', 'react-dom', 'scheduler', 'tailwindcss', '@ui-sdk/core', '@ui-sdk/react']
    .map(name => [name, 'node_modules/' + name + '/LICENSE']),
]) {
  notices.push(label + '\n\n' + (await readFile(path, 'utf8')).trim());
}
const notice = notices.join('\n\n' + '='.repeat(70) + '\n\n') + '\n';
await writeFile(join(dist, 'THIRD-PARTY-NOTICES.txt'), notice);

async function listFiles(relative = '') {
  const files = [];
  for (const entry of await readdir(join(dist, relative), {withFileTypes: true})) {
    const path = posix.join(relative, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(path));
    else if (entry.isFile() && path !== 'sw.js' && !entry.name.startsWith('.')) files.push(path);
  }
  return files.sort();
}
const files = await listFiles();
const hash = createHash('sha256');
for (const path of files) {
  hash.update(path).update('\0').update(await readFile(join(dist, path))).update('\0');
}
const release = hash.digest('hex').slice(0, 20);
const worker = `const prefix = 'deepshawn-cube:' + self.registration.scope + ':';
const cacheName = prefix + '${release}';
const indexUrl = new URL('index.html', self.registration.scope).href;
const urls = ${JSON.stringify(files)}.map(path => new URL(path, self.registration.scope).href);
const assets = new Set(urls);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(urls.map(url => new Request(url, {cache: 'reload'})));
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  if (!url.href.startsWith(self.registration.scope)) return;
  const path = assets.has(url.href) ? url.href :
    (event.request.mode === 'navigate' ? indexUrl : null);
  if (!path) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(path)) || fetch(event.request);
  })());
});
`;
await writeFile(join(dist, 'sw.js'), worker);
await writePortable(dist, files, notice);
console.log('Offline release ' + release + ' · ' + files.length + ' cached files · portable/Cube.html');
