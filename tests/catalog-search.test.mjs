import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {applyAll,solveCatalog} from '../src/catalog/engine.js';
import {searchCatalog} from '../src/catalog/search.js';

const dino=JSON.parse(readFileSync(new URL('../public/models/pg-dino.json',import.meta.url)));
// Exercise the general path even if this specific event gains another solver.
const model={...dino,colorChain:null,stabilizer:null};
test('目标侧表和双向搜索接受独立填色，不需要从标准态出发的历史',()=>{
  const g=model.selectable;
  const a=applyAll(model,model.solved,[[g[0],1],[g[3],-1],[g[4],1],[g[1],1]]);
  const b=applyAll(model,model.solved,[[g[0],1],[g[3],-1],[g[4],1],[g[1],1],
    [g[0],-1],[g[5],1],[g[3],1],[g[2],-1],[g[6],1],[g[1],-1]]);
  for(const [start,goal,options] of [[a,b,{budgetMs:5000}],[b,a,{budgetMs:0,allowContinuous:true}]]){
    const before=start.slice();
    const moves=solveCatalog(model,start,goal,options);
    assert.deepEqual(applyAll(model,start,moves),goal);
    assert.deepEqual(start,before);
    assert.ok(moves.length<=6);
  }
});
test('达到时限与已经穷尽状态图的输入产生不同结果',()=>{
  const ring={id:'test-ring',palette:['dark','light'],faceNames:['黑','白'],
    solved:[0,0,1,1],pieces:{CELLS:[[0],[1],[2],[3]]},selectable:['T'],turns:{T:[[0,1,2,3]]}};
  assert.throws(()=>searchCatalog(ring,[0,0,1,1],[0,1,0,1],1000),/穷尽/);
  assert.throws(()=>searchCatalog(ring,[0,0,1,1],[0,1,0,1],0),/时间已到/);
});
