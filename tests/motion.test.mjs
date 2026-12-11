import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {center, dot, rotation, vertices} from '../src/motion/geometry.js';
import {builtinScenes, mirrorMesh} from '../src/motion/builtins.js';
import {MIRROR_DIMENSIONS} from '../src/mirror/geometry.js';
import {applyMove, SOLVED} from '../src/cube.js';
import {clockMove, clockTurnDeltas} from '../src/special/clock-rules.js';
import {gearTurnDeltas, mechanical, teeth} from '../src/mechanical/rules.js';

const catalog = JSON.parse(await readFile('public/models/index.json','utf8'));

test('every generated model animates its selectable and solver moves into the correct sticker slots', async () => {
  for (const row of catalog) {
    const {scene, turns, selectable, solved} = JSON.parse(await readFile(`public/models/${row.id}.json`,'utf8'));
    assert.equal(scene.polygons.length,solved.length,row.id);
    assert.ok(selectable.every(move => scene.motions[move]),row.id);
    const centers = scene.polygons.map(polygon => center(vertices(polygon)));
    for (const [move, cycles] of Object.entries(turns)) {
      if (!cycles.length) continue;
      const {axis, angle, low, high} = scene.motions[move];
      const turn = rotation(axis,angle);
      for (const cycle of cycles) {
        for (let i=0;i<cycle.length;i++) {
          const from=centers[cycle[i]], expected=centers[cycle[(i+1)%cycle.length]];
          const level=dot(from,axis);
          assert.ok(level>=low && level<=high,`${row.id} ${move} sticker outside its slice`);
          assert.ok(turn(from).every((p,k)=>Math.abs(p-expected[k])<.00008),`${row.id} ${move} endpoint`);
        }
      }
    }
  }
});

test('the native mirror mesh carries the measured block widths through a turn', () => {
  const before = mirrorMesh(SOLVED,MIRROR_DIMENSIONS), after = mirrorMesh(applyMove(SOLVED,'R'),MIRROR_DIMENSIONS);
  const numbering = Array.from({length:54}, (_,i) => String.fromCharCode(65+i)).join('');
  const order = [...applyMove(numbering,'R')];
  const {axis,angle,low,high} = builtinScenes.mirror.motions.R;
  const turn = rotation(axis,angle);
  for (const [destination, code] of order.entries()) {
    const i = code.charCodeAt(0)-65, p = center(vertices(before.polygons[i]));
    const level = dot(before.anchors[i],axis);
    const expected = level>=low && level<=high ? turn(p) : p;
    assert.ok(center(vertices(after.polygons[destination])).every((p,k)=>Math.abs(p-expected[k])<.00008));
  }
});

test('clock and gear animations preserve signed teeth and ticks when crossing zero', () => {
  const clock = Array(18).fill(11), clockDelta = clockTurnDeltas('UL1+');
  assert.equal(clockDelta[0],1);
  assert.equal(clockDelta[11],-1);
  assert.deepEqual(clockMove(clock,'UL1+'),clock.map((v,i)=>(12+v+clockDelta[i])%12));
  const gear = mechanical('gearshift'), delta = gearTurnDeltas('U-3');
  assert.deepEqual(delta,[-3,3,-3,3,0,0,0,0]);
  assert.equal(gear.apply(gear.solved,'U-3'),delta.map((v,i)=>(v+teeth[i])%teeth[i]).join(''));
});
