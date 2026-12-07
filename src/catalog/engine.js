import {searchCatalog} from './search.js';
import {colorChainSolve} from './chains.js';
import {supportsBigCube,solveBigCube,solveFto} from './advanced-solvers.js';
export const same = (a,b) => a.length===b.length && a.every((v,i)=>v===b[i]);
export const inverse = moves => moves.slice().reverse().map(([face,turn])=>[face,-turn]);
export const notation = ([face,power]) => face.replace(/^@/,'')+(Math.abs(power)===1?'':Math.abs(power))+(power<0?"'":'');
export function apply(model,state,[face,power]) {
  const cycles=model.turns[face];
  if (!cycles || !Number.isInteger(power)) throw Error('此型号没有该转动。');
  const out=state.slice();
  for(const cycle of cycles){
    const offset=((power%cycle.length)+cycle.length)%cycle.length;
    for(let i=0;i<cycle.length;i++)out[cycle[(i+offset)%cycle.length]]=state[cycle[i]];
  }
  return out;
}
export function applyAll(model,state,moves) {
  return applyRange(model,state,moves,0,moves.length);
}
export function applyRange(model,state,moves,from,to) {
  if(from===to)return state;
  const out=state.slice(),buffer=[],direction=to>from?1:-1;
  for(let step=from;step!==to;step+=direction){
    const [face,originalPower]=moves[direction>0?step:step-1];
    const power=direction*originalPower;
    const cycles=model.turns[face];
    if(!cycles || !Number.isInteger(power))throw Error('此型号没有该转动。');
    for(const cycle of cycles){
      const n=cycle.length,shift=(power%n+n)%n;
      if(!shift)continue;
      for(let i=0;i<n;i++)buffer[i]=out[cycle[i]];
      for(let i=0;i<n;i++)out[cycle[(i+shift)%n]]=buffer[i];
    }
  }
  return out;
}
export function scrambleModel(model,length=12) {
  const result=[];
  for(let i=0;i<length;i++){
    const choices=model.selectable.filter(m=>m!==result.at(-1)?.[0]);
    const name=choices[Math.floor(Math.random()*choices.length)]??model.selectable[0];
    result.push([name,Math.random()<.5?1:-1]);
  }
  return result;
}
function key(colors){return colors.join(',');}
function signature(colors){
  const patterns=colors.map((_,i)=>key(colors.slice(i).concat(colors.slice(0,i))));
  return patterns.sort()[0];
}
export function validateCatalog(model,state){
  if(!Array.isArray(state)||state.length!==model.solved.length||state.some(c=>!Number.isInteger(c)||c<0||c>=model.palette.length))return '有未识别的面片。';
  const counts=Array(model.palette.length).fill(0);
  state.forEach((c,i)=>{counts[c]++;counts[model.solved[i]]--;});
  const diff=counts.findIndex(n=>n!==0);
  if(diff>=0)return model.faceNames[diff]+' 面颜色数量与标准局面不符。';
  for(const slots of Object.values(model.pieces)){
    const bag=new Map();
    for(const slot of slots){
      const goal=signature(slot.map(i=>model.solved[i])),now=signature(slot.map(i=>state[i]));
      bag.set(goal,(bag.get(goal)||0)+1);bag.set(now,(bag.get(now)||0)-1);
    }
    if([...bag.values()].some(n=>n!==0))return '相同轨道上的块色组合不匹配，请检查相邻贴纸与朝向。';
  }
  return null;
}
function stabilize(model,a,b){
  let current=a,steps=[];
  for(const {slots,choices} of model.stabilizer){
    if(slots.every(i=>current[i]===b[i]))continue;
    let matched=false;
    for(const alg of choices){
      const trial=applyAll(model,current,alg);
      if(!slots.every(i=>trial[i]===b[i]))continue;
      steps=steps.concat(alg);current=trial;matched=true;break;
    }
    if(!matched)throw Error('此局面的排列或朝向与该型号的合法状态不相容。');
  }
  if(!same(current,b))throw Error('无法将此标签排列归入该型号的状态群。');
  return steps;
}
export function solveCatalog(model,a,b,{traceA=null,traceB=null,budgetMs=4000,solveSkeleton=null,allowContinuous=false}={}){
  const time=allowContinuous && budgetMs===0 ? Infinity : Number.isFinite(budgetMs)&&budgetMs>0 ? budgetMs : 4000;
  for(const s of [a,b]){const error=validateCatalog(model,s);if(error)throw Error(error);}
  if(same(a,b))return [];
  let result;
  if(model.stabilizer)result=model.id==='pg-fto'?solveFto(model,a,b,stabilize):stabilize(model,a,b);
  else {
    const left=Array.isArray(traceA)?traceA:same(a,model.solved)?[]:null;
    const right=Array.isArray(traceB)?traceB:same(b,model.solved)?[]:null;
    if(left&&right && same(applyAll(model,model.solved,left),a)&&same(applyAll(model,model.solved,right),b))result=inverse(left).concat(right);
    else if(supportsBigCube(model) && solveSkeleton)result=solveBigCube(model,a,b,solveSkeleton);
    else if(model.colorChain)result=colorChainSolve(model,a,b,apply,time);
    else result=searchCatalog(model,a,b,time);
  }
  if(!same(applyAll(model,a,result),b))throw Error('结果未通过逐片复核，请检查输入。');
  return result;
}
