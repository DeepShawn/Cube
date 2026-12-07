import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { build } from 'vite';
import { gzipSync } from 'node:zlib';

const base = new URL('https://example.invalid/Cube/');
const escapeScript = code => code.replace(/<\/script/gi, '<\\/script');
const attribute = (tag, name) => tag.match(new RegExp('\\b' + name + '=["\']([^"\']+)["\']', 'i'))?.[1];
function assetPath(url, files) {
  const resolved = new URL(url, base);
  const path = resolved.pathname.slice(base.pathname.length);
  if (!resolved.href.startsWith(base.href) || !files.includes(path))
    throw new Error('Portable asset not found: ' + url);
  return path;
}
const mimeTypes = {
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp',
  woff: 'font/woff', woff2: 'font/woff2', ico: 'image/x-icon',
};
async function dataUrl(dist, path) {
  const type = mimeTypes[path.split('.').pop()] ?? 'application/octet-stream';
  return 'data:' + type + ';base64,' + (await readFile(join(dist, path))).toString('base64');
}
async function inlineCss(dist, path, files) {
  let css = await readFile(join(dist, path), 'utf8');
  // Keep already inlined SVG filters and fragment references intact.
  for (const [token, , url] of [...css.matchAll(/url\(\s*(['"]?)([^'"()]+)\1\s*\)/g)]) {
    if (url.startsWith('data:') || url.startsWith('#')) continue;
    const absolute = new URL(url, new URL(path, base));
    const file = assetPath(absolute, files);
    const embedded = await dataUrl(dist, file);
    css = css.replace(token, () => 'url("' + embedded + '")');
  }
  return css;
}
export async function writePortable(dist, files, notice) {
  let html = await readFile(join(dist, 'index.html'), 'utf8');
  const workers = files.filter(path => /-worker-[\w-]+\.js$/.test(basename(path)));
  if (!workers.length) throw new Error('Missing compiled puzzle workers');
  const workerTags = [];
  const workerUrls = new Map();
  for (const [i,path] of workers.entries()) {
    const key = 'cube-worker-' + i;
    workerTags.push('<script id="'+key+'" type="text/plain">'+escapeScript(await readFile(join(dist,path),'utf8'))+'</script>');
    workerUrls.set(new URL(path, base).pathname, key);
  }
  const models = [];
  for (const path of files.filter(p=>p.startsWith('models/') && p.endsWith('.json') && !p.endsWith('/index.json'))) {
    const id=basename(path,'.json');
    const data=gzipSync(await readFile(join(dist,path)),{level:6}).toString('base64');
    models.push('<script type="application/octet-stream" id="cube-model-'+id+'">'+data+'</script>');
  }
  const workerTag=workerTags.join('')+models.join('');
  const links = [...html.matchAll(/<link\b[^>]*>/gi)];
  const entries = [...html.matchAll(/<script\b[^>]*\bsrc=["'][^"']+["'][^>]*>\s*<\/script>/gi)];
  if (entries.length !== 1) throw new Error('Expected one JavaScript entry in the app shell');
  const tag = entries[0][0];
  const entry = resolve(dist, assetPath(attribute(tag, 'src'), files));
  const js = await readFile(entry, 'utf8');
  let main=js;
  for (const [url,key] of workerUrls) {
    const literal = ['"', "'", String.fromCharCode(96)].map(q=>q+url+q).find(q=>main.includes(q));
    if(!literal) throw new Error('Compiled worker URL missing: '+url);
    main=main.replaceAll(literal,'cubeWorkerUrls['+JSON.stringify(key)+']');
  }
  const embeddedKeys=JSON.stringify([...workerUrls.values()]);
  main="const cubeWorkerUrls=Object.fromEntries("+embeddedKeys+".map(id=>[id,URL.createObjectURL(new Blob([document.getElementById(id).textContent],{type:'text/javascript'}))]));\n"+main;
  // The glass components lazy-load an accessibility announcer. Collapse that
  // chunk and any other imported modules before removing the original URLs.
  const bundle = await build({
    configFile: false,
    publicDir: false,
    logLevel: 'silent',
    plugins: [{name: 'portable-entry', enforce: 'pre', load: id => id === entry ? main : null}],
    build: {
      write: false, target: 'es2022', minify: true,
      rolldownOptions: {input: entry, output: {codeSplitting: false}},
    },
  });
  const [chunk] = bundle.output;
  if (bundle.output.length !== 1 || chunk.type !== 'chunk') throw new Error('Portable JS must be a single bundle');
  html = html.replace(tag, () => workerTag + '<script type="module">' + escapeScript(chunk.code) + '</script>');
  for (const [tag] of links) {
    const rel = attribute(tag, 'rel');
    const url = attribute(tag, 'href');
    if (rel === 'stylesheet') {
      const css = await inlineCss(dist, assetPath(url, files), files);
      html = html.replace(tag, () => '<style>' + css.replace(/<\/style/gi, '<\\/style') + '</style>');
    } else if (rel === 'modulepreload') {
      html = html.replace(tag, '');
    } else if (rel === 'icon') {
      const icon = await dataUrl(dist, assetPath(url, files));
      html = html.replace(tag, () => tag.replace(url, icon));
    }
  }
  const licenses = '<script type="application/json" id="third-party-notices">' +
    escapeScript(JSON.stringify(notice)) + '</script>';
  html = html.replace('</body>', () => licenses + '</body>');
  await mkdir('portable', { recursive: true });
  await writeFile('portable/Cube.html', html);
}
