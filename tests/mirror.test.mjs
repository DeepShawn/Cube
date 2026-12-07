import test from 'node:test';
import assert from 'node:assert/strict';
import {applyMove,applyMoves,SOLVED} from '../src/cube.js';
import {MIRROR_DIMENSIONS,HEIGHT_FACES,mirrorSurfaces,calibrationError} from '../src/mirror/geometry.js';
import {MIRROR_LESSONS} from '../src/mirror/lessons.js';
const normalVectors=[[0,1,0],[1,0,0],[0,0,1],[0,-1,0],[-1,0,0],[0,0,-1]];
const rights=[[1,0,0],[0,0,-1],[1,0,0],[1,0,0],[0,0,1],[-1,0,0]];
const downs=[[0,0,1],[0,-1,0],[0,-1,0],[0,0,-1],[0,-1,0],[0,-1,0]];
const stickers=[...HEIGHT_FACES].flatMap((face,n)=>Array.from({length:9},(_,i)=>{
  const normal=normalVectors[n],right=rights[n],down=downs[n];
  return {id:9*n+i,face,normal,right,down,cubie:normal.map((v,k)=>v+right[k]*(i%3-1)+down[k]*(Math.floor(i/3)-1))};
}));
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function clockwise(v,axis){
  const [x,y,z]=v,[a,b,c]=axis,h=dot(v,axis);
  return [a*h+c*y-b*z,b*h+a*z-c*x,c*h+b*x-a*y];
}
const key=v=>v.map(x=>x.toFixed(6).replace('-0.000000','0.000000')).join(',');
const mesh=s=>mirrorSurfaces(stickers,stickers,s,MIRROR_DIMENSIONS);
test('Mirror calibration rejects ambiguous or inconsistent geometry',()=>{
  assert.equal(calibrationError(MIRROR_DIMENSIONS),null);
  assert.ok(calibrationError({...MIRROR_DIMENSIONS,R:9}));
  assert.ok(calibrationError({...MIRROR_DIMENSIONS,F:-1}));
  assert.ok(calibrationError({...MIRROR_DIMENSIONS,B:42}));
});
test('Mirror face centers lie on six flat planes iff oriented correctly in the tested round',()=>{
  const planes=s=>[...HEIGHT_FACES].map(face=>new Set(mesh(s).filter(f=>f.face===face).map(f=>dot(f.center,f.normal))));
  assert.ok(planes(SOLVED).every(p=>p.size===1));
  const mixed=applyMoves(SOLVED,["R","F'","U","L2"]);
  assert.ok(planes(mixed).some(p=>p.size>=3));
  assert.ok(planes(applyMoves(mixed,["L2","U'","F","R'"])).every(p=>p.size===1));
});
test('All 18 moves rotate the real cubie bodies and mounted silver faces rigidly at the cut planes',()=>{
  const start=applyMoves(SOLVED,["F","D2","B","L","R2","U'"]);
  for(const [f,face] of [...HEIGHT_FACES].entries())for(const [suffix,steps] of [["",1],["2",2],["'",3]]){
    const axis=normalVectors[f],before=mesh(start),after=mesh(applyMove(start,face+suffix));
    const moved=before.map(s=>{
      let center=s.center,body=s.body,normal=s.normal;
      if(dot(s.cubie,axis)===1)for(let n=0;n<steps;n++){center=clockwise(center,axis);body=clockwise(body,axis);normal=clockwise(normal,axis);}
      return [center,body,normal].map(key).join('/');
    });
    assert.deepEqual(moved.sort(),after.map(s=>[s.center,s.body,s.normal].map(key).join('/')).sort());
  }
});
test('All seven mirror tutorial stages connect and their final shape is solved',()=>{
  assert.equal(MIRROR_LESSONS.length,7);
  MIRROR_LESSONS.forEach((lesson,i)=>{
    const drill=lesson.drills[0],final=applyMoves(drill.start,drill.moves);
    assert.equal(final,MIRROR_LESSONS[i+1]?.drills[0].start||SOLVED);
    assert.ok(lesson.goal.length>8 && lesson.next.length>8);
  });
});
