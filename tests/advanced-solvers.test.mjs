import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {KPuzzle} from 'cubing/kpuzzle';
import {getPuzzleGeometryByName} from 'cubing/puzzle-geometry';
import {apply,applyAll,solveCatalog} from '../src/catalog/engine.js';
import {computeSolution} from '../src/solve-worker.js';

const model=id=>JSON.parse(readFileSync(new URL('../public/models/'+id+'.json',import.meta.url)));
function seededMoves(m,seed,length) {
  const moves=[];
  let n=seed;
  for(let i=0;i<length;i++) {
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    moves.push([m.selectable[n%m.selectable.length],[1,2,-1][(n>>>9)%3]]);
  }
  return moves;
}
const plainApply=(m,state,word)=>word.reduce((s,move)=>apply(m,s,move),state);
test('独立贴色的所有标准高阶型号均可构造到指定目标，并回放全部贴纸',()=>{
  for(const n of [4,5,6,7,8,9,10,11,12,13,20,30,40]) {
    const m=model('pg-'+[n,n,n].join('x'));
    const a=plainApply(m,m.solved,seededMoves(m,271+n,19));
    const b=plainApply(m,m.solved,seededMoves(m,13281+n,21));
    const before=a.slice();
    const moves=solveCatalog(m,a,b,{solveSkeleton:computeSolution});
    assert.deepEqual(a,before,'input mutation at '+n);
    assert.deepEqual(applyAll(m,a,moves),b,'replay at '+n);
    if(n<=7)assert.deepEqual(plainApply(m,a,moves),b,'independent turn replay at '+n);
  }
});
test('四阶公式与独立 KPuzzle 的分块和朝向一致，含内层与翼棱奇偶',()=>{
  const m=model('pg-4x4x4'),aMoves=[['2R',1],['F',1],['2F',-1],['2B',1],['D',1]];
  const bMoves=[['B',1],['2L',-1],['U',2],['2U',-1]];
  const a=plainApply(m,m.solved,aMoves),b=plainApply(m,m.solved,bMoves);
  const path=solveCatalog(m,a,b,{solveSkeleton:computeSolution});
  const kp=new KPuzzle(getPuzzleGeometryByName('4x4x4').getKPuzzleDefinition(false));
  let actual=kp.identityTransformation();
  for(const [face,n] of aMoves.concat(path))actual=actual.applyTransformation(kp.moveToTransformation(face).selfMultiply(n));
  const stickers=Array(b.length);
  for(const [name,slots] of Object.entries(m.pieces))slots.forEach((indices,i)=>{
    const orbit=actual.transformationData[name],home=slots[orbit.permutation[i]],ori=orbit.orientationDelta[i];
    indices.forEach((sticker,j)=>stickers[sticker]=m.solved[home[(j-ori+home.length)%home.length]]);
  });
  assert.deepEqual(stickers,b);
});
test('四阶手涂单只翼棱翻转优先报告手性错误',()=>{
  const m=model('pg-4x4x4'),bad=m.solved.slice(),[a,b]=m.pieces.EDGES[0];
  [bad[a],bad[b]]=[bad[b],bad[a]];
  assert.throws(()=>solveCatalog(m,bad,m.solved,{solveSkeleton:computeSolution}),/手性|轨道/);
});
test('FTO 的两组中心颜色可区分，手填起点与目标可经稳定子链还原',()=>{
  const m=model('pg-fto');
  for(let i=0;i<24;i++){
    const a=plainApply(m,m.solved,seededMoves(m,2343+i,21));
    const b=plainApply(m,m.solved,seededMoves(m,75356+i,23));
    const moves=solveCatalog(m,a,b);
    assert.deepEqual(plainApply(m,a,moves),b);
  }
});
