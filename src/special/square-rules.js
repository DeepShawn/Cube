const mod = (n) => ((n % 12) + 12) % 12;
const signed = (n) => (mod(n) > 6 ? mod(n) - 12 : mod(n));
export const PIECES = "ABCDEFGHabcdefgh";
const base = [
  [0, 0, 8, 1, 1, 9, 2, 2, 10, 3, 3, 11],
  [12, 4, 4, 13, 5, 5, 14, 6, 6, 15, 7, 7],
];
export const squareSolved = () => ({
  rings: base.map((row) => row.slice()),
  middle: 0,
});
const rotate = (row, amt) => row.map((_, i) => row[mod(i - amt)]);
export function squareTurn(x, y) {
  return "(" + signed(x) + "," + signed(y) + ")";
}
export function inverseSquare(moves) {
  return moves
    .slice()
    .reverse()
    .map((token) => {
      if (token === "/") return token;
      const [x, y] = token.slice(1, -1).split(",").map(Number);
      return squareTurn(-x, -y);
    });
}
const clear = (row) => row[0] !== row[11] && row[5] !== row[6];
export const canSlash = (s) => s.rings.every(clear);
export function squareMove(s, token) {
  if (token === "/") {
    if (!canSlash(s))
      throw Error("切割线穿过角块，请先转动上下层，使两条切线都落在块缝上。");
    const [u, d] = s.rings;
    return {
      rings: [
        [...u.slice(0, 6), ...d.slice(0, 6)],
        [...u.slice(6), ...d.slice(6)],
      ],
      middle: 1 - s.middle,
    };
  }
  const m = /^\((-?\d+),\s*(-?\d+)\)$/.exec(token);
  if (!m || Math.abs(+m[1]) > 6 || Math.abs(+m[2]) > 6)
    throw Error("转层须写作 (上层,下层)，每层最多转半圈（6 格）。");
  return {
    rings: s.rings.map((row, i) => rotate(row, +m[i + 1])),
    middle: s.middle,
  };
}
export const squareEqual = (a, b) =>
  a.middle === b.middle &&
  a.rings.every((r, k) => r.every((v, i) => v === b.rings[k][i]));
const ringMask = (row) =>
  row.reduce((m, v, i) => m | (Number(v === row[mod(i - 1)]) << i), 0);
