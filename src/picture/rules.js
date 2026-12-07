import { SOLVED, FACES, applyMove, invert, validate } from "../cube.js";

const faces = [...FACES],
  zero = [0, 0, 0, 0, 0, 0];
export const pictureSolved = () => ({ colors: SOLVED, centers: zero.slice() });
export const pictureEqual = (a, b) =>
  a.colors === b.colors && a.centers.every((v, i) => v === b.centers[i]);
const power = (m) => (m.endsWith("2") ? 2 : m.endsWith("'") ? 3 : 1);
export function pictureMove(state, move) {
  const colors = applyMove(state.colors, move),
    centers = state.centers.slice(),
    f = FACES.indexOf(move[0]);
  centers[f] = (centers[f] + power(move)) % 4;
  return { colors, centers };
}
const cornerSlots = [
  [8, 9, 20],
  [6, 18, 38],
  [0, 36, 47],
  [2, 45, 11],
  [29, 26, 15],
  [27, 44, 24],
  [33, 53, 42],
  [35, 17, 51],
];
const pieceKey = (s, slot) =>
  slot
    .map((i) => s[i])
    .sort()
    .join("");
const cornerIds = cornerSlots.map((slot) => pieceKey(SOLVED, slot));
export function pictureError(state) {
  if (!state) return "请录入图案魔方局面。";
  const err = validate(state.colors);
  if (err) return err;
  if (
    !Array.isArray(state.centers) ||
    state.centers.length !== 6 ||
    state.centers.some((v) => !Number.isInteger(v) || v < 0 || v > 3)
  )
    return "请为六个中心指定上、右、下或左。";
  const permutation = cornerSlots.map((slot) =>
    cornerIds.indexOf(pieceKey(state.colors, slot)),
  );
  let sign = 0;
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < i; j++) if (permutation[j] > permutation[i]) sign ^= 1;
  // Every outer quarter-turn changes both the sign of the corner permutation
  // and the parity of the total centre orientation.
  if (sign !== state.centers.reduce((sum, v) => sum + v, 0) % 2)
    return "中心总转角与角块排列的奇偶性不相容。请核对有没有一个中心多转或少转了 90°。";
  return null;
}
const normal = [
  [0, 1, 0],
  [1, 0, 0],
  [0, 0, 1],
  [0, -1, 0],
  [-1, 0, 0],
  [0, 0, -1],
];
const right = [
  [1, 0, 0],
  [0, 0, -1],
  [1, 0, 0],
  [1, 0, 0],
  [0, 0, 1],
  [-1, 0, 0],
];
const down = [
  [0, 0, 1],
  [0, -1, 0],
  [0, -1, 0],
  [0, 0, -1],
  [0, -1, 0],
  [0, -1, 0],
];
const dot = (a, b) => a.reduce((v, n, i) => v + n * b[i], 0);
const neg = (v) => v.map((n) => -n);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const faceOf = (v) => normal.findIndex((n) => dot(n, v) === 1);
const transform = (basis, v) =>
  [0, 1, 2].map((i) =>
    dot(
      v,
      basis.map((n) => n[i]),
    ),
  );
const slots = normal.flatMap((n, f) =>
  Array.from({ length: 9 }, (_, i) => ({
    f,
    pos: n.map(
      (v, k) =>
        v + ((i % 3) - 1) * right[f][k] + (Math.floor(i / 3) - 1) * down[f][k],
    ),
  })),
);
const groupMap = new Map();
slots.forEach(({ pos }, i) => {
  const k = pos.join(",");
  if (!groupMap.has(k)) groupMap.set(k, []);
  groupMap.get(k).push(i);
});
const groups = [...groupMap.values()]
  .filter((g) => g.length > 1)
  .map((indices) => ({ indices, patterns: new Map() }));
// All 24 proper rotations give the unique source sticker and its visible angle
// for each legal colour tuple on an edge or corner, even with partial bad input.
for (const x of normal)
  for (const y of normal) {
    if (dot(x, y)) continue;
    const basis = [x, y, cross(x, y)];
    for (const { indices, patterns } of groups) {
      const pose = indices.map((index) => {
        const { f, pos } = slots[index],
          source = faceOf(basis.map((v) => dot(v, normal[f]))),
          homePos = basis.map((v) => dot(v, pos));
        const homeCell =
          (dot(homePos, down[source]) + 1) * 3 +
          dot(homePos, right[source]) +
          1;
        const up = transform(basis, neg(down[source]));
        const direction = [
          neg(down[f]),
          right[f],
          down[f],
          neg(right[f]),
        ].findIndex((v) => dot(v, up) === 1);
        return { home: source * 9 + homeCell, direction };
      });
      patterns.set(pose.map((tile) => SOLVED[tile.home]).join(""), pose);
    }
  }
export function pictureTiles(state) {
  const tiles = Array(54).fill(null);
  for (const [f, v] of state.centers.entries())
    tiles[9 * f + 4] = { home: 9 * f + 4, direction: v };
  for (const { indices, patterns } of groups) {
    const pose = patterns.get(indices.map((i) => state.colors[i]).join(""));
    if (pose)
      indices.forEach((i, k) => {
        tiles[i] = pose[k];
      });
  }
  return tiles;
}
export const stickerDirections = (state) =>
  pictureTiles(state).map((tile) => tile?.direction ?? null);
