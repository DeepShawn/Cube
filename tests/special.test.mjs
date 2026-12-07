import test from "node:test";
import assert from "node:assert/strict";
import { puzzles } from "cubing/puzzles";
import {
  clockMove,
  clockSolved,
  solveClock,
  validateClock,
  editClockDial,
  clockWheel,
} from "../src/special/clock-rules.js";
import {
  squareMove,
  squareSolved,
  solveSquare,
  squareScramble,
  validateSquare,
  squareEqual,
  inverseSquare,
  squareShapePlan,
  canSlash,
} from "../src/special/square-rules.js";
import { SPECIAL_LESSONS, inverseClock } from "../src/special/rules.js";
function seeded(seed) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
test("Clock groups and a flip match the independent cubing puzzle definition", async () => {
  const ref = await puzzles.clock.kpuzzle();
  let s = clockSolved(),
    pattern = ref.defaultPattern();
  for (const token of [
    "UL1+",
    "UR2-",
    "DL4+",
    "DR3-",
    "U1+",
    "D2-",
    "L2+",
    "R3-",
    "ALL4+",
    "y2",
    "U2-",
    "y2",
  ]) {
    s = clockMove(s, token);
    pattern = pattern.applyAlg(token);
    assert.deepEqual(s, pattern.patternData.DIALS.orientation, token);
  }
  for (const pins of [
    [],
    ["UL"],
    ["UL", "DR"],
    ["UL", "UR", "DL"],
    ["UL", "UR", "DL", "DR"],
  ]) {
    const moves = clockWheel(pins, "DR", 1);
    assert.equal(validateClock(moves.reduce(clockMove, s)), null);
    assert.deepEqual(
      [...moves, ...inverseClock(moves)].reduce(clockMove, s),
      s,
    );
  }
});
test("Clock solves any 14 independent input values to another manually entered goal", () => {
  const r = seeded(97),
    create = () =>
      Array.from({ length: 18 }, (_, i) => i).reduce(
        (s, i) => editClockDial(s, i, Math.floor(r() * 12)),
        clockSolved(),
      );
  for (let i = 0; i < 64; i++) {
    const a = create(),
      b = create();
    assert.deepEqual(solveClock(a, b).reduce(clockMove, a), b);
  }
  const broken = clockSolved();
  broken[0] = 1;
  assert.ok(validateClock(broken));
  assert.throws(() => solveClock(broken, clockSolved()));
});
test("Square-1 uses the standard wedge permutations, and prohibits slicing through a corner", async () => {
  const ref = await puzzles.square1.kpuzzle(),
    home = squareSolved(),
    base = home.rings.flat();
  let s = home,
    p = ref.defaultPattern();
  const setup = squareScramble(16, seeded(584));
  for (const token of setup) {
    s = squareMove(s, token);
    p = p.applyAlg(token);
    assert.deepEqual(
      s.rings.flat(),
      p.patternData.WEDGES.pieces.map((i) => base[i]),
    );
    assert.equal(s.middle, Number(p.patternData.EQUATOR.orientation[1] === 3));
  }
  assert.ok(squareEqual(inverseSquare(setup).reduce(squareMove, s), home));
  const locked = squareMove(home, "(-1,0)");
  assert.equal(canSlash(locked), false);
  assert.throws(() => squareMove(locked, "/"));
});
test("Square-1 solves 40 independent A/B pairs, arbitrary manual permutations and middle parity", () => {
  const r = seeded(772),
    home = squareSolved();
  for (let i = 0; i < 40; i++) {
    const a = squareScramble(12, r).reduce(squareMove, home),
      b = squareScramble(12, r).reduce(squareMove, home);
    assert.ok(squareEqual(solveSquare(a, b).reduce(squareMove, a), b));
    const shaped = squareShapePlan(a).reduce(squareMove, a);
    assert.ok(
      shaped.rings.every(
        (row) => row.filter((p, j) => p !== row[(j + 11) % 12]).length === 8,
      ),
    );
  }
  const swap = (i, j) =>
    home.rings.map((row) => row.map((n) => (n === i ? j : n === j ? i : n)));
  for (const rings of [swap(0, 4), swap(8, 12), home.rings])
    for (const middle of [0, 1]) {
      const manual = { rings, middle };
      assert.ok(
        squareEqual(solveSquare(home, manual).reduce(squareMove, home), manual),
      );
    }
  const invalid = squareSolved();
  [invalid.rings[0][0], invalid.rings[0][5]] = [
    invalid.rings[0][5],
    invalid.rings[0][0],
  ];
  assert.ok(validateSquare(invalid));
});
test("every Clock and Square-1 lesson can be replayed from its physical example to the solved target", () => {
  for (const [id, lessons] of Object.entries(SPECIAL_LESSONS)) {
    const clock = id === "clock",
      home = clock ? clockSolved() : squareSolved(),
      apply = clock ? clockMove : squareMove;
    for (const lesson of lessons) {
      const example = (clock ? inverseClock : inverseSquare)(
        lesson.moves,
      ).reduce(apply, home);
      assert.deepEqual(lesson.moves.reduce(apply, example), home, lesson.title);
    }
  }
});
