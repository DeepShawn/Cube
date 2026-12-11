import {applyMove, FACES} from '../cube.js';
import {pocket} from '../puzzles/pocket.js';
import {pyraminx} from '../puzzles/pyraminx.js';
import {buildScene, permutationCycles} from './geometry.js';

export const cubePlanes = [
  [[0,1,0],[1,0,0],[0,0,1]], [[1,0,0],[0,0,-1],[0,-1,0]],
  [[0,0,1],[1,0,0],[0,-1,0]], [[0,-1,0],[1,0,0],[0,0,-1]],
  [[-1,0,0],[0,0,1],[0,-1,0]], [[0,0,-1],[-1,0,0],[0,-1,0]],
];

function cubeScene(n, turns) {
  const faceOf = [], polygons = [], touch = [];
  const quad = ([normal, right, down], x, y, width) =>
    [[x,y],[x+width,y],[x+width,y+width],[x,y+width]].flatMap(([h,v]) =>
      normal.map((k,i) => n * k + right[i] * h + down[i] * v));
  cubePlanes.forEach((plane,f) => {
    for (let i = 0; i < n * n; i++) {
      polygons.push(quad(plane, i % n * 2 - n, Math.floor(i / n) * 2 - n, 2));
      faceOf.push(f);
      touch.push(FACES[f]);
    }
  });
  return buildScene({id: `${n}×${n}`, polygons, faceOf, touch, turns,
    hull: cubePlanes.map(plane => quad(plane, -n, -n, n * 2)),
    axes: cubePlanes.map(([axis]) => ({axis, order: 4}))});
}

function pyramidScene() {
  const verts = [[0,Math.sqrt(8/9),1/3],[-Math.sqrt(2/3),-Math.sqrt(2/9),1/3],
    [Math.sqrt(2/3),-Math.sqrt(2/9),1/3],[0,0,-1]];
  const triangles = [[0,1,2],[0,2,3],[0,3,1],[3,2,1]], names = 'ULRB';
  const polygons = [], faceOf = [], touch = [];
  triangles.forEach((face, fi) => {
    const point = (r,c) => [0,1,2].map(i =>
      ((3-r)*verts[face[0]][i]+(r-c)*verts[face[1]][i]+c*verts[face[2]][i])/3);
    const faceTouch = [names[face[0]].toLowerCase(), names[face[0]], names[face[0]], names[face[0]],
      names[face[1]].toLowerCase(), names[face[1]], names[face[0]], names[face[2]], names[face[2]].toLowerCase()];
    function add(points) { polygons.push(points.flat()); faceOf.push(fi); }
    for (let r=0; r<3; r++) for (let c=0; c<=r; c++) {
      add([point(r,c),point(r+1,c),point(r+1,c+1)]);
      if (c<r) add([point(r,c),point(r+1,c+1),point(r,c+1)]);
    }
    touch.push(...faceTouch);
  });
  const turns = Object.fromEntries(Object.entries(pyraminx.definition.turns).map(([m,p]) => [m,permutationCycles(p)]));
  return buildScene({id:'pyram', polygons, faceOf, touch, turns,
    hull: triangles.map(face => face.flatMap(i => verts[i])), axes: verts.map(axis => ({axis,order:3}))});
}

const numbered = Array.from({length:54}, (_, i) => String.fromCharCode(65 + i)).join('');
const cubeTurns = Object.fromEntries([...FACES].flatMap(f => [f, f + "'", f + '2']).map(move => {
  const destinations = [];
  [...applyMove(numbered, move)].forEach((c, destination) => destinations[c.charCodeAt(0) - 65] = destination);
  return [move, permutationCycles(destinations)];
}));

const cube = cubeScene(3, cubeTurns), pocketScene = cubeScene(2,
  Object.fromEntries(Object.entries(pocket.definition.turns).map(([m,p]) => [m,permutationCycles(p)])));
export const builtinScenes = {'333': cube, picture: cube, mirror: cube, '222': pocketScene, band222: pocketScene, pyram: pyramidScene()};
