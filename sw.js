const prefix = 'deepshawn-cube:' + self.registration.scope + ':';
const cacheName = prefix + '6a46e09b4571e4d7d844';
const indexUrl = new URL('index.html', self.registration.scope).href;
const assetDirectory = new URL('assets/', self.registration.scope).href;
const urls = ["THIRD-PARTY-NOTICES.txt","assets/catalog-worker-Cr8YeS6m.js","assets/index-BclCo9NM.css","assets/index-CZ3LeuJl.js","assets/pyraminx-worker-PhjCLzdy.js","assets/solve-worker-Bmqegk93.js","cube-mark.svg","index.html","models/index.json","models/pg-10x10x10.json","models/pg-11x11x11.json","models/pg-12x12x12.json","models/pg-13x13x13.json","models/pg-14x14x14.json","models/pg-15x15x15.json","models/pg-16x16x16.json","models/pg-17x17x17.json","models/pg-18x18x18.json","models/pg-19x19x19.json","models/pg-20x20x20.json","models/pg-21x21x21.json","models/pg-22x22x22.json","models/pg-23x23x23.json","models/pg-24x24x24.json","models/pg-25x25x25.json","models/pg-26x26x26.json","models/pg-27x27x27.json","models/pg-28x28x28.json","models/pg-29x29x29.json","models/pg-2x2x2-dino-little-chop.json","models/pg-2x2x2-dino.json","models/pg-2x2x2-little-chop.json","models/pg-30x30x30.json","models/pg-31x31x31.json","models/pg-32x32x32.json","models/pg-33x33x33.json","models/pg-34x34x34.json","models/pg-35x35x35.json","models/pg-36x36x36.json","models/pg-37x37x37.json","models/pg-38x38x38.json","models/pg-39x39x39.json","models/pg-40x40x40.json","models/pg-4x4x4.json","models/pg-5x5x5.json","models/pg-6x6x6.json","models/pg-7x7x7.json","models/pg-8x8x8.json","models/pg-9x9x9.json","models/pg-big-chop.json","models/pg-chopasaurus.json","models/pg-christopher-s-jewel.json","models/pg-compy-cube.json","models/pg-cuboid-2x2x3.json","models/pg-cuboid-2x2x4.json","models/pg-cuboid-2x3x3.json","models/pg-cuboid-2x3x4.json","models/pg-cuboid-3x3x4.json","models/pg-cuboid-3x3x5.json","models/pg-cuboid-3x4x5.json","models/pg-cuboid-4x4x5.json","models/pg-cuboid-4x4x6.json","models/pg-curvy-copter.json","models/pg-dino-little-chop.json","models/pg-dino.json","models/pg-eitan-s-star.json","models/pg-elite-pentultimate.json","models/pg-emperor-pyraminx.json","models/pg-emperor-tetraminx.json","models/pg-examinx.json","models/pg-fto.json","models/pg-gigaminx.json","models/pg-helicopter.json","models/pg-icosamate.json","models/pg-icosaminx.json","models/pg-jing-pyraminx.json","models/pg-little-chop.json","models/pg-master-fto.json","models/pg-master-pentultimate.json","models/pg-master-pyraminx.json","models/pg-master-pyramorphix.json","models/pg-master-skewb.json","models/pg-master-tetraminx.json","models/pg-mastermorphix.json","models/pg-megaminx-chopasaurus.json","models/pg-megaminx.json","models/pg-octastar.json","models/pg-pentultimate.json","models/pg-petaminx.json","models/pg-professor-pyraminx.json","models/pg-professor-skewb.json","models/pg-professor-tetraminx.json","models/pg-pyraminx-crystal.json","models/pg-pyramorphix.json","models/pg-radio-chop.json","models/pg-redicosahedron-with-centers.json","models/pg-redicosahedron.json","models/pg-regular-astrominx-big-chop.json","models/pg-regular-astrominx.json","models/pg-royal-pyraminx.json","models/pg-royal-tetraminx.json","models/pg-skewb-diamond.json","models/pg-skewb.json","models/pg-starminx-2.json","models/pg-starminx-combo.json","models/pg-starminx.json","models/pg-teraminx.json","models/pg-tetraminx.json","models/pg-trajber-s-octahedron.json","models/pg-yottaminx.json","models/pg-zetaminx.json"].map(path => new URL(path, self.registration.scope).href);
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
    await Promise.all(["THIRD-PARTY-NOTICES.txt","assets/catalog-worker-Cr8YeS6m.js","assets/index-BclCo9NM.css","assets/index-CZ3LeuJl.js","assets/pyraminx-worker-PhjCLzdy.js","assets/solve-worker-Bmqegk93.js","cube-mark.svg","index.html"].map(async path=>{
      const url=source(path);
      await cache.put(url, await load(url));
    }));
    if ('DecompressionStream' in self) {
      const response=await load(source('models-offline-674b6c0f05b5cc1e.gz'));
      const bytes=new Uint8Array(await response.arrayBuffer());
      // A proxy may have already decoded a response served as Content-Encoding: gzip.
      const body=bytes[0]===31 && bytes[1]===139
        ? new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')) : bytes;
      const models=await new Response(body).json();
      for(const path of ["models/index.json","models/pg-10x10x10.json","models/pg-11x11x11.json","models/pg-12x12x12.json","models/pg-13x13x13.json","models/pg-14x14x14.json","models/pg-15x15x15.json","models/pg-16x16x16.json","models/pg-17x17x17.json","models/pg-18x18x18.json","models/pg-19x19x19.json","models/pg-20x20x20.json","models/pg-21x21x21.json","models/pg-22x22x22.json","models/pg-23x23x23.json","models/pg-24x24x24.json","models/pg-25x25x25.json","models/pg-26x26x26.json","models/pg-27x27x27.json","models/pg-28x28x28.json","models/pg-29x29x29.json","models/pg-2x2x2-dino-little-chop.json","models/pg-2x2x2-dino.json","models/pg-2x2x2-little-chop.json","models/pg-30x30x30.json","models/pg-31x31x31.json","models/pg-32x32x32.json","models/pg-33x33x33.json","models/pg-34x34x34.json","models/pg-35x35x35.json","models/pg-36x36x36.json","models/pg-37x37x37.json","models/pg-38x38x38.json","models/pg-39x39x39.json","models/pg-40x40x40.json","models/pg-4x4x4.json","models/pg-5x5x5.json","models/pg-6x6x6.json","models/pg-7x7x7.json","models/pg-8x8x8.json","models/pg-9x9x9.json","models/pg-big-chop.json","models/pg-chopasaurus.json","models/pg-christopher-s-jewel.json","models/pg-compy-cube.json","models/pg-cuboid-2x2x3.json","models/pg-cuboid-2x2x4.json","models/pg-cuboid-2x3x3.json","models/pg-cuboid-2x3x4.json","models/pg-cuboid-3x3x4.json","models/pg-cuboid-3x3x5.json","models/pg-cuboid-3x4x5.json","models/pg-cuboid-4x4x5.json","models/pg-cuboid-4x4x6.json","models/pg-curvy-copter.json","models/pg-dino-little-chop.json","models/pg-dino.json","models/pg-eitan-s-star.json","models/pg-elite-pentultimate.json","models/pg-emperor-pyraminx.json","models/pg-emperor-tetraminx.json","models/pg-examinx.json","models/pg-fto.json","models/pg-gigaminx.json","models/pg-helicopter.json","models/pg-icosamate.json","models/pg-icosaminx.json","models/pg-jing-pyraminx.json","models/pg-little-chop.json","models/pg-master-fto.json","models/pg-master-pentultimate.json","models/pg-master-pyraminx.json","models/pg-master-pyramorphix.json","models/pg-master-skewb.json","models/pg-master-tetraminx.json","models/pg-mastermorphix.json","models/pg-megaminx-chopasaurus.json","models/pg-megaminx.json","models/pg-octastar.json","models/pg-pentultimate.json","models/pg-petaminx.json","models/pg-professor-pyraminx.json","models/pg-professor-skewb.json","models/pg-professor-tetraminx.json","models/pg-pyraminx-crystal.json","models/pg-pyramorphix.json","models/pg-radio-chop.json","models/pg-redicosahedron-with-centers.json","models/pg-redicosahedron.json","models/pg-regular-astrominx-big-chop.json","models/pg-regular-astrominx.json","models/pg-royal-pyraminx.json","models/pg-royal-tetraminx.json","models/pg-skewb-diamond.json","models/pg-skewb.json","models/pg-starminx-2.json","models/pg-starminx-combo.json","models/pg-starminx.json","models/pg-teraminx.json","models/pg-tetraminx.json","models/pg-trajber-s-octahedron.json","models/pg-yottaminx.json","models/pg-zetaminx.json"]) {
        if(!Object.hasOwn(models,path))throw Error('Incomplete offline catalogue');
        await cache.put(source(path),new Response(JSON.stringify(models[path]),{
          headers:{'Content-Type':'application/json; charset=utf-8'}
        }));
      }
    } else {
      const pending=["models/index.json","models/pg-10x10x10.json","models/pg-11x11x11.json","models/pg-12x12x12.json","models/pg-13x13x13.json","models/pg-14x14x14.json","models/pg-15x15x15.json","models/pg-16x16x16.json","models/pg-17x17x17.json","models/pg-18x18x18.json","models/pg-19x19x19.json","models/pg-20x20x20.json","models/pg-21x21x21.json","models/pg-22x22x22.json","models/pg-23x23x23.json","models/pg-24x24x24.json","models/pg-25x25x25.json","models/pg-26x26x26.json","models/pg-27x27x27.json","models/pg-28x28x28.json","models/pg-29x29x29.json","models/pg-2x2x2-dino-little-chop.json","models/pg-2x2x2-dino.json","models/pg-2x2x2-little-chop.json","models/pg-30x30x30.json","models/pg-31x31x31.json","models/pg-32x32x32.json","models/pg-33x33x33.json","models/pg-34x34x34.json","models/pg-35x35x35.json","models/pg-36x36x36.json","models/pg-37x37x37.json","models/pg-38x38x38.json","models/pg-39x39x39.json","models/pg-40x40x40.json","models/pg-4x4x4.json","models/pg-5x5x5.json","models/pg-6x6x6.json","models/pg-7x7x7.json","models/pg-8x8x8.json","models/pg-9x9x9.json","models/pg-big-chop.json","models/pg-chopasaurus.json","models/pg-christopher-s-jewel.json","models/pg-compy-cube.json","models/pg-cuboid-2x2x3.json","models/pg-cuboid-2x2x4.json","models/pg-cuboid-2x3x3.json","models/pg-cuboid-2x3x4.json","models/pg-cuboid-3x3x4.json","models/pg-cuboid-3x3x5.json","models/pg-cuboid-3x4x5.json","models/pg-cuboid-4x4x5.json","models/pg-cuboid-4x4x6.json","models/pg-curvy-copter.json","models/pg-dino-little-chop.json","models/pg-dino.json","models/pg-eitan-s-star.json","models/pg-elite-pentultimate.json","models/pg-emperor-pyraminx.json","models/pg-emperor-tetraminx.json","models/pg-examinx.json","models/pg-fto.json","models/pg-gigaminx.json","models/pg-helicopter.json","models/pg-icosamate.json","models/pg-icosaminx.json","models/pg-jing-pyraminx.json","models/pg-little-chop.json","models/pg-master-fto.json","models/pg-master-pentultimate.json","models/pg-master-pyraminx.json","models/pg-master-pyramorphix.json","models/pg-master-skewb.json","models/pg-master-tetraminx.json","models/pg-mastermorphix.json","models/pg-megaminx-chopasaurus.json","models/pg-megaminx.json","models/pg-octastar.json","models/pg-pentultimate.json","models/pg-petaminx.json","models/pg-professor-pyraminx.json","models/pg-professor-skewb.json","models/pg-professor-tetraminx.json","models/pg-pyraminx-crystal.json","models/pg-pyramorphix.json","models/pg-radio-chop.json","models/pg-redicosahedron-with-centers.json","models/pg-redicosahedron.json","models/pg-regular-astrominx-big-chop.json","models/pg-regular-astrominx.json","models/pg-royal-pyraminx.json","models/pg-royal-tetraminx.json","models/pg-skewb-diamond.json","models/pg-skewb.json","models/pg-starminx-2.json","models/pg-starminx-combo.json","models/pg-starminx.json","models/pg-teraminx.json","models/pg-tetraminx.json","models/pg-trajber-s-octahedron.json","models/pg-yottaminx.json","models/pg-zetaminx.json"].slice();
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
