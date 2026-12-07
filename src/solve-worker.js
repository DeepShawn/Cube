import Cube from 'cubejs';
import { applyMove, applyMoves, FACES, invert, validate } from './cube.js';

const moves = [...FACES].flatMap(face => [face, face + "'", face + '2']);
let initialized = false;

// CubeJS represents a cubie permutation by the piece occupying each slot.
// Invert the goal so that solving B^-1 A produces the moves A^-1 B.
function inverseCube(cube) {
  const inverse = new Cube();
  cube.cp.forEach((piece, slot) => {
    inverse.cp[piece] = slot;
    inverse.co[piece] = (3 - cube.co[slot]) % 3;
  });
  cube.ep.forEach((piece, slot) => {
    inverse.ep[piece] = slot;
    inverse.eo[piece] = cube.eo[slot];
  });
  return inverse;
}
// Meet in the middle for short cases so a common four-move drill stays short.
function nearbyStates(origin) {
  const states = new Map([[origin, []]]);
  for (const first of moves) {
    const next = applyMove(origin, first);
    states.set(next, [first]);
    for (const second of moves) {
      if (first[0] === second[0]) continue;
      const state = applyMove(next, second);
      if (!states.has(state)) states.set(state, [first, second]);
    }
  }
  return states;
}
function shortSolution(a, b) {
  if (a === b) return [];
  const fromStart = nearbyStates(a);
  if (fromStart.has(b)) return fromStart.get(b);
  let shortest = null;
  for (const [state, backward] of nearbyStates(b)) {
    const forward = fromStart.get(state);
    if (forward && (!shortest || forward.length + backward.length < shortest.length)) {
      shortest = [...forward, ...invert(backward)];
    }
  }
  return shortest;
}
export function computeSolution(a, b) {
  const startError = validate(a);
  if (startError) throw new Error('起点：' + startError);
  const goalError = validate(b);
  if (goalError) throw new Error('目标：' + goalError);
  let solution = shortSolution(a, b);
  if (solution === null) {
    if (!initialized) {
      Cube.initSolver();
      initialized = true;
    }
    const relative = inverseCube(Cube.fromString(b)).multiply(Cube.fromString(a));
    const algorithm = relative.solve();
    if (!algorithm) throw new Error('本次搜索未得到公式，请重试。');
    solution = algorithm.trim().split(/\s+/);
  }
  if (applyMoves(a, solution) !== b)
    throw new Error('公式回放未到达目标，请重新计算。');
  return solution;
}

if (typeof self !== 'undefined' && typeof self.postMessage === 'function') {
  self.onmessage = ({data}) => {
    try {
      self.postMessage({ moves: computeSolution(data.a, data.b) });
    } catch (error) {
      self.postMessage({ error: error.message });
    }
  };
}
