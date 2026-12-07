// Compile the two small-event stabilizer chains from the pinned cubing release.
// Retain only sticker indices and move notation needed for offline replay.
import {readdir} from 'node:fs/promises';
import {puzzles} from 'cubing/puzzles';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const chunks='node_modules/cubing/dist/lib/cubing/chunks';
export async function addStabilizer(name, keys, makeCycles, turns) {
  if(!['megaminx','skewb','FTO'].includes(name)) return;
  const prefix=name==='FTO'?'search-dynamic-sgs-unofficial-':'search-dynamic-sgs-side-events-';
  const chunk=(await readdir(chunks)).find(f=>f.startsWith(prefix)&&f.endsWith('.js'));
  const lib=await import(pathToFileURL(resolve(chunks,chunk)));
  const [kp,table]=await Promise.all(name==='FTO'?[puzzles.fto.kpuzzle(),lib.sgsDataFTO()]:name==='skewb'?[lib.skewbKPuzzleWithoutMOCached(),lib.sgsDataSkewb()]:[lib.cachedMegaminxKPuzzleWithoutMO(),lib.cachedSGSDataMegaminx()]);
  const aliases=new Map();
  const describe=cycles=>cycles.map(c=>{const min=c.indexOf(Math.min(...c));return c.slice(min).concat(c.slice(0,min)).join(',');}).sort().join('|');
  const known=new Map(Object.entries(turns).map(([word,cycles])=>[describe(cycles),word]));
  function token(move) {
    const face=move.quantum.toString();
    if(!aliases.has(face)){
      const cycles=makeCycles(kp.moveToTransformation(move.quantum.toString()).transformationData);
      let label=known.get(describe(cycles));
      if(!label){label='@'+face;turns[label]=cycles;}
      aliases.set(face,label);
    }
    return [aliases.get(face),move.amount];
  }
  return table.ordering.map(step=>({
    slots:step.pieceOrdering.flatMap(({orbitName,permutationIdx})=>keys.flatMap(([o,s],i)=>o===orbitName && s===permutationIdx ? [i]:[])),
    choices:Object.values(step.lookup).map(item=>[...item.alg.experimentalLeafMoves()].map(token)),
  }));
}
