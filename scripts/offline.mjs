import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';
import { writePortable } from './portable.mjs';

const dist = 'dist';
const notices = [];
for (const [label, path] of [
  ['cubing.js 0.66.1 · puzzle geometry and search data · https://github.com/cubing/cubing.js', 'notices/cubing-MPL-2.0.txt'],
  ['Material Symbols Outlined · Google · radio_button_checked and radio_button_unchecked · https://github.com/google/material-design-icons', 'node_modules/@material/web/LICENSE'],
  ['tslib', 'node_modules/tslib/LICENSE.txt'],
  ...['@material/web', 'lit', 'lit-html', 'lit-element', '@lit/reactive-element', '@lit/context', 'cubejs', 'react', 'react-dom', 'scheduler']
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
const modelFiles=files.filter(path=>path.startsWith('models/') && path.endsWith('.json'));
const shellFiles=files.filter(path=>!modelFiles.includes(path));
const packedModels=Object.fromEntries(await Promise.all(modelFiles.map(async path=>[path,JSON.parse(await readFile(join(dist,path),'utf8'))])));
const pack=gzipSync(JSON.stringify(packedModels),{level:9});
const packName='models-offline-'+createHash('sha256').update(pack).digest('hex').slice(0,16)+'.gz';
await writeFile(join(dist,packName),pack);
const hash = createHash('sha256');
for (const path of files) {
  hash.update(path).update('\0').update(await readFile(join(dist, path))).update('\0');
}
const release = hash.digest('hex').slice(0, 20);
const worker = `const prefix = 'deepshawn-cube:' + self.registration.scope + ':';
const cacheName = prefix + '${release}';
const indexUrl = new URL('index.html', self.registration.scope).href;
const assetDirectory = new URL('assets/', self.registration.scope).href;
const urls = ${JSON.stringify(files)}.map(path => new URL(path, self.registration.scope).href);
const assets = new Set(urls);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const source = path => new URL(path, self.registration.scope).href;
    async function load(url) {
      for (let attempt=0; attempt<3; attempt++) {
        try {
          const res=await fetch(new Request(url, {cache:'reload'}));
          if (!res.ok) throw Error(String(res.status));
          return res;
        } catch (err) {
          if (attempt===2) throw err;
        }
      }
    }
    await Promise.all(${JSON.stringify(shellFiles)}.map(async path=>{
      const url=source(path);
      await cache.put(url, await load(url));
    }));
    if ('DecompressionStream' in self) {
      const response=await load(source('${packName}'));
      const bytes=new Uint8Array(await response.arrayBuffer());
      // A proxy may have already decoded a response served as Content-Encoding: gzip.
      const body=bytes[0]===31 && bytes[1]===139
        ? new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')) : bytes;
      const models=await new Response(body).json();
      for(const path of ${JSON.stringify(modelFiles)}) {
        if(!Object.hasOwn(models,path))throw Error('Incomplete offline catalogue');
        await cache.put(source(path),new Response(JSON.stringify(models[path]),{
          headers:{'Content-Type':'application/json; charset=utf-8'}
        }));
      }
    } else {
      const pending=${JSON.stringify(modelFiles)}.slice();
      async function downloadNext(){
        while (pending.length) {
          const url=source(pending.shift());
          await cache.put(url,await load(url));
        }
      }
      await Promise.all(Array.from({length:4},downloadNext));
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Keep the previous fingerprinted assets usable by tabs still open.
    const older = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== cacheName);
    await Promise.all(older.slice(0, -1).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  url.search = '';
  url.hash = '';
  if (!url.href.startsWith(self.registration.scope)) return;
  const path = url.href;
  const entry = event.request.mode === 'navigate' && (path === self.registration.scope || path === indexUrl);
  const fingerprinted = path.startsWith(assetDirectory);
  if (!entry && !assets.has(path) && !fingerprinted) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (entry) {
      const limit = new AbortController();
      const timer = setTimeout(() => limit.abort(), 2200);
      try {
        const response = await fetch(event.request, {cache:'no-cache', signal:limit.signal});
        if (response.ok) return response;
      } catch {}
      finally { clearTimeout(timer); }
      return (await cache.match(indexUrl)) || Response.error();
    }
    if (fingerprinted) {
      const saved = await caches.match(path);
      if (saved) return saved;
    }
    return (await cache.match(path)) || fetch(event.request);
  })());
});
`;
await writeFile(join(dist, 'sw.js'), worker);
await writePortable(dist, files, notice);
console.log('Offline release ' + release + ' · ' + files.length + ' cached files · portable/Cube.html');
