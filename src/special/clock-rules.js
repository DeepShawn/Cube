export const CLOCK_GROUPS = ["UL", "UR", "DR", "DL", "U", "R", "D", "L", "ALL"];
const quadrants = {
  UL: [0, 1, 3, 4],
  UR: [1, 2, 4, 5],
  DR: [4, 5, 7, 8],
  DL: [3, 4, 6, 7],
};
const pinGroups = {
  UL: ["UL"],
  UR: ["UR"],
  DR: ["DR"],
  DL: ["DL"],
  U: ["UL", "UR"],
  R: ["UR", "DR"],
  D: ["DL", "DR"],
  L: ["UL", "DL"],
  ALL: ["UL", "UR", "DL", "DR"],
};
const oppositeCorners = { UL: 2, UR: 0, DR: 6, DL: 8 };
const corners = [0, 2, 6, 8];
export const clockSolved = () => Array(18).fill(0);
const mod = (n, m = 12) => ((n % m) + m) % m;
const mirror = (i) => 3 * Math.floor(i / 3) + 2 - (i % 3);
const groups = Object.fromEntries(
  CLOCK_GROUPS.map((group) => {
    const vector = clockSolved();
    for (const pin of pinGroups[group]) {
      for (const dial of quadrants[pin]) vector[dial] = 1;
      vector[9 + oppositeCorners[pin]] = -1;
    }
    return [group, vector];
  }),
);
export function clockTurnDeltas(token) {
  const match = /^([A-Z.]+)(\d{1,2})([+-])$/.exec(token);
  if (!match) throw Error("无法识别魔表转法：" + token);
  const ticks = Number(match[2]) * (match[3] === "+" ? 1 : -1);
  let v = groups[match[1]];
  if (!v) {
    const pins = match[1].split(".");
    if (!pins.every((k) => quadrants[k]))
      throw Error("无法识别针组：" + match[1]);
    v = clockSolved();
    for (const pin of pins) {
      for (const i of quadrants[pin]) v[i] = 1;
      v[9 + oppositeCorners[pin]] = -1;
    }
  }
  return v.map(n => n * ticks);
}
export function clockMove(state, token) {
  if (token === "y2") return [...state.slice(9), ...state.slice(0, 9)];
  const delta = clockTurnDeltas(token);
  return state.map((n, i) => mod(n + delta[i]));
}
export function editClockDial(state, index, value) {
  const next = state.slice(),
    j = index % 9;
  next[index] = mod(value);
  if (corners.includes(j)) next[(index < 9 ? 9 : 0) + mirror(j)] = mod(-value);
  return next;
}
export function validateClock(state) {
  if (
    !Array.isArray(state) ||
    state.length !== 18 ||
    state.some((n) => !Number.isInteger(n) || n < 0 || n > 11)
  )
    return "需录入正反面共 18 个表盘，每格为 12 个整点之一。";
  if (corners.some((i) => mod(state[i] + state[9 + mirror(i)])))
    return "相连的角表盘从两面观察时指向相反，需重新核对。";
  return null;
}
const backGroups = ["U", "R", "D", "L", "ALL"];
const basis = [
  ...CLOCK_GROUPS.map((k) => groups[k]),
  ...backGroups.map((k) => clockMove(groups[k], "y2")),
];
const independent = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 13, 14, 16];
function solveMod(delta, m) {
  const matrix = independent.map((i) => [
    ...basis.map((v) => mod(v[i], m)),
    mod(delta[i], m),
  ]);
  for (let c = 0; c < 14; c++) {
    const pivot = matrix.findIndex(
      (row, r) => r >= c && (m === 3 ? row[c] !== 0 : row[c] % 2 === 1),
    );
    if (pivot < 0) throw Error("魔表自由度矩阵无解。");
    [matrix[c], matrix[pivot]] = [matrix[pivot], matrix[c]];
    const inv = matrix[c][c]; // All units in Z/3 and Z/4 are self-inverse.
    matrix[c] = matrix[c].map((value) => mod(value * inv, m));
    for (let r = 0; r < 14; r++)
      if (r !== c) {
        const factor = matrix[r][c];
        matrix[r] = matrix[r].map((value, j) =>
          mod(value - factor * matrix[c][j], m),
        );
      }
  }
  return matrix.map((row) => row[14]);
}
function tickToken(group, n) {
  return group + (n <= 6 ? n : 12 - n) + (n <= 6 ? "+" : "-");
}
export function solveClock(a, b) {
  const error = validateClock(a) || validateClock(b);
  if (error) throw Error(error);
  const delta = b.map((v, i) => v - a[i]),
    m3 = solveMod(delta, 3),
    m4 = solveMod(delta, 4);
  const ticks = m4.map((x, i) => x + 4 * mod(m3[i] - x, 3));
  const tokens = (keys, offset) =>
    keys.flatMap((k, i) =>
      ticks[i + offset] ? [tickToken(k, ticks[i + offset])] : [],
    );
  const front = tokens(CLOCK_GROUPS, 0),
    back = tokens(backGroups, 9);
  const plan = back.length ? [...front, "y2", ...back, "y2"] : front;
  if (!plan.reduce(clockMove, a).every((n, i) => n === b[i]))
    throw Error("回放未到达目标。");
  return plan;
}
export function clockScramble() {
  const mix = (keys) =>
    keys.map((k) => tickToken(k, Math.floor(Math.random() * 12)));
  return [...mix(CLOCK_GROUPS), "y2", ...mix(backGroups), "y2"];
}

export const PIN_NAMES = ["UL", "UR", "DL", "DR"];
const mirrored = { UL: "UR", UR: "UL", DL: "DR", DR: "DL" };
export const flipPins = (pins) =>
  PIN_NAMES.filter((k) => !pins.includes(mirrored[k]));
export function clockWheel(pins, corner, ticks) {
  const back = !pins.includes(corner),
    selected = back ? flipPins(pins) : pins;
  const group =
    CLOCK_GROUPS.find(
      (k) =>
        pinGroups[k].length === selected.length &&
        selected.every((p) => pinGroups[k].includes(p)),
    ) || selected.join(".");
  const token = tickToken(group, mod(back ? -ticks : ticks));
  return back ? ["y2", token, "y2"] : [token];
}
