import test from 'node:test';
import assert from 'node:assert/strict';
import Cube from 'cubejs';
import { FACES, SOLVED, applyMove, applyMoves, invert, scramble, validate } from '../src/cube.js';
import { solveBetween } from '../src/solve.js';
import { computeSolution } from '../src/solve-worker.js';

// Literal URFDLB scans. The solver receives only the painted stickers.
const start = 'UULUUFUUFRRUBRRURRFFDFFUFFFDDRDDDDDDBLLLLLLLLBRRBBBBBB';
const goal = 'UDLBUUBDDLRBLRBDBBUFFUFFFFBUURDDUFFUFLLRLLDLRDRLDBBRRR';
function swap(state, a, b) {
  const s = [...state];
  [s[a], s[b]] = [s[b], s[a]];
  return s.join('');
}

test('face turns agree with a separate cubie implementation on a nonsymmetric position', () => {
  for (const face of FACES) {
    for (const suffix of ['', '2', "'"]) {
      const move = face + suffix;
      assert.equal(applyMove(start, move), Cube.fromString(start).move(move).asString());
    }
    assert.equal(applyMoves(start, Array(4).fill(face)), start);
  }
  assert.throws(() => applyMove(start, 'Q'));
});
test('all legal moves preserve validity and reverse exactly', () => {
  let state = start;
  for (let i = 0; i < 12; i++) {
    const turns = scramble();
    assert.equal(turns.length, 20);
    assert.ok(turns.every((turn, j) => !j || turn[0] !== turns[j - 1][0]));
    const next = applyMoves(state, turns);
    assert.equal(validate(next), null);
    assert.equal(applyMoves(next, invert(turns)), state);
    state = next;
  }
});
test('reject incomplete, mismatched, mirrored, flipped, twisted and odd states', () => {
  assert.match(validate(''), /54/);
  assert.match(validate('L' + SOLVED.slice(1)), /9/);
  assert.match(validate(swap(SOLVED, 4, 13)), /中心/);
  assert.match(validate(swap(SOLVED, 9, 20)), /角块/);
  assert.match(validate(swap(SOLVED, 5, 10)), /棱块翻转/);
  assert.match(validate(swap(swap(SOLVED, 8, 9), 9, 20)), /角块扭转/);
  // Swap complete UR and UF edge pieces while leaving every corner untouched.
  assert.match(validate(swap(SOLVED, 10, 19)), /奇偶性/);
  // Exchanging R2 and D2 creates an impossible U/D edge.
  assert.match(validate(swap(SOLVED, 10, 28)), /棱块颜色组合/);
  assert.equal(validate(SOLVED), null);
});
test('manual starting/target states solve independently and replay to the exact endpoint', () => {
  assert.deepEqual(computeSolution(start, start), []);
  assert.deepEqual(computeSolution(start, applyMove(start, "F'")), ["F'"]);
  assert.equal(computeSolution(start, SOLVED).length, 4);
  for (const [a, b] of [[start, goal], [goal, start], [goal, SOLVED], [SOLVED, goal]]) {
    const moves = computeSolution(a, b);
    assert.equal(applyMoves(a, moves), b);
    assert.equal(Cube.fromString(a).move(moves.join(' ')).asString(), b);
  }
  assert.throws(() => computeSolution(swap(SOLVED, 5, 10), SOLVED), /起点/);
  assert.throws(() => computeSolution(SOLVED, swap(SOLVED, 5, 10)), /目标/);
});
test('public asynchronous solver validates before allocating a Worker and honors abort', async () => {
  assert.deepEqual(await solveBetween(start, start), []);
  await assert.rejects(solveBetween(start, '?'), /目标/);
  await assert.rejects(solveBetween(start, goal, {signal: AbortSignal.abort()}), {name: 'AbortError'});
});
