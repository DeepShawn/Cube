import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { getPG3DNamedPuzzles, getPuzzleGeometryByName } from 'cubing/puzzle-geometry';
import { geometryId, familyOf, modelTitle } from '../src/catalog/definitions.js';

import {addStabilizer} from './stabilizers.mjs';
const output='public/models';
await mkdir(output,{recursive:true});
const packageVersion=JSON.parse(await readFile('node_modules/cubing/package.json','utf8')).version;
const format='5:'+packageVersion;
try {if ((await readFile(output+'/.stamp','utf8'))===format) process.exit(0);} catch {}
const rows=[];
function permCycles(destinations) {
  const seen=new Set(),cycles=[];
  for (let i=0;i<destinations.length;i++) {
    if (seen.has(i)) continue;
    const cycle=[];let slot=i;
    while(!seen.has(slot)) {
      if(!Number.isInteger(slot)||slot<0||slot>=destinations.length) throw Error('Invalid sticker mapping');
      seen.add(slot);cycle.push(slot);slot=destinations[slot];
    }
    if(slot!==i) throw Error('Sticker map is not a permutation');
    if(cycle.length>1)cycles.push(cycle);
  }
  return cycles;
}
for(const [name,desc] of Object.entries(getPG3DNamedPuzzles())) {
  if(['2x2x2','3x3x3','pyraminx'].includes(name))continue;
  const specialized=['skewb','megaminx'].includes(name);
  const basic=getPuzzleGeometryByName(name,{allMoves:false});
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
    return permCycles(dest);
  }
  for(const [move,orbits] of Object.entries(def.moves)){const c=makeCycles(orbits);if(c.length)turns[move]=c;}
  const stabilizer=await addStabilizer(name,keys,makeCycles,turns);
  const id=geometryId(name);
  await writeFile(output+'/'+id+'.json',JSON.stringify({id,faceNames,palette,solved,polygons,turns,pieces,selectable,stabilizer}));
  rows.push({id,name:modelTitle(name),en:name,family:familyOf(name,desc),faces:faceNames.length,stickers:polygons.length,turns:selectable.length});
}
await writeFile(output+'/index.json',JSON.stringify(rows));
await writeFile(output+'/.stamp',format);
console.log(rows.length+' puzzle geometry models generated');
