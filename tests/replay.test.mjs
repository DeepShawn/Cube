import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {apply,applyAll} from '../src/catalog/engine.js';
import {createReplay} from '../src/catalog/replay.js';

const model=JSON.parse(readFileSync(new URL('../public/models/pg-4x4x4.json',import.meta.url)));
const a=apply(model,model.solved,['R',1]);
const moves=Array.from({length:12011},(_,i)=>[model.selectable[(i*17)%model.selectable.length],[1,2,-1][i%3]]);
const b=applyAll(model,a,moves);

test('long replay reuses frames in both directions, verifies jumps, and reads endpoints directly',()=>{
  let turns=0;
  const observed={...model,turns:new Proxy(model.turns,{get(table,key){turns++;return table[key];}})};
  const stateAt=createReplay(observed,{a,b,moves});
  assert.equal(stateAt(0),a);
  assert.equal(stateAt(moves.length),b);
  assert.equal(turns,0);
  const probes=[11451,6004,6005,6004,17,10999,7041,2000,1999,3000,0,moves.length];
  for(const index of probes) {
    assert.deepEqual(stateAt(index),applyAll(model,a,moves.slice(0,index)));
    const before=turns;
    if(index<moves.length-1){
      const next=stateAt(index+1);
      assert.deepEqual(next,applyAll(model,a,moves.slice(0,index+1)));
      assert.ok(turns-before<=1,'a single frame executes at most one turn');
    }
  }
  assert.throws(()=>stateAt(-1),RangeError);
  assert.throws(()=>stateAt(0.2),RangeError);
  assert.throws(()=>stateAt(moves.length+1),RangeError);
});
test('all sequential frames require only one traversal of the move sequence',()=>{
  let turns=0;
  const observed={...model,turns:new Proxy(model.turns,{get(table,key){turns++;return table[key];}})};
  const frame=createReplay(observed,{a,b,moves});
  let expected=a;
  for(let i=0;i<moves.length;i++){
    expected=apply(model,expected,moves[i]);
    assert.deepEqual(frame(i+1),expected);
  }
  assert.equal(turns,moves.length-1);
});