const maskPair = (s) => s.rings.map(ringMask).join("-");
export function validateSquare(s) {
  if (
    !s ||
    ![0, 1].includes(s.middle) ||
    !Array.isArray(s.rings) ||
    s.rings.length !== 2 ||
    s.rings.some(
      (r) =>
        !Array.isArray(r) ||
        r.length !== 12 ||
        r.some((p) => !Number.isInteger(p) || p < 0 || p > 15),
    )
  )
    return "每层须录入 12 个扇区，并指定腰层方向。";
  const cells = s.rings.flat();
  for (let p = 0; p < 16; p++) {
    if (cells.filter((v) => v === p).length !== (p < 8 ? 2 : 1))
      return (
        PIECES[p] + " 的数量不符合该实体块宽度。角块占连续两格，棱块占一格。"
      );
    if (
      p < 8 &&
      !s.rings.some((row) =>
        row.some((v, i) => v === p && row[(i + 1) % 12] === p),
      )
    )
      return PIECES[p] + " 的两个扇区必须在同一层相连。";
  }
  return null;
}
function align(s) {
  const shifts = s.rings.map((row) => {
    let best = Infinity,
      pick = 0;
    for (let n = 0; n < 12; n++) {
      const mask = ringMask(rotate(row, n));
      if (mask < best) {
        best = mask;
        pick = n;
      }
    }
    return pick;
  });
  const m = squareTurn(...shifts);
  return { state: squareMove(s, m), moves: m === "(0,0)" ? [] : [m] };
}
function sameAlignment(s, goalMasks) {
  const offsets = s.rings.map((row, j) => {
    for (let n = 0; n < 12; n++)
      if (ringMask(rotate(row, n)) === goalMasks[j]) return n;
    return -1;
  });
  return offsets.includes(-1) ? null : squareTurn(...offsets);
}
function cutRotations(s) {
  const opts = s.rings.map((row) =>
    Array.from({ length: 12 }, (_, i) => i).filter((i) =>
      clear(rotate(row, i)),
    ),
  );
  return opts[0].flatMap((u) => opts[1].map((d) => squareTurn(u, d)));
}
function simplify(moves) {
  const out = [];
  for (const m of moves) {
    const last = out.at(-1);
    if (m === "/") {
      if (last === "/") out.pop();
      else out.push(m);
    } else {
      let [x, y] = m.slice(1, -1).split(",").map(Number);
      if (last && last !== "/") {
        const [a, b] = out.pop().slice(1, -1).split(",").map(Number);
        x += a;
        y += b;
      }
      const n = squareTurn(x, y);
      if (n !== "(0,0)") out.push(n);
    }
  }
  return out;
}
let tree;
function shapeTree() {
  if (tree) return tree;
  const origin = align(squareSolved()),
    queue = [origin.state];
  const paths = new Map([
    [maskPair(origin.state), inverseSquare(origin.moves)],
  ]);
  for (let n = 0; n < queue.length; n++) {
    const s = queue[n],
      parent = paths.get(maskPair(s));
    for (const m of cutRotations(s)) {
      const sliced = squareMove(squareMove(s, m), "/"),
        a = align(sliced),
        key = maskPair(a.state);
      if (paths.has(key)) continue;
      paths.set(
        key,
        simplify([...inverseSquare([m, "/", ...a.moves]), ...parent]),
      );
      queue.push(a.state);
    }
  }
  tree = paths;
  return paths;
}
export function squareShapePlan(s) {
  const oriented = align(s),
    route = shapeTree().get(maskPair(oriented.state));
  if (!route) throw Error("这个上下层轮廓不能通过合法切割还原成立方体。");
  return simplify([...oriented.moves, ...route]);
}
export function squareScramble(len = 12, random = Math.random) {
  let s = squareSolved();
  const result = [];
  for (let i = 0; i < len; i++) {
    const cuts = cutRotations(s).filter((t) => t !== "(0,0)");
    const m = cuts[Math.floor(random() * cuts.length)];
    result.push(m, "/");
    s = squareMove(squareMove(s, m), "/");
  }
  return result;
}
// Read the eight corners and edges in their fixed cubeshape slots.
export function cubePositions(s) {
  const slots = (r, want) =>
    r
      .filter((p, i) => p < 8 === want && (i === 0 || r[i - 1] !== p))
      .map((p) => p % 8);
  return [true, false].map((want) => s.rings.flatMap((r) => slots(r, want)));
}
export function cubeshapeGenerators() {
  const s = squareSolved(),
    goal = base.map(ringMask),
    all = [];
  const add = (m) => {
    const p = simplify(m),
      end = p.reduce(squareMove, s);
    const sig = JSON.stringify([...cubePositions(end), end.middle]);
    if (!all.some((g) => g.sig === sig))
      all.push({
        sig,
        moves: p,
        c: cubePositions(end)[0],
        e: cubePositions(end)[1],
        z: end.middle,
      });
  };
  add(["(3,0)"]);
  add(["(-3,0)"]);
  add(["(0,3)"]);
  add(["(0,-3)"]);
  for (const m of cutRotations(s)) {
    const sliced = [m, "/"].reduce(squareMove, s);
    const reset = sameAlignment(sliced, goal);
    if (reset !== null) add([m, "/", reset]);
  }
  return all;
}
export { simplify as simplifySquare };

