import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { apply, applyAll, inverse, solveCatalog, validateCatalog } from '../src/catalog/engine.js';

const root = new URL('../public/models/', import.meta.url);
const read = file => JSON.parse(readFileSync(new URL(file, root)));
const rows = read('index.json');

function generatedMoves(model, seed, count) {
  const moves = [];
  let next = seed;
  for (let i=0; i<count; i++) {
    next = (Math.imul(next, 1664525) + 1013904223) >>> 0;
    moves.push([model.selectable[next % model.selectable.length], next & 4096 ? 1 : -1]);
  }
  return moves;
}

test('目录每个几何型号均能显示、打乱、回退并检查贴纸颜色', () => {
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
  for (const row of rows) {
    const m = read(row.id+'.json');
    assert.equal(m.polygons.length, m.solved.length, row.id);
    assert.equal(m.palette.length, m.faceNames.length, row.id);
    for (const name of m.selectable) {
      const op = [name,1];
      const after = apply(m, m.solved, op);
      assert.deepEqual(apply(m, after, [name,-1]), m.solved, row.id+' '+name);
    }
    const sequence = generatedMoves(m, 8131, 11);
    const state = applyAll(m,m.solved,sequence);
    assert.equal(validateCatalog(m,state), null, row.id);
    assert.deepEqual(applyAll(m,state,inverse(sequence)), m.solved, row.id);
    const invalid = m.solved.slice();
    invalid[0]=(invalid[0]+1)%m.palette.length;
    assert.ok(validateCatalog(m,invalid), row.id);
  }
});

test('每份轨道表均能处理独立录入的起点与目标，并逐片复核', {timeout: 120000}, () => {
  for (const file of readdirSync(new URL('../data/chains/', import.meta.url)).filter(f => f.endsWith('.json'))) {
    const m=read(file);
    assert.ok(m.colorChain, file);
    for (let trial=0; trial<3; trial++) {
      const a = applyAll(m,m.solved,generatedMoves(m,8421+trial,13));
      const b = applyAll(m,m.solved,generatedMoves(m,1708+trial,17));
      const word = solveCatalog(m,a,b,{budgetMs:10000});
      assert.deepEqual(applyAll(m,a,word), b, file+' trial '+trial);
    }
  }
});

test('限时搜索能从手工状态求出短解，验证来自练习的轨迹后才使用它', () => {
  const m=read('pg-gigaminx.json');
  const move=[m.selectable[1],1];
  const a=apply(m,m.solved,move);
  const word=solveCatalog(m,a,m.solved,{traceA:[],traceB:[],budgetMs:3000});
  assert.deepEqual(applyAll(m,a,word),m.solved);
  assert.deepEqual(solveCatalog(m,a,a),[]);
});
