import { permute, randomMoves } from './common.js';

const vertices = ['U', 'L', 'R', 'B'];
// Opposite-face rings are counterclockwise when viewed straight at that face.
// From the opposite rotation vertex, the same order is clockwise.
const rings = [[3, 2, 1], [0, 2, 3], [0, 3, 1], [0, 1, 2]];
const faceVertices = [3, 1, 2, 0];
const faceOrder = ['F','R','L','D'];
const barycentric = [
  [7,1,1], [4,4,1],[5,2,2],[4,1,4],
  [1,7,1],[2,5,2],[1,4,4],[2,2,5],[1,1,7],
];
const points = faceVertices.flatMap(v => barycentric.map(weights => {
  const point = [0,0,0,0];
  rings[v].forEach((index,i) => { point[index] = weights[i]; });
  return point;
}));
const keys = new Map(points.map((p,i) => [p.join(''),i]));
const turns = {};
for (let v=0;v<4;v++) {
  for (const tip of [false,true]) {
    const name = tip ? vertices[v].toLowerCase() : vertices[v];
    const turn = points.map((point,i) => {
      if (point[v] < (tip ? 7 : 4)) return i;
      const rotated = [...point];
      const ring = rings[v];
      ring.forEach((from,index) => { rotated[ring[(index+1)%3]] = point[from]; });
      return keys.get(rotated.join(''));
    });
    turns[name] = turn;
    turns[name+"'"] = turn.map(i => turn[i]);
  }
}
const solved = faceOrder.map(face => face.repeat(9)).join('');
const labels = Object.fromEntries(faceVertices.map((v,i) => [v,faceOrder[i]]));
function indexOfSticker(vertex, opposite, level) {
  return points.findIndex(p => p[vertex] === level && p[opposite] === 0);
}
const tipSlots = vertices.map((_,v) => rings[v].map(f => indexOfSticker(v, f, 7)));
const centerSlots = vertices.map((_,v) => rings[v].map(f => indexOfSticker(v, f, 5)));
const edgeSlots = [];
for (let v=0;v<3;v++) {
  for (let w=v+1;w<4;w++) {
    const slots = points.map((p,i) => p[v] === 4 && p[w] === 4 ? i : -1).filter(i => i>=0);
    edgeSlots.push(slots);
  }
}
const edgeColors = edgeSlots.map(slots => slots.map(i => solved[i]).join(''));
function readRotations(state, slots) {
  return slots.map((indices,v) => {
    const colors = indices.map(i => state[i]).join('');
    const home = rings[v].map(i => labels[i]).join('');
    for (let r=0;r<3;r++) {
      if (indices.every((_,i) => home[(i-r+3)%3] === colors[i])) return r;
    }
    throw Error('尖顶或轴心的三种颜色与空间顺序不符，请核对角的位置和面向。');
  });
}
export function decodePyraminx(state) {
  if (typeof state !== 'string' || state.length !== 36 || /[^FRLD]/.test(state))
    throw Error('请为四个三角面的 36 个小三角全部填色。');
  if (faceOrder.some(f => [...state].filter(c => c === f).length !== 9))
    throw Error('金字塔的每种颜色须恰好有 9 格。');
  const centers = readRotations(state, centerSlots);
  const tips = readRotations(state, tipSlots);
  const perm = [], flips = [];
  for (const [a,b] of edgeSlots) {
    const pair = state[a] + state[b];
    let id = edgeColors.indexOf(pair), flip = 0;
    if (id<0) { id = edgeColors.indexOf(state[b]+state[a]); flip=1; }
    if (id<0 || perm.includes(id)) throw Error('棱块颜色组合无效或重复。');
    perm.push(id); flips.push(flip);
  }
  if (flips.reduce((s,n)=>s+n,0) % 2) throw Error('棱块翻转不合法，请核对两个面的棱色。');
  let parity=0;
  perm.forEach((p,i) => { for(let j=i+1;j<6;j++) if(p>perm[j]) parity^=1; });
  if(parity) throw Error('棱块排列奇偶性不合法，单独交换两棱无法通过转动实现。');
  return {perm, flips, centers, tips};
}
export const pyraminx = {
  id: 'pyram', title: '金字塔魔方', solved, faces: faceOrder, moveNames: Object.keys(turns),
  definition: { id: 'pyram', solved, faceOrder, faceSize:9, turns },
  apply(state, move) {
    if (!turns[move]) throw Error('无法识别的金字塔转动：' + move);
    return permute(state, turns[move]);
  },
  validate(state) { try { decodePyraminx(state); return null; } catch (e) { return e.message; } },
  isSolved: state => state===solved,
  scramble() {
    const big = randomMoves(vertices,['',"'"],11);
    for (const face of vertices) {
      const tip = Math.floor(Math.random()*3);
      if(tip) big.push(face.toLowerCase() + (tip===2 ? "'" : ''));
    }
    return big;
  },
};