// These four cubeshape sequences were derived by enumerating legal slice paths.
// Each moves only its named orbit. Conjugation relocates it to any required slots.
const isolated = [
  [
    ["(0,2)", "/", "(-2,-2)", "/", "(2,0)"],
    [
      "(0,5)",
      "/",
      "(0,3)",
      "/",
      "(0,6)",
      "/",
      "(-2,1)",
      "/",
      "(2,-1)",
      "/",
      "(6,3)",
      "/",
      "(1,-2)",
      "/",
      "(-4,2)",
      "/",
      "(0,-2)",
    ],
  ],
  [
    ["(0,2)", "/", "(1,1)", "/", "(-1,-3)"],
    [
      "(0,5)",
      "/",
      "(0,3)",
      "/",
      "(0,-3)",
      "/",
      "(-5,4)",
      "/",
      "(2,-1)",
      "/",
      "(6,-3)",
      "/",
      "(1,-2)",
      "/",
      "(-1,-4)",
      "/",
      "(0,-2)",
    ],
  ],
];
// Independent toggles of corner parity, joint permutation parity and middle orientation.
const cornerParity = [
  "(3,-1)",
  "/",
  "(-2,6)",
  "/",
  "(6,-3)",
  "/",
  "(-5,2)",
  "/",
  "(-2,2)",
  "/",
  "(-2,2)",
  "/",
  "(4,-1)",
  "/",
  "(6,3)",
  "/",
  "(-3,-3)",
];
const bothParity = ["(0,-3)"];
const middleParity = ["(-3,2)", "/", "(3,4)"];
function parity(p) {
  return p.reduce(
    (value, x, i) => value ^ p.slice(i + 1).filter((y) => y < x).length % 2,
    0,
  );
}
const identity = [0, 1, 2, 3, 4, 5, 6, 7];
let relocated;
function isolatedTurns() {
  if (relocated) return relocated;
  const generators = cubeshapeGenerators();
  relocated = isolated.map((sequences, orbit) => {
    const seen = new Map(),
      queue = [];
    function add(p, moves) {
      const key = p.join("");
      if (seen.has(key)) return;
      const entry = { p, moves };
      seen.set(key, entry);
      queue.push(entry);
    }
    for (const m of sequences)
      add(cubePositions(m.reduce(squareMove, squareSolved()))[orbit], m);
    const gs = generators.map((g) => {
      const p = orbit === 0 ? g.c : g.e;
      return {
        p,
        inv: identity.map((i) => p.indexOf(i)),
        m: g.moves,
        back: inverseSquare(g.moves),
      };
    });
    for (let i = 0; i < queue.length; i++) {
      const step = queue[i];
      for (const g of gs) {
        const p = g.p.map((j) => g.inv[step.p[j]]);
        if (!seen.has(p.join("")))
          add(p, simplify([...g.back, ...step.moves, ...g.m]));
      }
    }
    return queue;
  });
  return relocated;
}
function matched(p) {
  return p.reduce((n, x, i) => n + Number(x === i), 0);
}
function solveEven(p, turns) {
  const out = [];
  let fixed = matched(p);
  while (fixed < 8) {
    let best = null,
      score = 0;
    for (const turn of turns) {
      const next = turn.p.map((i) => p[i]),
        after = matched(next),
        efficiency = (after - fixed) / turn.moves.length;
      if (efficiency > score) {
        score = efficiency;
        best = { next, after, moves: turn.moves };
      }
    }
    if (!best) throw Error("无法修正这个排列。");
    p = best.next;
    fixed = best.after;
    out.push(...best.moves);
  }
  return out;
}
export function solveSquare(a, b) {
  const error = validateSquare(a) || validateSquare(b);
  if (error) throw Error(error);
  if (squareEqual(a, b)) return [];
  if (canSlash(a) && squareEqual(squareMove(a, "/"), b)) return ["/"];
  for (let x = 0; x < 12; x++)
    for (let y = 0; y < 12; y++) {
      const m = squareTurn(x, y);
      if (squareEqual(squareMove(a, m), b)) return [m];
    }
  const from = squareShapePlan(a),
    to = squareShapePlan(b),
    target = to.reduce(squareMove, b),
    targetSlots = cubePositions(target);
  let current = from.reduce(squareMove, a);
  const relative = () =>
    cubePositions(current).map((p, k) =>
      p.map((id) => targetSlots[k].indexOf(id)),
    );
  const [c, e] = relative(),
    cp = parity(c),
    ep = parity(e);
  const repair = [
    ...(cp !== ep ? cornerParity : []),
    ...(ep ? bothParity : []),
    ...(current.middle !== target.middle ? middleParity : []),
  ];
  current = repair.reduce(squareMove, current);
  const [corners, edges] = relative(),
    tables = isolatedTurns();
  const moves = simplify([
    ...from,
    ...repair,
    ...solveEven(corners, tables[0]),
    ...solveEven(edges, tables[1]),
    ...inverseSquare(to),
  ]);
  if (!squareEqual(moves.reduce(squareMove, a), b))
    throw Error("逐步校验未到达目标。");
  return moves;
}
