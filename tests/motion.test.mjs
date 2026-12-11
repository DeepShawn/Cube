import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {center, dot, rotation, vertices} from '../src/motion/geometry.js';
import {builtinScenes, mirrorMesh} from '../src/motion/builtins.js';
import {mechanismMesh, rigidTransform} from '../src/motion/mechanisms.js';
import {solidScene, surfaceOrder} from '../src/motion/solids.js';
import {MIRROR_DIMENSIONS} from '../src/mirror/geometry.js';
import {applyMove, SOLVED} from '../src/cube.js';
import {clockMove, clockTurnDeltas, flipPins} from '../src/special/clock-rules.js';
import {squareMove, squareSolved} from '../src/special/square-rules.js';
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

const close = (a,b) => a.every((v,i)=>Math.abs(v-b[i])<.000002);
function part(mesh, kind, filter = () => true) {
  return mesh.polygons.findIndex((_,i)=>mesh.parts[i]===kind && filter(i));
}
function interpolate(mesh,i,progress) {
  return vertices(mesh.polygons[i]).map(rigidTransform(mesh.transforms[mesh.groups[i]],progress).point);
}
function samePolygon(a,b) {
  return a.length===b.length&&a.every(point=>b.some(other=>close(point,other)));
}

test('the beveled supports stay inside the sloping shell and detached details draw in depth order', () => {
  const mesh=solidScene(builtinScenes.pyram);
  assert.ok(mesh.supports.length>mesh.polygons.length);
  const planes=mesh.normals.map((n,i)=>dot(n,vertices(mesh.polygons[mesh.faceOf.indexOf(i)])[0]));
  for(const support of mesh.supports){
    for(const point of vertices(support.points))
      assert.ok(mesh.normals.every((n,i)=>dot(n,point)<=planes[i]+.000025));
  }
  const plate={xy:[[-1,-1],[1,-1],[1,1],[-1,1]],depth:0,ray:x=>1+x*.22};
  const raised={xy:[[.5,-.5],[.75,-.5],[.75,.5],[.5,.5]],depth:-.04,ray:()=>1.08};
  assert.deepEqual(surfaceOrder([raised,plate]),[plate,raised]);
});

test('Clock needles turn independently, the clock rotates through edge-on, and pins slide through the case', () => {
  const position=clockMove(Array(18).fill(0),'UR3+'), pins=['UL'];
  const step=mechanismMesh('clock',position,'UL2+',pins);
  const front=part(step,'hand',i=>step.picks[i]===0 && step.fills[i]==='#dc593a');
  const stationary=part(step,'hand',i=>step.picks[i]===2);
  const after=mechanismMesh('clock',clockMove(position,'UL2+'),null,pins);
  assert.ok(!samePolygon(interpolate(step,front,0),interpolate(step,front,.5)));
  assert.ok(samePolygon(interpolate(step,front,1),vertices(after.polygons[front])));
  assert.ok(samePolygon(interpolate(step,stationary,0),interpolate(step,stationary,.5)));

  const flip=mechanismMesh('clock',position,'y2',pins);
  const flipped=mechanismMesh('clock',clockMove(position,'y2'),null,flipPins(pins));
  const back=part(flipped,'hand',i=>flipped.picks[i]===9 && flipped.fills[i]==='#dc593a');
  assert.ok(samePolygon(interpolate(flip,front,1),vertices(flipped.polygons[back])));
  const shell=part(flip,'case');
  const normal=rigidTransform(flip.transforms[flip.groups[shell]],.5).normal(flip.normals[shell]);
  assert.ok(close(normal,[1,0,0]));

  const slide=mechanismMesh('clock',position,'pin:UL',pins);
  const pin=part(slide,'pin',i=>slide.groups[i]>=0);
  const displaced=center(interpolate(slide,pin,.5))[2]-center(interpolate(slide,pin,0))[2];
  assert.ok(Math.abs(displaced+.025)<1e-6);
});

test('Square-1 preserves rigid wedge volume through a slice and a ring turn', () => {
  const solved=squareSolved();
  for(const move of ['/', '(3,-3)']){
    const mesh=mechanismMesh('sq1',solved,move), after=mechanismMesh('sq1',squareMove(solved,move));
    const wedge=part(mesh,'wedge',i=>mesh.picks[i]===6 && mesh.groups[i]>=0);
    const moved=interpolate(mesh,wedge,.5), before=vertices(mesh.polygons[wedge]);
    assert.ok(!samePolygon(before,moved));
    const distance=p=>Math.hypot(...p[0].map((n,k)=>n-p[1][k]));
    assert.ok(Math.abs(distance(moved)-distance(before))<1e-6);
    const slot=move==='/'?12:9;
    const destination=part(after,'wedge',i=>after.picks[i]===slot);
    assert.ok(samePolygon(interpolate(mesh,wedge,1),vertices(after.polygons[destination])));
    assert.ok(new Set(mesh.polygons.flatMap(p=>vertices(p).map(v=>v[1]))).size>5);
  }
});

test('Gear Shift opens its housing, turns opposing gear teeth, and reengages without a jump', () => {
  const state=mechanical('gearshift').solved, move='U-3';
  const mesh=mechanismMesh('gearshift',state,move), after=mechanismMesh('gearshift',mechanical('gearshift').apply(state,move));
  const gear=i=>part(mesh,'gear',j=>mesh.picks[j]===i);
  assert.equal(Math.sign(mesh.transforms[mesh.groups[gear(0)]].angle),-Math.sign(mesh.transforms[mesh.groups[gear(1)]].angle));
  const body=part(mesh,'corner',i=>mesh.picks[i]===0);
  assert.ok(center(interpolate(mesh,body,.5))[1]-center(interpolate(mesh,body,0))[1]>.17);
  assert.ok(samePolygon(interpolate(mesh,body,0),interpolate(mesh,body,1)));
  assert.ok(samePolygon(interpolate(mesh,gear(0),1),vertices(after.polygons[gear(0)])));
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
