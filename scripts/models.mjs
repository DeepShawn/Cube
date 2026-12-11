import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { getPG3DNamedPuzzles, getPuzzleGeometryByDesc, getPuzzleGeometryByName } from 'cubing/puzzle-geometry';
import { geometryId, familyOf, modelTitle } from '../src/catalog/definitions.js';

import {addStabilizer} from './stabilizers.mjs';
import { cuboid, cuboidSizes } from './cuboids.mjs';
import {buildScene, permutationCycles, unit} from '../src/motion/geometry.js';
const output='public/models';
await mkdir(output,{recursive:true});
const packageVersion=JSON.parse(await readFile('node_modules/cubing/package.json','utf8')).version;
const {createHash}=await import('node:crypto');
const stamp=createHash('sha256').update(packageVersion);
for(const file of ['scripts/models.mjs','scripts/stabilizers.mjs','scripts/cuboids.mjs','src/catalog/definitions.js','src/motion/geometry.js']) stamp.update(await readFile(file));
const chainFiles=(await readdir('data/chains')).filter(f=>f.endsWith('.json')).sort();
for(const f of chainFiles)stamp.update(f).update(await readFile('data/chains/'+f));
const format=stamp.digest('hex');
const cacheStamp='node_modules/.cache/cube-models.sha256';
try {
  const index=JSON.parse(await readFile(output+'/index.json','utf8'));
  if ((await readFile(cacheStamp,'utf8'))===format && (await readdir(output)).length>=index.length+1) process.exit(0);
} catch {}
const rows=[];
const named=getPG3DNamedPuzzles(), descriptions={...named};
for(let n=2;n<=40;n++) {
  const id=[n,n,n].join('x');
  if(!descriptions[id])descriptions[id]='c '+Array.from({length:Math.floor(n/2)},(_,i)=>'f '+(n%2+2*i)/n).join(' ');
}
for(const [name,desc] of Object.entries(descriptions)) {
  if(['2x2x2','3x3x3','pyraminx'].includes(name))continue;
  const specialized=['skewb','megaminx','FTO'].includes(name);
  const basic=named[name]?getPuzzleGeometryByName(name,{allMoves:false}):getPuzzleGeometryByDesc(desc,{allMoves:false});
  const selectable=Object.keys(basic.getKPuzzleDefinition(false).moves);
  const pg=specialized ? getPuzzleGeometryByName(name,{allMoves:true,addRotations:true}) : basic;
  const def=pg.getKPuzzleDefinition(false);
  const svg=pg.generatesvg();
  const orbitOrder=Object.fromEntries(def.orbits.map(o=>[o.orbitName,o.numOrientations]));
  const polygons=[],faceNames=[],palette=[],solved=[],keys=[];
  for(const group of svg.matchAll(/<g><title>([^<]+)<\/title>([\s\S]*?)<\/g>/g)){
    const face=faceNames.length;faceNames.push(group[1]);
    for(const match of group[2].matchAll(/<polygon id="([^"]+)-l(\d+)-o(\d+)"[^>]*?fill: ([#\w]+)[^>]*?points="([^"]+)"/g)){
      const [,orbit,slot,orient,color,coords]=match;
      keys.push([orbit,Number(slot),Number(orient)]);
      polygons.push(coords.trim().split(/[\s,]+/).map(n=>Math.round(Number(n)*10)/10));
      solved.push(face);palette[face]=color;
    }
  }
  if(!polygons.length||faceNames.some((_,i)=>!palette[i]))throw Error('Empty projection '+name);
  const lookup=new Map(keys.map(([o,p,t],i)=>[o+'-'+p+'-'+t,i]));
  const pieces={};
  keys.forEach(([orbit,slot,ori],i)=>{((pieces[orbit]??=[])[slot]??=[])[ori]=i;});
  const turns={};
  function makeCycles(orbits){
    const dest=[];
    for(const [slot,[orbit,position,orientation]] of keys.entries()){
      const m=orbits[orbit];
      if(!m){dest[slot]=slot;continue;}
      const fromOri=(orientation-m.orientationDelta[position]+orbitOrder[orbit])%orbitOrder[orbit];
      const from=lookup.get(orbit+'-'+m.permutation[position]+'-'+fromOri);
      if(from===undefined)throw Error(name+' incomplete move');
      dest[from]=slot;
    }
    return permutationCycles(dest);
  }
  for(const [move,orbits] of Object.entries(def.moves)){const c=makeCycles(orbits);if(c.length)turns[move]=c;}
  const stabilizer=await addStabilizer(name,keys,makeCycles,turns);
  const id=geometryId(name);
  const mesh=pg.get3d();
  const stickerMesh=new Map(mesh.stickers.map(({orbit,ord,ori,coords})=>[`${orbit}-${ord}-${ori}`,coords]));
  const touch=solved.map(()=> '');
  for(const move of selectable)for(const cycle of turns[move])for(const i of cycle){
    if(!touch[i] || faceNames[solved[i]]===move)touch[i]=move;
  }
  const scene=buildScene({id, polygons:keys.map(key=>stickerMesh.get(key.join('-'))), faceOf:solved,
    hull:mesh.faces.map(f=>f.coords), turns, axes:mesh.axis.map(a=>({axis:unit(a.coordinates),order:a.order})),touch});
  await writeFile(output+'/'+id+'.json',JSON.stringify({id,faceNames,palette,solved,polygons,turns,pieces,selectable,stabilizer,scene}));
  rows.push({id,name:modelTitle(name),en:name,family:familyOf(name,desc),faces:faceNames.length,stickers:polygons.length,turns:selectable.length});
}
for(const dims of cuboidSizes){
  const model=cuboid(dims);const label=dims.join('×');
  await writeFile(output+'/'+model.id+'.json',JSON.stringify(model));
  rows.push({id:model.id,name:label+' 长方体',en:label+' Cuboid',family:'长方体',faces:6,stickers:model.solved.length,turns:model.selectable.length});
}
for(const file of chainFiles){
 const model=JSON.parse(await readFile(output+'/'+file,'utf8'));
 model.colorChain=JSON.parse(await readFile('data/chains/'+file,'utf8'));
 await writeFile(output+'/'+file,JSON.stringify(model));
}
const withChain=new Set(chainFiles.map(file=>file.slice(0,-5)));
for (const row of rows) {
  if (/^(\d+)x\1x\1$/.test(row.en) || ['skewb','megaminx','FTO'].includes(row.en)) row.solver='constructive';
  else row.solver=withChain.has(row.id)?'chain':'search';
}
await writeFile('src/catalog/registry.json',JSON.stringify(rows));
await writeFile(output+'/index.json' ,JSON.stringify(rows));
await mkdir('node_modules/.cache',{recursive:true});
await writeFile(cacheStamp,format);
console.log(rows.length+' puzzle geometry models generated');
