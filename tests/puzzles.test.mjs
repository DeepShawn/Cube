import test from 'node:test';
import assert from 'node:assert/strict';
import {puzzles} from 'cubing/puzzles';
import {getPuzzle} from '../src/puzzles/index.js';
import {inverse} from '../src/puzzles/common.js';
import {solvePocket,liftPocket} from '../src/puzzles/pocket.js';
import {solvePyraminx} from '../src/puzzles/pyraminx-search.js';
import {computeSolution} from '../src/solve-worker.js';
import {validate as validateThree} from '../src/cube.js';

function swap(state,a,b) {
  const s=[...state];
  [s[a],s[b]]=[s[b],s[a]];
  return s.join('');
}
test('两种新型号的每个转动都是贴纸双射，可逆、可从纯数据在另一端复现',()=>{
  for(const id of ['222','pyram']) {
    const p=getPuzzle(id);
    for(const m of p.moveNames) {
      const map=p.definition.turns[m];
      assert.equal(new Set(map).size,p.solved.length);
      const s=p.apply(p.solved,m);
      assert.equal(p.validate(s),null);
      assert.equal(p.apply(s,inverse([m])[0]),p.solved);
      const stickers=Array(p.solved.length);
      map.forEach((to,from)=>stickers[to]=p.solved[from]);
      assert.equal(stickers.join(''),s);
    }
    for(const lesson of p.lessons) {
      const a=inverse(lesson.algorithm).reduce(p.apply,p.solved);
      assert.equal(p.validate(a),null);
      assert.notEqual(a,p.solved);
      assert.equal(lesson.algorithm.reduce(p.apply,a),p.solved);
    }
  }
});
test('二阶接受奇排列角块，并能报告单角扭转、镜像角和漏色',()=>{
  const p=getPuzzle('222'),s=p.solved;
  const once=p.apply(s,'R');
  assert.equal(validateThree(liftPocket(once)),null);
  const bad=[...s];
  [bad[3],bad[4],bad[9]]=[bad[9],bad[3],bad[4]];
  assert.match(p.validate(bad.join('')),/扭转/);
  assert.match(p.validate(swap(s,4,9)),/角块/);
  assert.ok(p.validate(s.slice(1)));
});
test('金字塔区分独立尖顶、联动层和轴心，拒绝单翻棱及单换棱',()=>{
  const p=getPuzzle('pyram'),s=p.solved;
  const changed=m=>[...p.apply(s,m)].filter((v,i)=>v!==s[i]).length;
  assert.equal(changed('u'),3);assert.equal(changed('U'),12);
  assert.match(p.validate(swap(s,1,21)),/翻转/);
  assert.match(p.validate(swap(s,21,10)),/奇偶/);
  assert.match(p.validate(swap(s,0,9)),/尖顶|轴心/);
  assert.deepEqual(solvePyraminx(s,s),[]);
  assert.deepEqual(solvePyraminx(s,p.apply(s,"r'")),["r'"]);
});
for(const [id,modelName] of [['222','2x2x2'],['pyram','pyraminx']]) {
  test(id+' 手工贴色 A 到 B，并在独立 cubing.js 模型逐步验算', async()=>{
    const p=getPuzzle(id),reference=await puzzles[modelName].kpuzzle();
    const cases=[
      [["R","U","R'","U'"],["F","U2","L","R'"]],
      [["U","R","L'","B"],["R'","U","B'","L","u","r'"]],
    ];
    const outputs=id==='222'?[cases[0]]:[cases[1]];
    for(let i=0;i<(id==='222'?8:40);i++) outputs.push([p.scramble(),p.scramble()]);
    for(const [aMoves,bMoves] of outputs) {
      const a=aMoves.reduce(p.apply,p.solved),b=bMoves.reduce(p.apply,p.solved);
      const solution=id==='222'?await solvePocket(a,b,{},computeSolution):solvePyraminx(a,b);
      assert.equal(solution.reduce(p.apply,a),b);
      const start=reference.defaultPattern().applyAlg(aMoves.join(' '));
      const goal=reference.defaultPattern().applyAlg(bMoves.join(' '));
      assert.ok(start.applyAlg(solution.join(' ')).isIdentical(goal));
    }
  });
}
