import {pocket} from '../puzzles/pocket.js';

export const cornerNames=['URF','UFL','ULB','UBR','DFR','DLF','DBL','DRB'];
const corners=[[3,4,9],[2,8,17],[0,16,21],[1,20,5],[13,11,6],[12,19,10],[14,23,18],[15,7,22]];
const identity=cornerNames.map(name=>name.split('').sort().join(''));
const bandPairs=[[5,6],[3,7]];
export function bandLabels(state) {
  const slots=corners.map(facelets=>identity.indexOf(facelets.map(i=>state[i]).sort().join('')));
  const marked=Array(24).fill('');
  slots.forEach((which,slot)=>{const band=bandPairs.findIndex(pair=>pair.includes(which));
    if(band>=0)for(const i of corners[slot])marked[i]=band===0?'A':'B';});
  return {slots,marked};
}
function permits(state,move) {
  const {slots}=bandLabels(state);
  return bandPairs.every(pair=>{
    const a=slots.indexOf(pair[0]),b=slots.indexOf(pair[1]);
    return a>=0 && b>=0 && cornerNames[a].includes(move[0])===cornerNames[b].includes(move[0]);
  });
}
const bandMoves=['U',"U'",'U2','R',"R'",'R2'];
let bandGraph;
function graph() {
  if(bandGraph)return bandGraph;
  const nodes=[pocket.solved],index=new Map([[pocket.solved,0]]),adj=[];
  for(let i=0;i<nodes.length;i++){
    const state=nodes[i],next={};
    for(const move of bandMoves) {
      if(!permits(state,move))continue;
      const after=pocket.apply(state,move);
      if(!index.has(after)){index.set(after,nodes.length);nodes.push(after);}
      next[move]=index.get(after);
    }
    adj.push(next);
  }
  if(nodes.length!==84)throw Error('捆绑二阶的可达图不完整。');
  bandGraph={nodes,index,adj};return bandGraph;
}
function validateBand(state){
  if(typeof state!=='string'||state.length!==24||/[^URFDLB]/.test(state))return '请完整录入二阶六面二十四格。';
  if(!graph().index.has(state))return '起点或目标不在该握法的 84 个可达局面中，请检查连块与朝向。';
  return null;
}
function solveBand(a,b){
  const error=validateBand(a)||validateBand(b);if(error)throw Error(error);
  const {nodes,index,adj}=graph();
  const start=index.get(a),goal=index.get(b),queue=[start];
  const previous=Array(nodes.length).fill(-1),last=[];
  previous[start]=start;
  for(let i=0;i<queue.length && previous[goal]<0;i++){
    for(const [move,to] of Object.entries(adj[queue[i]])){
      if(previous[to]>=0)continue;
      previous[to]=queue[i];last[to]=move;queue.push(to);
    }
  }
  const result=[];
  for(let n=goal;n!==start;n=previous[n])result.push(last[n]);
  return result.reverse();
}
const band = {
 id:'band222', name:'双联块捆绑二阶',url:'https://www.jaapsch.net/puzzles/band222.htm',faces:[...'URFDLB'],solved:pocket.solved,moves:bandMoves,
 legal(state,move){return !!graph().adj[graph().index.get(state)]?.hasOwnProperty(move);},
 apply(state,move){const g=graph(),to=g.adj[g.index.get(state)]?.[move];if(to===undefined)throw Error('这一层会切开连块，无法转动。');return g.nodes[to];},
 validate:validateBand,solve:solveBand,
 scramble(){const g=graph();return solveBand(pocket.solved,g.nodes[1+Math.floor(Math.random()*(g.nodes.length-1))]);},
 lessons:[],
};
export const teeth=[8,5,8,5,5,8,5,8];
const gearMoves=[...'AURFDLB'].flatMap(face=>[face,face+"'"]);
const parseGear=m=>{
 const match=/^([AURFDLB])(?:(['′])|([+-]\d+))?$/.exec(m);
 if(!match)throw Error('无法识别的齿轮转动。');
 return [match[1],match[2]?-1:Number(match[3]||1)];
};
const mod=(x,n)=>(x%n+n)%n;
function validateGear(s){
  if(typeof s!=='string'||!/^\d{8}$/.test(s))return '请填入八个角的齿位。';
  const v=[...s].map(Number);
  if(v.some((x,i)=>x>=teeth[i]))return '大齿轮的齿位是 0–7，小齿轮的齿位是 0–4。';
  if(v.reduce((n,x,i)=>n+(teeth[i]===8?x:0),0)%2)return '四个大齿轮的总齿位必须为偶数，请核对角读数。';
  return null;
}
function turnGear(state,m) {
 const delta=gearTurnDeltas(m);
 return [...state].map((v,i)=>mod(Number(v)+delta[i],teeth[i])).join('');
}
export function gearTurnDeltas(m) {
 const [f,n]=parseGear(m);
 return teeth.map((size,i)=>f==='A'||cornerNames[i].includes(f)?(size===8?n:-n):0);
}
const axes=['A','U','R','F'];
let gearTables;
function buildGears(){
 if(gearTables)return gearTables;
 gearTables={};
 for(const size of [8,5]){
   const ids=teeth.map((n,i)=>n===size?i:-1).filter(i=>i>=0);
   const states=new Map();
   for(let word=0;word<size**4;word++){
     let code=word;const counts=axes.map(()=>{const x=code%size;code=Math.floor(code/size);return x;});
     const d=ids.map(i=>mod(axes.reduce((s,f,k)=>s+((f==='A'||cornerNames[i].includes(f))?counts[k]:0),0)*(size===8?1:-1),size)).join('');
     if(!states.has(d))states.set(d,counts);
   }
   if(states.size!==(size===8?2048:625))throw Error('变速齿轮状态表不完整。');
   gearTables[size]={ids,states};
 }
 return gearTables;
}
function solveGear(a,b){
 const error=validateGear(a)||validateGear(b);if(error)throw Error(error);
 const tables=buildGears();
 const residues=[8,5].map(size=>{
   const {ids,states}=tables[size];
   return states.get(ids.map(i=>mod(Number(b[i])-Number(a[i]),size)).join(''));
 });
 const result=[];
 // CRT combines the step counts that produce the right 8- and 5-tooth poses.
 axes.forEach((f,i)=>{
   let n=residues[0][i];while(n%5!==residues[1][i])n+=8;
   if(n>20)n-=40;
   if(n)result.push(n===1?f:n===-1?f+"'":f+(n>0?'+':'')+n);
 });
 if(result.reduce(turnGear,a)!==b)throw Error('齿轮回放未到达目标。');
 return result;
}
const gear={
 id:'gearshift',name:'变速齿轮魔方',url:'https://www.jaapsch.net/puzzles/gearshift.htm',faces:cornerNames,
 solved:'00000000',moves:gearMoves,legal:(_,m)=>{try{parseGear(m);return true;}catch{return false;}},
 apply:turnGear,validate:validateGear,solve:solveGear,
 scramble(){let s;do{s=teeth.map(n=>Math.floor(Math.random()*n)).join('');}while(s==='00000000'||validateGear(s));return solveGear('00000000',s);},
 lessons:[],
};
export function mechanicalInverse(sequence) {
 return sequence.slice().reverse().map(m=>{
   if(m.endsWith('2')&&m.length===2)return m;
   if(m.length===1)return m+"'";
   if(m.endsWith("'"))return m.slice(0,-1);
   const [f,n]=parseGear(m);return f+(-n>0?'+':'')+-n;
 });
}
const lesson=(title,steps,algorithm)=>({title,steps,algorithm});
band.lessons=[
 lesson('握住左下方的固定连块',['白上绿前，A 连块在底面左边，沿前后方向放置；B 连块在右后棱，方向竖直。字母 A、B 指同一块实体。','观察示例中的 R。两块同时进入转层或同时留在外面才能转动；若切层穿过连块，操作键会锁住。'],['R']),
 lesson('先移动连块，再打开另一条转轴',['观察 B 的两个部分。先转现在能自由运动的层，将它们带到目标切层的同侧。','在示例中跟随两种转轴的交替，每步都确认 U、R 当前是否能转。遇到不同形态时，在求解页录入真实局面可获得合法最少步数。'],["U'","R'"]),
];
gear.lessons=[
 lesson('观察整机啮合',['A 表示整机闭合，大轮统一顺向走一齿，小轮反向走一齿。这里的“齿位”从该角复原时的标记开始计数。','演示前后比较不同齿轮。大轮走八齿满一圈，而小轮五齿满一圈。'],['A']),
 lesson('拉开一轴，分开转两半',['U 表示沿上下轴拉开，以一个大轮的正方向让上半四齿轮走一齿，再合上。D 只带动下半。其余四个面按同样方法操作。','观察 F 与 R 的公共角，会经历两次转动；不在这两面上的角不会改变。'],['F',"R'"]),
 lesson('按目标齿位分组补偿',['读出八个角相对复原标记的齿位，填入起点；目标可以是标准全零，也可以逐角设定。','公式如 U+3 表示沿上下轴拉开后，上半往正方向连续走三齿。每栏用大轮齿向判断正负，依次完成即可。'],['A+2','U-3','R+4']),
];
export function mechanical(id){if(id==='band222')return band;if(id==='gearshift')return gear;throw Error('未知机械魔方。');}
export function mechanicalScramble(id){return mechanical(id).scramble();}
