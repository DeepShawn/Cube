import test from "node:test";
import assert from "node:assert/strict";
import { puzzles } from "cubing/puzzles";
import { FACES, SOLVED, applyMove, invert } from "../src/cube.js";
import { computeSolution } from "../src/solve-worker.js";
import {
  PICTURE_LESSONS,
  pictureSolved,
  pictureEqual,
  pictureMove,
  pictureError,
  pictureTiles,
  stickerDirections,
  solvePicture,
  pictureCorrection,
} from "../src/picture/rules.js";

const moves = [...FACES].flatMap((f) => [f, f + "'", f + "2"]);
const fromAlg = (alg) => alg.reduce(pictureMove, pictureSolved());
const home = Array.from({ length: 54 }, (_, i) => i),
  identity = String.fromCharCode(...home.map((v) => 65 + v));
function orientedPermutation(m) {
  const map = Array(54);
  [...applyMove(identity, m)].forEach((v, i) => {
    map[v.charCodeAt(0) - 65] = i;
  });
  const dir = (a, b) => {
    if (Math.floor(a / 9) !== Math.floor(b / 9)) return null;
    const sx = (b % 3) - (a % 3),
      sy = Math.floor((b % 9) / 3) - Math.floor((a % 9) / 3);
    return sx === 0 && sy === -1
      ? 0
      : sx === 1 && sy === 0
        ? 1
        : sx === 0 && sy === 1
          ? 2
          : sx === -1 && sy === 0
            ? 3
            : null;
  };
  // Derive each rotated tangent from the destinations of neighbouring grid
  // squares, without using the 3-D basis or the model's pose reconstruction.
  return map.map((dest, i) => {
    if (dest === i && m[0] !== SOLVED[i]) return { dest, delta: 0 };
    for (let j = 0; j < 54; j++) {
      if (map[j] === j && SOLVED[j] !== m[0]) continue;
      const before = dir(i, j),
        after = dir(dest, map[j]);
      if (before !== null && after !== null)
        return { dest, delta: (4 + after - before) % 4 };
    }
    throw Error("missing neighbour");
  });
}
test("all 54 cropped picture pieces and arrows follow independently transported squares", async () => {
  const kpuzzle = await puzzles["3x3x3"].kpuzzle(),
    perms = new Map(moves.map((m) => [m, orientedPermutation(m)]));
  const centerOrder = [0, 3, 2, 5, 1, 4];
  let cubing = kpuzzle.identityTransformation(),
    s = pictureSolved(),
    tiles = home.map((i) => ({ home: i, direction: 0 }));
  let seed = 91233;
  for (let step = 0; step < 320; step++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const m = moves[seed % moves.length],
      next = Array(54);
    perms.get(m).forEach(({ dest, delta }, i) => {
      next[dest] = {
        home: tiles[i].home,
        direction: (tiles[i].direction + delta) % 4,
      };
    });
    tiles = next;
    cubing = cubing.applyTransformation(kpuzzle.moveToTransformation(m));
    s = pictureMove(s, m);
    assert.deepEqual(pictureTiles(s), tiles);
    assert.deepEqual(
      s.centers,
      centerOrder.map(
        (i) => cubing.transformationData.CENTERS.orientationDelta[i],
      ),
    );
    assert.deepEqual(
      stickerDirections(s),
      tiles.map((t) => t.direction),
    );
    assert.equal(pictureError(s), null);
  }
});
test("all 4096 centre inputs classify exactly 2048 legal vectors and each replay keeps every piece", () => {
  const a = pictureSolved();
  let legal = 0;
  for (let mask = 0; mask < 4096; mask++) {
    const centers = Array.from({ length: 6 }, (_, f) => (mask >> (2 * f)) & 3),
      b = { colors: SOLVED, centers };
    if (centers.reduce((s, n) => s + n, 0) % 2) {
      assert.match(pictureError(b), /奇偶/);
      continue;
    }
    assert.equal(pictureError(b), null);
    legal++;
    // Replay on uniquely labelled facelets; a correction must preserve even
    // identical-looking facelet identities, in addition to their colours.
    const correction = pictureCorrection(a, b, []);
    assert.equal(correction.reduce(applyMove, identity), identity);
    assert.deepEqual(fromAlg(correction), b);
  }
  assert.equal(legal, 2048);
});
test("independent physical A and B input solves with no move history", async () => {
  let seed = 190132;
  const next = () => {
    seed = (Math.imul(1103515245, seed) + 12345) >>> 0;
    return moves[(seed >>> 10) % 18];
  };
  for (let i = 0; i < 8; i++) {
    const a = fromAlg(Array.from({ length: 18 }, next)),
      b = fromAlg(Array.from({ length: 20 }, next));
    const result = await solvePicture(
      structuredClone(a),
      structuredClone(b),
      computeSolution,
    );
    assert.deepEqual(result.reduce(pictureMove, a), b);
  }
  assert.throws(
    () => pictureCorrection(pictureSolved(), fromAlg(["R"]), []),
    /颜色/,
  );
});
test("all four picture tutorials are nontrivial legal cases and restore the whole picture", () => {
  for (const l of PICTURE_LESSONS) {
    const start = fromAlg(invert(l.algorithm));
    assert.equal(pictureError(start), null);
    assert.equal(pictureEqual(start, pictureSolved()), false);
    assert.deepEqual(l.algorithm.reduce(pictureMove, start), pictureSolved());
  }
  assert.deepEqual(
    fromAlg(PICTURE_LESSONS[2].algorithm).centers,
    [2, 0, 0, 0, 0, 0],
  );
  assert.deepEqual(
    fromAlg(PICTURE_LESSONS[3].algorithm).centers,
    [1, 1, 0, 0, 0, 0],
  );
});
