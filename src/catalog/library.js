import generated from './registry.json';
import referenceList from './references.json';
import { featured } from './definitions.js';
export const models=[...featured,
  {id:'band222',name:'双联块捆绑二阶',en:'Bandaged 2×2×2',family:'捆绑'},
  {id:'gearshift',name:'变速齿轮魔方',en:'Gear Shift',family:'齿轮'},
  {id:'mirror',name:'三阶镜面魔方',en:'Mirror Blocks / Bump Cube',family:'形改'},
  {id:'clock',name:'魔表',en:"Rubik's Clock",family:'拨盘'},
  {id:'sq1',name:'Square-1',en:'Square-1 / Cube 21',family:'切割变形'},
  ...generated];
export const byId=new Map(models.map(m=>[m.id,m]));
const normalize=s=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
const aliases={'bandaged222':'band222','bandaged2x2x2':'band222','gearshift':'gearshift','mirrorblocks':'mirror','rubikscube':'333','pocketcube':'222','rubiksclock':'clock','square1':'sq1','square1cube21':'sq1','mastermorphix':'pg-mastermorphix','megaminx':'pg-megaminx','rubiksrevenge':'pg-4x4x4','professorscube':'pg-5x5x5'};
export const references=referenceList.map(([name,path,family])=>{
  const id=aliases[normalize(name)]||models.find(m=>normalize(m.en)===normalize(name))?.id;
  return {name,family,source:'https://www.jaapsch.net/puzzles/'+path,id};
});
const cache=new Map();
export function loadModel(id){
  if(!byId.has(id)||!id.startsWith('pg-'))return Promise.reject(Error('未知型号'));
  if(!cache.has(id))cache.set(id,(async()=>{
    const embedded=document.getElementById('cube-model-'+id);
    if(embedded){
      const data=Uint8Array.from(atob(embedded.textContent),c=>c.charCodeAt(0));
      const bytes=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(bytes).json();
    }
    const res=await fetch(import.meta.env.BASE_URL+'models/'+id+'.json');
    if(!res.ok)throw Error('下载型号失败，请重试。');return res.json();
  })().catch(e=>{cache.delete(id);throw e;}));
  return cache.get(id);
}
