export const MIRROR_DIMENSIONS = Object.freeze({
  U: 9,
  R: 12,
  F: 15,
  D: 27,
  L: 24,
  B: 21,
  center: 18,
});
export const HEIGHT_FACES = "URFDLB";
export const HEIGHT_NAMES = {
  U: "上",
  R: "右",
  F: "前",
  D: "下",
  L: "左",
  B: "后",
};
export function calibrationError(values) {
  if (
    [...HEIGHT_FACES, "center"].some(
      (f) =>
        !Number.isFinite(+values[f]) || +values[f] <= 0 || +values[f] > 500,
    )
  )
    return "每项都需填写 0 到 500 毫米之间的正数。";
  if (new Set([...HEIGHT_FACES].map((f) => +values[f])).size !== 6)
    return "六个中心厚度必须彼此可区分，才能仅凭尺寸确定实体状态。";
  const sums = ["UD", "RL", "FB"].map(
    (pair) => +values[pair[0]] + +values[pair[1]],
  );
  if (
    Math.max(...sums) - Math.min(...sums) >
    Math.max(1, Math.max(...sums) * 0.05)
  )
    return "复原时三个方向的总边长需相同，请核对三对相对面的厚度和。";
  return null;
}
// An outer block extends from an invariant internal cut plane to its own measured
// face. Rotating a cubie carries these physical dimensions with its source stickers.
export function mirrorSurfaces(stickers, all, state, calibration) {
  const sizes = new Map();
  for (const s of stickers) {
    const key = s.cubie.join(","),
      dims = sizes.get(key) || [1, 1, 1];
    const axis = s.normal.findIndex((n) => n !== 0);
    dims[axis] =
      (calibration[state[s.id]] || calibration[s.face]) / calibration.center;
    sizes.set(key, dims);
  }
  return all.map((s) => {
    const dims = sizes.get(s.cubie.join(","));
    const body = s.cubie.map((sign, i) => sign * (0.5 + dims[i] / 2));
    const center = body.map((value, i) => value + (s.normal[i] * dims[i]) / 2);
    return {
      ...s,
      center,
      body,
      right: s.right.map((v, i) => v * dims[i]),
      down: s.down.map((v, i) => v * dims[i]),
    };
  });
}
