import { SOLVED, FACES, applyMove, validate as validateThree } from '../cube.js';
import { solveBetween } from '../solve.js';
import { randomMoves, permute } from './common.js';

const faces = [...FACES];
const solved = faces.map(face => face.repeat(4)).join('');
const indices = faces.flatMap((_, i) => [0, 2, 6, 8].map(pos => i * 9 + pos));
const project = str => indices.map(i => str[i]).join('');

// Lift the eight physical corners to a 3×3 coordinate system. The edges are
// auxiliary: exchange two complete edges when needed to match corner parity.
export function liftPocket(state) {
  if (typeof state !== 'string' || state.length !== 24 || /[^URFDLB]/.test(state))
    throw Error('请为六个面的 24 个格子全部填色。');
  if (faces.some(f => [...state].filter(x => x === f).length !== 4))
    throw Error('二阶的每种颜色须恰好有 4 格。');
  const stickers = [...SOLVED];
  indices.forEach((pos, i) => { stickers[pos] = state[i]; });
  let full = stickers.join('');
  let error = validateThree(full);
  if (error?.includes('奇偶性')) {
    [stickers[10], stickers[19]] = [stickers[19], stickers[10]];
    full = stickers.join('');
    error = validateThree(full);
  }
  if (error) throw Error(error);
  return full;
}
const moveNames = faces.flatMap(f => [f, f + "'", f + '2']);
const numbered = Array.from({length: 54}, (_, i) => String.fromCharCode(65 + i)).join('');
const turns = Object.fromEntries(moveNames.map(name => {
  const moved = project(applyMove(numbered, name));
  const sourceAt = [...moved].map(ch => indices.indexOf(ch.charCodeAt(0) - 65));
  const destinations = sourceAt.map((_, i) => sourceAt.indexOf(i));
  return [name, destinations];
}));

export async function solvePocket(a, b, options = {}, solver = solveBetween) {
  const start = liftPocket(a);
  const goal = liftPocket(b);
  if (a === b) return [];
  for (const m of moveNames) if (permute(a, turns[m]) === b) return [m];
  const moves = await solver(start, goal, options);
  if (moves.reduce((s,m) => permute(s, turns[m]), a) !== b)
    throw Error('二阶公式回放未到达目标。');
  return moves;
}
export const pocket = {
  id: '222', title: '二阶魔方', solved, faces, moveNames,
  definition: { id: '222', faceOrder: faces, faceSize: 4, solved, turns },
  apply(state, move) {
    if (!turns[move]) throw Error('无法识别的二阶转动：' + move);
    return permute(state, turns[move]);
  },
  validate(state) { try { liftPocket(state); return null; } catch (e) { return e.message; } },
  solve: solvePocket,
  isSolved: state => faces.every((_, i) => (new Set(state.slice(4*i,4*i+4))).size === 1),
  scramble: () => randomMoves(['R','F','U'], ['', "'", '2'], 11),
};
