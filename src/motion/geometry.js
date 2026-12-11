export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const unit = a => scale(a, 1 / Math.hypot(...a));
export const vertices = polygon => Array.from({length: polygon.length / 3}, (_, i) => polygon.slice(3 * i, 3 * i + 3));
export const center = points => scale(points.reduce(add, [0, 0, 0]), 1 / points.length);

export function rotation(axis, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return v => add(add(scale(v, c), scale(cross(axis, v), s)), scale(axis, dot(axis, v) * (1 - c)));
}

export function sliceIndex(level, low, high) {
  return level < low ? 0 : level > high ? 2 : 1;
}

// A ray can cross the parallel cuts only in one direction. If the eye
// sits between them, the two outer sections cannot overlap in projection.
export function sliceOrder(eye, lower, upper) {
  return eye >= upper ? [0, 1, 2] : eye <= lower ? [2, 1, 0] : [0, 2, 1];
}

function section(faces, axis, level) {
  const points = [];
  for (const polygon of faces) {
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length];
      const da = dot(a, axis) - level, db = dot(b, axis) - level;
      if (da * db > 0 || Math.abs(da - db) < 1e-7) continue;
      const p = add(a, scale(add(b, scale(a, -1)), da / (da - db)));
      if (!points.some(q => Math.hypot(...add(p, scale(q, -1))) < 1e-6)) points.push(p);
    }
  }
  if (points.length < 3) return [];
  const middle = center(points), right = unit(add(points[0], scale(middle, -1))), up = cross(axis, right);
  const angle = p => {
    const v = add(p, scale(middle, -1));
    return Math.atan2(dot(v, up), dot(v, right));
  };
  return points.sort((a, b) => angle(a) - angle(b)).flat();
}

// The permutation is authoritative. Resolve a rigid rotation by checking the
// destinations of the actual sticker centers, including the solver-only moves.
export function buildScene({id, polygons, faceOf, hull, turns, axes, touch}) {
  const maxRadius = Math.max(...hull.flatMap(face => vertices(face).map(p => Math.hypot(...p))));
  const normalize = face => vertices(face).map(p => scale(p, 1 / maxRadius));
  const shell = hull.map(normalize), surfaces = polygons.map(normalize), centers = surfaces.map(center);
  const normals = shell.map(face => {
    const a = add(face[1], scale(face[0], -1)), b = add(face[2], scale(face[0], -1));
    const n = unit(cross(a, b));
    return dot(n, face[0]) < 0 ? scale(n, -1) : n;
  });
  const candidates = axes.flatMap(({axis, order}) =>
    Array.from({length: Math.floor(order / 2)}, (_, i) => i + 1).flatMap(n => {
      const angle = -n * 2 * Math.PI / order;
      return n * 2 === order ? [{axis, angle}] : [{axis, angle}, {axis, angle: -angle}];
    }));
  const round = n => Math.round(n * 100000) / 100000;
  const motions = {};
  for (const [name, cycles] of Object.entries(turns)) {
    if (cycles.length === 0) continue;
    const matches = (turn, cycle, i) => {
      const dest = centers[cycle[(i + 1) % cycle.length]];
      const p = turn(centers[cycle[i]]);
      return Math.abs(p[0] - dest[0]) < 1e-5 && Math.abs(p[1] - dest[1]) < 1e-5 && Math.abs(p[2] - dest[2]) < 1e-5;
    };
    const chosen = candidates.find(({axis, angle}) => {
      const turn = rotation(axis, angle);
      return cycles.every(cycle => cycle.every((_, i) => matches(turn, cycle, i)));
    });
    if (!chosen) throw Error(`${id} ${name}: sticker permutation has no rigid rotation`);
    const {axis, angle} = chosen;
    let low = Infinity, high = -Infinity, lowerCut = Infinity, upperCut = -Infinity;
    for (const cycle of cycles) for (const i of cycle) {
      const axial = dot(centers[i], axis);
      low = Math.min(axial, low);
      high = Math.max(axial, high);
      for (const v of surfaces[i]) {
        const depth = dot(v, axis);
        lowerCut = Math.min(depth, lowerCut);
        upperCut = Math.max(depth, upperCut);
      }
    }
    // Include a stationary center on the same slice and keep the cuts in the
    // original planes, even when the center has only one color/orientation.
    const extent = shell.flat().map(p => dot(p, axis));
    const cuts = [lowerCut > Math.min(...extent) + 1e-5 ? section(shell, axis, lowerCut) : [],
      upperCut < Math.max(...extent) - 1e-5 ? section(shell, axis, upperCut) : []];
    motions[name] = {axis: axis.map(round), angle: round(angle), low: round(low) - .0001, high: round(high) + .0001,
      cuts: cuts.map(c => c.map(round))};
  }
  return {polygons: surfaces.map(p => p.flat().map(round)), faceOf, normals: normals.map(n => n.map(round)), motions, touch};
}

export function permutationCycles(destinations) {
  const seen = new Set(), cycles = [];
  for (let i = 0; i < destinations.length; i++) {
    if (seen.has(i)) continue;
    const cycle = [];
    let slot = i;
    while (!seen.has(slot)) {
      if (!Number.isInteger(slot) || slot < 0 || slot >= destinations.length) throw Error('Invalid sticker mapping');
      seen.add(slot);
      cycle.push(slot);
      slot = destinations[slot];
    }
    if (slot !== i) throw Error('Sticker map is not a permutation');
    if (cycle.length > 1) cycles.push(cycle);
  }
  return cycles;
}
