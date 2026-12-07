import test from 'node:test';
import assert from 'node:assert/strict';
import {mechanical,mechanicalInverse,teeth} from '../src/mechanical/rules.js';

test('双连块二阶完整可达图和最短步数分布与实物资料吻合',()=>{
  const p=mechanical('band222');
  const seen=new Map([[p.solved,0]]),histogram=[];
  for(const [s,d] of seen) {
    histogram[d]=(histogram[d]||0)+1;
    assert.equal(p.validate(s),null);
    assert.equal(p.solve(s,p.solved).length,d);
    for(const m of p.moves)if(p.legal(s,m)){
      const next=p.apply(s,m);
      assert.equal(p.apply(next,mechanicalInverse([m])[0]),s);
      if(!seen.has(next))seen.set(next,d+1);
    }
  }
  assert.deepEqual(histogram,[1,3,6,12,14,8,8,12,8,8,4]);
  assert.equal(seen.size,84);
  assert.throws(()=>p.apply(p.solved,'U'),/连块/);
  const boards=[...seen.keys()];
  for(const a of boards)for(const b of boards)assert.equal(p.solve(a,b).reduce(p.apply,a),b);
});
test('Gear Shift 整机八轮反向啮合，拉开只动选定半部，四大轮符合奇偶',()=>{
  const p=mechanical('gearshift'),s=p.solved;
  assert.equal(p.apply(s,'A'),'14144141');
  assert.equal(p.apply(s,'U'),'14140000');
  assert.equal(p.apply(s,'A+40'),s);
  assert.equal(p.apply(s,'F+40'),s);
  assert.match(p.validate('10000000'),/偶数/);
  assert.match(p.validate('05000000'),/0–4/);
  for(const m of p.moves)assert.equal(p.apply(p.apply(s,m),mechanicalInverse([m])[0]),s);
});
test('两个机械型号所有教材合法，求解接受独立输入的任意齿位与局面',()=>{
  for(const id of ['band222','gearshift']) {
    const p=mechanical(id);
    for(const lesson of p.lessons) {
      const a=mechanicalInverse(lesson.algorithm).reduce(p.apply,p.solved);
      assert.notEqual(a,p.solved);
      assert.equal(lesson.algorithm.reduce(p.apply,a),p.solved);
    }
  }
  const p=mechanical('gearshift');
  for(let i=0;i<300;i++){
    const valid=()=>{let s;do{s=teeth.map(t=>Math.floor(Math.random()*t)).join('');}while(p.validate(s));return s;};
    const a=valid(),b=valid(),sol=p.solve(a,b);
    assert.equal(sol.reduce(p.apply,a),b);
    assert.equal(mechanicalInverse(sol).reduce(p.apply,b),a);
    assert.ok(sol.length<=4);
  }
});
