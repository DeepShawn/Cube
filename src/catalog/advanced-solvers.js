// Constructive reduction for multi-layer cubes, using the geometry supplied by
// the catalog. All words below refer to single slices (e.g. 2F is not Fw).
import { SOLVED, validate } from '../cube.js';

const corners=[[8,9,20],[6,18,38],[0,36,47],[2,45,11],[29,26,15],[27,44,24],[33,53,42],[35,17,51]];
const edges=[[5,10],[7,19],[3,37],[1,46],[32,16],[28,25],[30,43],[34,52],[23,12],[21,41],[50,39],[48,14]];
const sign=p=>p.reduce((v,x,i)=>v^(p.slice(i+1).filter(y=>y<x).length%2),0);
const inv=word=>word.slice().reverse().map(([f,n])=>[f,-n]);
const key=colors=>[...colors].sort().join('');
const compileCache=new Map();

function skeleton(model,state) {
  const result=[...SOLVED];
  for(const slots of Object.values(model.pieces)) {
    const table=slots.length===8 && slots[0].length===3?corners:
      slots.length===12 && slots[0].length===2?edges:null;
    if(!table)continue;
    for(const piece of slots) {
      const homes=piece.map(i=>model.faceNames[model.solved[i]]);
      const target=table.find(t=>key(t.map(i=>SOLVED[i]))===key(homes));
      if(!target)throw Error('无法对应核心块的方位。');
      piece.forEach((idx,i)=>result[target.find(slot=>SOLVED[slot]===homes[i])]=model.faceNames[state[idx]]);
    }
  }
  let s=result.join(''),error=validate(s);
  if(error?.includes('奇偶性') && !Object.values(model.pieces).some(s=>s.length===12 && s[0].length===2)) {
    [result[10],result[19]]=[result[19],result[10]];
    s=result.join(''); error=validate(s);
  }
  if(error)throw Error('核心块：'+error);
  return s;
}
function permutations(model) {
  const out={};
  for(const face of model.selectable) {
    const map=Array.from({length:model.solved.length},(_,i)=>i);
    for(const cycle of model.turns[face])cycle.forEach((x,i)=>{map[x]=cycle[(i+1)%cycle.length];});
    out[face]=map;
  }
  return out;
}
function apply(model,state,[f,n]) {
  const next=state.slice();
  for(const cyc of model.turns[f]) {
    const d=(n%cyc.length+cyc.length)%cyc.length;
    cyc.forEach((x,i)=>{next[cyc[(i+d)%cyc.length]]=state[x];});
  }
  return next;
}
const applyWord=(model,state,word)=>word.reduce((s,m)=>apply(model,s,m),state);
function seedWords(model) {
  const innerF=model.selectable.filter(f=>/^\d+F$/.test(f));
  const out=[];
  for(const a of ['D',...innerF.map(f=>f.replace('F','D'))]) {
    const A=[[a,1],['F',1],[a,-1]];
    for(const f of innerF.flatMap(f=>[f,f.replace('F','B')])) {
      out.push([...A,[f,1],...inv(A),[f,-1]]);
    }
    if(a!=='D') {
      // At odd N the middle slice is represented by turning its complement
      // and conjugating the rest of the algorithm into the rotated frame.
      const complement=model.selectable.filter(f=>/[FB]$/.test(f)).map(f=>[f,f.endsWith('F')?1:-1]);
      const rotated=inv(A).map(([f,n])=>[f.replace('D','L'),n]);
      out.push([...A,...complement,...rotated,...inv(complement)]);
    }
  }
  return out;
}
function compile(model) {
  const perms=permutations(model);
  const orbitBag=Object.entries(model.pieces).filter(([,slots])=>slots.length===24);
  const orbits=orbitBag.map(([name,raw])=>{
    let slots=raw;
    if(raw[0].length===2) {
      // Wing orientation is fixed by its handedness. The 48 wing stickers
      // split into two 24-element sticker orbits, one sticker per slot.
      const orbit=new Set([raw[0][0]]);
      for(const i of orbit)for(const p of Object.values(perms))orbit.add(p[i]);
      if(orbit.size!==24)throw Error('无法确定翼棱的左右手性。');
      slots=raw.map(([a,b])=>orbit.has(a)?[a,b]:[b,a]);
    }
    const slotOf=new Map(slots.flatMap((s,i)=>s.map(v=>[v,i])));
    const slotTurns=Object.fromEntries(Object.entries(perms).map(([f,p])=>[f,slots.map(s=>slotOf.get(p[s[0]]))]));
    return {name,slots,slotOf,slotTurns,wing:slots[0].length===2};
  });
  const labels=model.solved.map((_,i)=>i);
  for(const word of seedWords(model)) {
    const after=applyWord(model,labels,word);
    const changed=labels.filter(i=>i!==after[i]);
    if(!changed.length)continue;
    const orbit=orbits.find(o=>!o.seed && o.slotOf.has(changed[0]));
    if(!orbit||changed.length!==3*orbit.slots[0].length||changed.some(i=>!orbit.slotOf.has(i)))continue;
    const x=orbit.slotOf.get(changed[0]);
    const y=orbit.slotOf.get(after.indexOf(orbit.slots[x][0]));
    const z=orbit.slotOf.get(after.indexOf(orbit.slots[y][0]));
    if(new Set([x,y,z]).size!==3)continue;
    orbit.seed={word,triple:[x,y,z]};
  }
  if(orbits.some(o=>!o.seed))throw Error('该阶数缺少完整的轨道还原公式。');
  return orbits.sort((a,b)=>Number(b.wing)-Number(a.wing));
}
const tripleCode=(x,y,z)=>24*(24*x+y)+z;
function conjugations(orbit) {
  if(orbit.paths)return orbit.paths;
  const {triple}=orbit.seed;
  const words=[],turns=[];
  for(const [f,p] of Object.entries(orbit.slotTurns)) {
    if(p.every((v,i)=>i===v))continue;
    for(const n of [1,-1,2]){
      words.push([f,n]);
      turns.push(n===1?p:n===2?p.map(i=>p[i]):p.map((_,i)=>p.indexOf(i)));
    }
  }
  const parent=new Int16Array(24**3).fill(-2),move=new Uint8Array(24**3),queue=[];
  for(let k=0;k<3;k++) {
    const id=tripleCode(triple[k],triple[(k+1)%3],triple[(k+2)%3]);
    parent[id]=-1;queue.push(id);
  }
  for(let i=0;i<queue.length;i++) {
    const code=queue[i],z=code%24,y=Math.floor(code/24)%24,x=Math.floor(code/576);
    for(let m=0;m<turns.length;m++) {
      const p=turns[m],next=tripleCode(p[x],p[y],p[z]);
      if(parent[next]!==-2)continue;
      parent[next]=code;move[next]=m;queue.push(next);
    }
  }
  orbit.paths={parent,move,words};return orbit.paths;
}
function turnTriple(orbit,i,j,k) {
  let code=tripleCode(i,j,k);
  const {parent,move,words}=conjugations(orbit);
  if(parent[code]===-2)throw Error('未找到三循环的准备动作。');
  const back=[];
  while(parent[code]!==-1){back.push(words[move[code]]);code=parent[code];}
  const setup=back.reverse();
  return [...inv(setup),...orbit.seed.word,...setup];
}
function assignment(slots,a,b) {
  const src=slots.map(s=>s.map(i=>a[i]).join(','));
  const dst=slots.map(s=>s.map(i=>b[i]).join(','));
  const p=src.map((x,i)=>x===dst[i]?i:-1),used=new Set(p.filter(x=>x>=0));
  for(let i=0;i<p.length;i++)if(p[i]===-1) {
    const j=dst.findIndex((x,j)=>x===src[i]&&!used.has(j));
    if(j===-1)throw Error('此轨道含有不可能的块色组合或翼棱手性。');
    p[i]=j;used.add(j);
  }
  return {p,src};
}
function simplify(word) {
  const out=[];
  for(const [f,n] of word) {
    let power=n;
    if(out.length && out[out.length-1][0]===f)power+=out.pop()[1];
    power=(power%4+4)%4;
    if(power)out.push([f,power===3?-1:power]);
  }
  return out;
}
export function supportsBigCube(model) {
  const n=model.id.match(/^pg-(\d+)x\1x\1$/);
  return !!n && +n[1]>=4 && +n[1]<=40;
}
export function solveBigCube(model,a,b,solveSkeleton) {
  if(!supportsBigCube(model))throw Error('当前构造求解器要求标准高阶立方体。');
  const fixed=Object.values(model.pieces).find(s=>s.length===6 && s[0].length===1);
  if(fixed?.some(([i])=>a[i]!==b[i]))throw Error('固定中心不匹配，请确认起点和目标的握持方向。');
  const core=solveSkeleton(skeleton(model,a),skeleton(model,b));
  const result=core.map(m=>[m[0],m.endsWith('2')?2:m.endsWith("'")?-1:1]);
  let current=applyWord(model,a.slice(),result);
  if(!compileCache.has(model.id)){compileCache.clear();compileCache.set(model.id,compile(model));}
  const orbits=compileCache.get(model.id);
  for(const o of orbits) {
    let {p,src}=assignment(o.slots,current,b);
    if(sign(p)) {
      if(o.wing) {
        const face=Object.keys(o.slotTurns).find(f=>/^\d/.test(f)&&sign(o.slotTurns[f]) &&
          orbits.every(other=>other===o || !other.wing || other.slotTurns[f].every((x,i)=>x===i)));
        if(!face)throw Error('无法校正该翼棱轨道的奇偶性。');
        result.push([face,1]);current=apply(model,current,[face,1]);
        p=assignment(o.slots,current,b).p;
      } else {
        // Same-colour centre pieces are interchangeable. Choose an even lift.
        const i=src.findIndex((v,i)=>src.indexOf(v)<i);
        if(i<0)throw Error('中心块不允许此排列。');
        const j=src.indexOf(src[i]);[p[i],p[j]]=[p[j],p[i]];
      }
    }
    let i;
    while((i=p.findIndex((x,i)=>x!==i))!==-1) {
      const j=p[i];
      const k=p[j]!==i?p[j]:p.findIndex((x,h)=>x!==h && h!==i && h!==j);
      if(k<0)throw Error('轨道排列奇偶性不相容。');
      const word=turnTriple(o,i,j,k);
      result.push(...word);
      // A verified pure cycle changes just these three pieces. Updating their
      // stickers avoids copying thousands of facelets for every setup turn.
      for(let h=0;h<o.slots[0].length;h++) {
        const x=o.slots[i][h],y=o.slots[j][h],z=o.slots[k][h];
        [current[x],current[y],current[z]]=[current[z],current[x],current[y]];
      }
      [p[i],p[j],p[k]]=[p[k],p[i],p[j]];
    }
  }
  if(current.some((x,i)=>x!==b[i]))throw Error('高阶公式回放未到达目标。');
  return simplify(result);
}