const repeat = (moves, n) => Array.from({ length: n }, () => moves).flat();
// Relators discovered from the facelet permutations. For adjacent A,B, the
// 6-turn word has ordinary order 3 and leaves both centres +1. The 4-turn word
// has order 5 and leaves only A rotated 180°. Inverses supply opposite signs.
const pairMacro = (a, b) =>
  repeat([a + "'", b + "2", a + "2", b + "'", a + "2", b + "2"], 3);
const halfMacro = (a, b) => repeat([b, a, b + "'", a], 5);
const code = (centers) => centers.reduce((n, v, i) => n + (v << (2 * i)), 0);
const digits = (n) => faces.map((_, i) => (n >> (2 * i)) & 3);
let table = null;
function centerTable() {
  if (table) return table;
  const macros = [];
  function add(moves) {
    const delta = moves.reduce(pictureMove, pictureSolved());
    if (delta.colors !== SOLVED) throw Error("中心生成公式的普通块校验失败。");
    macros.push({ moves, delta: delta.centers });
  }
  for (let i = 0; i < 6; i++) {
    const neighbor = normal.findIndex((n) => !dot(n, normal[i]));
    add(halfMacro(faces[i], faces[neighbor]));
    for (let j = i + 1; j < 6; j++)
      if (!dot(normal[i], normal[j])) {
        const moves = pairMacro(faces[i], faces[j]);
        add(moves);
        add(invert(moves));
      }
  }
  // Every relator is 18 or 20 turns. Bucketed Dijkstra is inexpensive on the
  // 2,048 even-parity vectors and keeps the displayed correction reasonably short.
  const parent = new Int16Array(4096).fill(-1),
    edge = new Int8Array(4096).fill(-1),
    dist = new Int16Array(4096).fill(32767),
    buckets = [[0]];
  dist[0] = 0;
  let reached = 0;
  for (let cost = 0; cost < buckets.length; cost++)
    for (const current of buckets[cost] || []) {
      if (cost !== dist[current]) continue;
      reached++;
      const state = digits(current);
      for (let j = 0; j < macros.length; j++) {
        const m = macros[j],
          next = code(state.map((v, i) => (v + m.delta[i]) % 4)),
          weight = cost + m.moves.length;
        if (weight >= dist[next]) continue;
        parent[next] = current;
        edge[next] = j;
        dist[next] = weight;
        (buckets[weight] ??= []).push(next);
      }
    }
  if (reached !== 2048) throw Error("中心方向生成集不完整。");
  table = { parent, edge, macros };
  return table;
}
export function pictureCorrection(a, b, colorMoves) {
  for (const state of [a, b]) {
    const err = pictureError(state);
    if (err) throw Error(err);
  }
  const interim = colorMoves.reduce(pictureMove, a);
  if (interim.colors !== b.colors) throw Error("三阶公式尚未到达目标颜色。");
  let k = code(b.centers.map((v, i) => (v - interim.centers[i] + 4) % 4));
  if (!k) return colorMoves.slice();
  const { parent, edge, macros } = centerTable(),
    parts = [];
  while (k) {
    if (edge[k] < 0) throw Error("中心方向不可达。");
    parts.push(macros[edge[k]].moves);
    k = parent[k];
  }
  const result = colorMoves.concat(parts.reverse().flat());
  if (!pictureEqual(result.reduce(pictureMove, a), b))
    throw Error("公式回放未到达指定图案。");
  return result;
}
export async function solvePicture(a, b, solveColors) {
  for (const state of [a, b]) {
    const error = pictureError(state);
    if (error) throw Error(error);
  }
  return pictureCorrection(
    a,
    b,
    a.colors === b.colors ? [] : await solveColors(a.colors, b.colors),
  );
}
export const PICTURE_LESSONS = [
  {
    title: "固定读图方向与随块转动",
    steps: [
      "白上、绿前固定参考方位，每个面的上边按展开图读取。",
      "观察右面顺转时的面心箭头，再看与之相邻的白色角片。图案长边随整块转动。",
      "退回四分之一圈时中心、角棱和图案边界都应接合。",
    ],
    algorithm: ["R"],
  },
  {
    title: "先对齐角棱拼图",
    steps: [
      "先看一块有三个颜色的角与一块有两个颜色的棱；把它们的色面与中心配对。",
      "按普通三阶算法处理排列、角扭和棱翻，箭头随实体位置自动确定。用侧面编号和线条再次检查。",
      "六面颜色统一后，逐面读取中心箭头以判断余下步骤。",
    ],
    algorithm: ["R", "U", "R'", "U'"],
  },
  {
    title: "单个中心偏转半圈",
    steps: [
      "六面角棱完整，如果只有一个中心的图案上下倒置，偏差为 180°。",
      "示例选上中心。将四步短式 R U R′ U 整体重复五遍，中途暂时打乱的角棱必须等到第五遍再判断。",
      "检查六面角棱以及全部中心，只有上中心改变了半圈。",
    ],
    algorithm: halfMacro("U", "R"),
  },
  {
    title: "一对相邻中心同时偏转",
    steps: [
      "六面颜色已齐，两个相邻中心同时向左。依照展开图辨认左与右，背面应正视该面观察。",
      "本例修正右、上两面。把六步短式整体重复三遍，重复之间保持持方不变。",
      "每个受影响的中心顺转 90°，其它贴片回到起点的位置与方向。",
    ],
    algorithm: pairMacro("R", "U"),
  },
];
