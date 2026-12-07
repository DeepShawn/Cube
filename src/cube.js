export const FACES = 'URFDLB';
export const SOLVED = [...FACES].map(face => face.repeat(9)).join('');

// Looking straight at each face, stickers are numbered left-to-right, top-to-bottom.
const views = {
  U: { normal: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  R: { normal: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  F: { normal: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  D: { normal: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  L: { normal: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  B: { normal: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] },
};
const stickers = [...FACES].flatMap(face => {
  const { normal, right, down } = views[face];
  return Array.from({ length: 9 }, (_, i) => ({
    normal,
    pos: normal.map((value, axis) =>
      value + (i % 3 - 1) * right[axis] + (Math.floor(i / 3) - 1) * down[axis]),
  }));
});
const stickerKey = ({pos, normal}) => pos.join(',') + '/' + normal.join(',');
const indices = new Map(stickers.map((sticker, i) => [stickerKey(sticker), i]));
function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function clockwise(v, n) {
  // Rodrigues rotation by -90° around the outward face normal.
  const along = dot(v, n);
  return [
    along * n[0] - n[1] * v[2] + n[2] * v[1],
    along * n[1] - n[2] * v[0] + n[0] * v[2],
    along * n[2] - n[0] * v[1] + n[1] * v[0],
  ];
}
const turns = new Map();
for (const face of FACES) {
  const n = views[face].normal;
  const destinations = stickers.map(({ pos, normal }, i) => {
    if (dot(pos, n) !== 1) return i;
    return indices.get(stickerKey({ pos: clockwise(pos, n), normal: clockwise(normal, n) }));
  });
  let order = stickers.map((_, i) => i);
  for (const suffix of ['', '2', "'"]) {
    order = order.map(i => destinations[i]);
    turns.set(face + suffix, order);
  }
}

export function applyMove(state, move) {
  const perm = turns.get(move);
  if (!perm) throw new Error('无法识别的三阶转动：' + move);
  const next = Array(54);
  for (let i = 0; i < 54; i++) next[perm[i]] = state[i];
  return next.join('');
}

export function applyMoves(state, moves) {
  return moves.reduce(applyMove, state);
}

export function invert(moves) {
  return moves.slice().reverse().map(move => {
    if (!turns.has(move)) throw new Error('无法识别的三阶转动：' + move);
    return move.endsWith('2') ? move : move.length === 1 ? move + "'" : move[0];
  });
}

export function scramble(length = 20) {
  if (!Number.isSafeInteger(length) || length < 0)
    throw new RangeError('打乱步数必须为非负整数。');
  const result = [];
  const suffixes = ['', "'", '2'];
  for (let i = 0; i < length; i++) {
    const previous = result.at(-1)?.[0];
    const faces = [...FACES].filter(face => face !== previous);
    const face = faces[Math.floor(Math.random() * faces.length)];
    result.push(face + suffixes[Math.floor(Math.random() * suffixes.length)]);
  }
  return result;
}

// Order around each corner is cyclic. A reflected corner is physically impossible.
const corners = [
  [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
  [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51],
];
const edges = [
  [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
  [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14],
];
function orientations(slots) {
  const patterns = new Map();
  slots.forEach((indices, piece) => {
    let colors = indices.map(i => SOLVED[i]).join('');
    for (let orientation = 0; orientation < indices.length; orientation++) {
      patterns.set(colors, { piece, orientation });
      colors = colors.slice(-1) + colors.slice(0, -1);
    }
  });
  return patterns;
}
const cornerPatterns = orientations(corners);
const edgePatterns = orientations(edges);
function readPieces(state, slots, patterns) {
  return slots.map(indices => patterns.get(indices.map(i => state[i]).join('')));
}
function parity(pieces) {
  let odd = 0;
  for (const [i, piece] of pieces.entries()) {
    for (let j = i + 1; j < pieces.length; j++) {
      if (piece > pieces[j]) odd ^= 1;
    }
  }
  return odd;
}
export function validate(state) {
  if (typeof state !== 'string' || state.length !== 54 || /[^URFDLB]/.test(state))
    return '请为六个面的 54 个格子全部填色。';
  for (const [i, face] of [...FACES].entries()) {
    if (state[9 * i + 4] !== face) return '中心配色或朝向不一致，请按展开图摆放魔方。';
    if ([...state].filter(color => color === face).length !== 9)
      return '每种颜色须恰好有 9 格，请核对各面。';
  }
  const c = readPieces(state, corners, cornerPatterns);
  const e = readPieces(state, edges, edgePatterns);
  if (c.some(x => !x) || new Set(c.map(x => x.piece)).size !== 8)
    return '角块颜色组合无效或重复，请核对三个颜色的顺序。';
  if (e.some(x => !x) || new Set(e.map(x => x.piece)).size !== 12)
    return '棱块颜色组合无效或重复，请核对相邻的两个颜色。';
  if (c.reduce((sum, x) => sum + x.orientation, 0) % 3)
    return '角块扭转不合法，请核对角块朝向。';
  if (e.reduce((sum, x) => sum + x.orientation, 0) % 2)
    return '棱块翻转不合法，请核对棱块朝向。';
  if (parity(c.map(x => x.piece)) !== parity(e.map(x => x.piece)))
    return '角块与棱块排列的奇偶性不一致，请核对块的位置。';
  return null;
}