// FTO centres are three indistinguishable pieces per face across two disjoint
// 12-centre orbits. Choose a labelled lift, then test both permutation
// parities in each centre orbit against the full stabilizer chain.
export function solveFto(model,a,b,stabilize) {
  const labels=Array(a.length);
  const orbits=[];
  const all=new Set(model.pieces.CENTERS.flat());
  while(all.size) {
    const orbit=new Set([all.values().next().value]);
    for(const i of orbit) for(const face of model.selectable) {
      for(const cycle of model.turns[face])if(cycle.includes(i))for(const j of cycle)orbit.add(j);
    }
    for(const i of orbit)all.delete(i);
    orbits.push([...orbit]);
  }
  const swaps=[];
  for(const orbit of orbits) {
    const target=new Map(),source=new Map();
    for(const i of orbit){
      if(!target.has(b[i]))target.set(b[i],[]);
      if(!source.has(a[i]))source.set(a[i],[]);
      target.get(b[i]).push(i);source.get(a[i]).push(i);
    }
    for(const [color,from] of source) {
      const to=target.get(color);
      if(!to||from.length!==to.length)throw Error('八面体中心色不属于同一可达轨道。');
      from.forEach((i,j)=>labels[i]=to[j]);
    }
    const pair=[...source.values()].find(s=>s.length>=2);
    if(pair)swaps.push(pair.slice(0,2));
  }
  for(const [name,slots] of Object.entries(model.pieces)) {
    if(name==='CENTERS')continue;
    const used=new Set();
    for(const slot of slots) {
      const goal=slots.find(dest=>!used.has(dest) && key(dest.map(i=>b[i]))===key(slot.map(i=>a[i])));
      if(!goal)throw Error('八面体的角块或棱块配色不一致。');
      used.add(goal);
      slot.forEach(i=>{labels[i]=goal.find(j=>a[i]===b[j]);});
    }
  }
  const home=b.map((_,i)=>i);
  for(let mask=0;mask<2**swaps.length;mask++) {
    const current=labels.slice();
    swaps.forEach(([x,y],i)=>{if(mask&(1<<i))[current[x],current[y]]=[current[y],current[x]];});
    try{return stabilize(model,current,home);}catch{/* Try the next equal-color labelling. */}
  }
  throw Error('八面体的块位、朝向或排列奇偶性不相容。');
}
