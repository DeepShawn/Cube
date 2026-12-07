import React, { useEffect, useId, useMemo, useRef, useState } from "react";
function inside(x, y, pts) {
  let result = false;
  for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
    if (
      pts[i + 1] > y !== pts[j + 1] > y &&
      x <
        ((pts[j] - pts[i]) * (y - pts[i + 1])) / (pts[j + 1] - pts[i + 1]) +
          pts[i]
    )
      result = !result;
  }
  return result;
}
function layout(model, face) {
  const cells = [];
  const counts = Array(model.faceNames.length).fill(0);
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  model.solved.forEach((home, i) => {
    const index = ++counts[home];
    if (face >= 0 && face !== home) return;
    const polygon = model.polygons[i];
    let x = 0,
      y = 0;
    for (let j = 0; j < polygon.length; j += 2) {
      const px = polygon[j],
        py = polygon[j + 1];
      x += px;
      y += py;
      left = Math.min(left, px);
      right = Math.max(right, px);
      top = Math.min(top, py);
      bottom = Math.max(bottom, py);
    }
    cells.push({
      i,
      home,
      index,
      polygon,
      x: (x * 2) / polygon.length,
      y: (y * 2) / polygon.length,
    });
  });
  return { cells, left, top, right, bottom };
}
function polygonPath(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let k = 2; k < points.length; k += 2)
    ctx.lineTo(points[k], points[k + 1]);
  ctx.closePath();
}
function neighbour(cells, from, dx, dy) {
  let best = from,
    score = Infinity;
  for (const to of cells) {
    const x = to.x - from.x,
      y = to.y - from.y,
      along = dx * x + dy * y;
    if (along <= 0.001) continue;
    const cross = Math.abs(dx * y - dy * x),
      cost = along + 3 * cross + (cross * cross) / along;
    if (cost < score) {
      score = cost;
      best = to;
    }
  }
  return best;
}
export default function Board({ model, state, paint, face = -1 }) {
  const ref = useRef(null),
    transform = useRef(null),
    lastPaint = useRef(null),
    redraw = useRef(null),
    description = useId();
  const [focused, setFocused] = useState(false),
    [index, setIndex] = useState(null);
  const geometry = useMemo(() => layout(model, face), [model, face]);
  const selected =
    geometry.cells.find((c) => c.i === index) || geometry.cells[0];
  useEffect(() => {
    const canvas = ref.current,
      { cells, left, top, right, bottom } = geometry;
    function draw() {
      const { width: w, height: h } = canvas.getBoundingClientRect();
      if (!w || !h || !cells.length) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelWidth = Math.floor(w * dpr), pixelHeight = Math.floor(h * dpr);
      const highlight = paint && focused && selected ? selected.i : -1;
      const previous = lastPaint.current;
      const full = !previous || previous.geometry !== geometry ||
        previous.w !== w || previous.h !== h || previous.dpr !== dpr ||
        previous.highlight !== highlight;
      if (!full && previous.state === state) return;
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
      const scale = Math.min(
          (w - 12) / (right - left),
          (h - 12) / (bottom - top),
        ),
        ox = (w - (right - left) * scale) / 2 - left * scale,
        oy = (h - (bottom - top) * scale) / 2 - top * scale;
      const ctx = canvas.getContext("2d");
      // A clean bitmap makes undo exactly reproducible at antialiased boundaries.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale * dpr, 0, 0, scale * dpr, ox * dpr, oy * dpr);
      ctx.lineWidth = Math.min(1.1, 0.85 / scale);
      ctx.strokeStyle = "#203028";
      for (const c of cells) {
        polygonPath(ctx, c.polygon);
        ctx.fillStyle = model.palette[state[c.i]];
        ctx.fill();
        ctx.stroke();
      }
      if (highlight >= 0) {
        polygonPath(ctx, selected.polygon);
        ctx.lineJoin = "round";
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 5 / scale;
        ctx.stroke();
        ctx.strokeStyle = "#123d31";
        ctx.lineWidth = 2.5 / scale;
        ctx.stroke();
      }
      transform.current = { scale, ox, oy };
      lastPaint.current = { geometry, w, h, dpr, highlight, state };
    }
    redraw.current = draw;
    draw();
  }, [geometry, model, state, !!paint, focused, selected]);
  useEffect(() => {
    const observer = new ResizeObserver(() => redraw.current?.());
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  function pointer(e) {
    if (!paint || !transform.current) return;
    const { scale, ox, oy } = transform.current,
      r = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - r.left - ox) / scale,
      y = (e.clientY - r.top - oy) / scale,
      c = geometry.cells.find((c) => inside(x, y, c.polygon));
    if (c) {
      setIndex(c.i);
      paint(c.i);
    }
  }
  function keyboard(e) {
    if (!paint || !selected || e.altKey || e.ctrlKey || e.metaKey) return;
    const dirs = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    if (dirs[e.key])
      setIndex(neighbour(geometry.cells, selected, ...dirs[e.key]).i);
    else if (e.key === "Home") setIndex(geometry.cells[0].i);
    else if (e.key === "End") setIndex(geometry.cells.at(-1).i);
    else if (e.key === "Enter" || e.key === " ") {
      if (!e.repeat) paint(selected.i);
    } else return;
    e.preventDefault();
    setFocused(true);
  }
  return (
    <>
      <canvas
        ref={ref}
        className="catalog-board"
        role={paint ? "application" : "img"}
        tabIndex={paint ? 0 : undefined}
        aria-label={paint ? "点选面片录入颜色" : "魔方当前各面展开图"}
        aria-describedby={paint ? description : undefined}
        onPointerDown={() => setFocused(false)}
        onFocus={(e) => setFocused(e.currentTarget.matches(":focus-visible"))}
        onBlur={() => setFocused(false)}
        onClick={pointer}
        onKeyDown={keyboard}
      />
      {paint && (
        <p
          id={description}
          className="hint"
          aria-live={focused ? "polite" : "off"}
        >
          {focused && selected
            ? model.faceNames[selected.home] +
              " 面第 " +
              selected.index +
              " 片，当前颜色 " +
              model.faceNames[state[selected.i]] +
              "。"
            : "点按面片可涂色。"}
          键盘可用方向键选相邻片，回车或空格填色。
        </p>
      )}
    </>
  );
}
