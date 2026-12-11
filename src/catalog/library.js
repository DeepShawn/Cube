import generated from './registry.json' with {type:'json'};
import referenceList from './references.json' with {type:'json'};
import collection from './collection.json' with {type:'json'};
import styles from './style-aliases.json' with {type:'json'};
import { featured } from './definitions.js';
export const models=[...featured,
  {id:'picture',name:'图案三阶魔方',en:'Picture Cube / Supercube',family:'图案与方向'},
  {id:'band222',name:'双联块捆绑二阶',en:'Bandaged 2×2×2',family:'捆绑'},
  {id:'gearshift',name:'变速齿轮魔方',en:'Gear Shift',family:'齿轮'},
  {id:'mirror',name:'三阶镜面魔方',en:'Mirror Blocks / Bump Cube',family:'形改'},
  {id:'clock',name:'魔表',en:"Rubik's Clock",family:'拨盘'},
  {id:'sq1',name:'Square-1',en:'Square-1 / Cube 21',family:'切割变形'},
  ...generated];
export const byId=new Map(models.map(m=>[m.id,m]));
// Loose folding is for search only. Operators and word boundaries can identify
// different specimens (Tomas Ball and Tomasball have different mechanisms).
export const normalizeName=s=>s.normalize('NFKD').toLowerCase().replace(/[×✕]/g,'x').replace(/[^\p{L}\p{N}]/gu,'');
const headingKey=name=>name.normalize('NFKC').trim().toLowerCase().replace(/[‘’]/g,"'").replace(/[‐‑]/g,'-')
  .replace(/(\d)[×✕](?=\d)/g,'$1x').replace(/\s+/g,' ');
// These source headings describe the same mechanism and sticker layout.
// Exact headings keep named modifications such as Crazy 4×4 and Gear Cube
// Extreme separate from the standard cube and from Meffert's Gear Shift.
const namedAliases={
  '222': ["2×2×2 Rubik's Pocket Cube","Rubik's Pocket Cube","Pocket Cube","二阶"],
  '333': ["3×3×3 Rubik's Cube","Rubik's Cube","三阶"],
  'pg-4x4x4': ["4×4×4 Rubik's Revenge","Rubik's Revenge","四阶"],
  'pg-5x5x5': ["5×5×5 Professor's Cube","Professor's Cube","五阶"],
  'pg-6x6x6': ['6×6×6 V-cube','V-Cube 6','六阶'],
  'pg-7x7x7': ['7×7×7 V-cube','V-Cube 7','七阶'],
  'pg-cuboid-2x2x3':['2×2×3, Tower Cube','Tower Cube'],
  'pg-cuboid-2x3x3':["3×3×2, Rubik's Domino","Rubik's Domino"],
  'pg-fto':['Face-turning Octahedron','Face Turning Octahedron'],
  'pg-dino':['Dino Cube'], 'pg-helicopter':['Helicopter Cube'],
  'band222':['Bandaged 2×2×2','双联块二阶','捆绑二阶'],
  'gearshift':['Gear Shift',"Meffert's Gear Shift",'变速齿轮'],
  'clock':["Rubik's Clock"],'sq1':['Square 1 / Cube 21','Square-1','Cube 21'],
  'picture':['Picture Cube','Supercube','Super Cube','方向中心三阶','图案魔方'],
  'mirror':['Mirror Blocks','Bump Cube'],'pg-mastermorphix':['Mastermorphix'],
};
const lookup=new Map();
for(const model of models){
  for(const name of [model.name,model.en,...(namedAliases[model.id]||[])])lookup.set(headingKey(name),model.id);
}
const specimenModels=new Map(),styleTerms=new Map();
for(const {id,article,specimens,aliases} of styles){
  for(const specimen of specimens)specimenModels.set(article+'#'+headingKey(specimen),id);
  styleTerms.set(id,[...(styleTerms.get(id)||[]),...aliases]);
}
const jaap='https://www.jaapsch.net/puzzles/';
const photoRoot=jaap+'images/collection/big/';
function modelFor(name,allowCuboidDimensions=true) {
  const key=headingKey(name),exact=lookup.get(key);
  if(exact)return exact;
  const rect=key.match(/^(\d+)x(\d+)x(\d+)$/);
  if(rect&&allowCuboidDimensions){
    const id='pg-cuboid-'+rect.slice(1).map(Number).sort((a,b)=>a-b).join('x');
    if(byId.has(id))return id;
  }
}
// An unqualified "Pocket Cube" in this particular gallery is an offset puzzle.
// The numbered Rubik's Domino has its own dot input convention. Mixed-colour
// Holey Megaminx photographs include both 12-colour and two-colour specimens.
const separateSpecimens=new Set(['Pocket Cube','Domino','Russian Domino','Holey Megaminx','4x4x6']);
const indexedReferences=new Map();
for(const [name,path,family] of referenceList){
  if(/^\(\d+\)$/.test(name))continue;
  indexedReferences.set(headingKey(name)+'#'+path,{name,family,source:jaap+path,id:modelFor(name),photos:[]});
}
for(const {name,article,photos} of collection){
  const key=headingKey(name),sourceKey=key+'#'+article;
  let existing=indexedReferences.get(sourceKey);
  if(!existing&&!article){
    // The gallery sometimes has a photograph only (e.g. 3×3×4), while
    // the same unambiguous heading already has a mechanism article.
    const matches=[...indexedReferences].filter(([k])=>k.startsWith(key+'#'));
    if(matches.length===1)existing=matches[0][1];
  }
  const links=photos.map(file=>photoRoot+file);
  const listed=specimenModels.get(article+'#'+key);
  if(existing){
    existing.photos.push(...links);
    if(listed)existing.id=listed;
    else if(separateSpecimens.has(name))existing.id=undefined;
  } else indexedReferences.set(sourceKey,{name,family:'实物收藏',source:article?jaap+article:links[0],
    id:listed||(separateSpecimens.has(name)?undefined:modelFor(name,false)),photos:links});
}
export const references=[...indexedReferences.values()];
const searchIndex=new Map(models.map(m=>[m.id,[m.name,m.en,...(namedAliases[m.id]||[]),...(styleTerms.get(m.id)||[]),
  ...references.filter(r=>r.id===m.id).map(r=>r.name)].map(normalizeName)]));
export function matchesModel(model,query){
  const word=normalizeName(query);
  return !word||searchIndex.get(model.id).some(name=>name.includes(word));
}
const cache=new Map();
export function loadModel(id){
  if(!byId.has(id)||!id.startsWith('pg-'))return Promise.reject(Error('未知型号'));
  const cached=cache.get(id);
  if(cached){cache.delete(id);cache.set(id,cached);return cached;}
  const request=(async()=>{
    const embedded=document.getElementById('cube-model-'+id);
    if(embedded){
      const data=Uint8Array.from(atob(embedded.textContent),c=>c.charCodeAt(0));
      const bytes=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Response(bytes).json();
    }
    const res=await fetch(import.meta.env.BASE_URL+'models/'+id+'.json');
    if(!res.ok)throw Error('下载型号失败，请重试。');return res.json();
  })().catch(e=>{if(cache.get(id)===request)cache.delete(id);throw e;});
  cache.set(id,request);
  if(cache.size>6)cache.delete(cache.keys().next().value);
  return request;
}
