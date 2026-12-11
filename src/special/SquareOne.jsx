import React, { useState } from "react";
import { Button, Select, Switch } from "../ui.jsx";
import { canSlash, squareTurn, PIECES } from "./square-rules.js";
import { useTurnAnimation } from "../motion/useTurnAnimation.js";
const sides = ["#3588b1", "#c9574b", "#3d9f83", "#ec9a4d"];
const names = ["蓝", "红", "绿", "橙"];
const slots = Array.from({ length: 12 }, (_, i) => i);
const amounts = Array.from({ length: 12 }, (_, i) => i - 5).map((i) => ({
  value: String(i),
  label: (i > 0 ? "+" : "") + i,
}));
const point = (t, r) => {
  const a = ((t * 30 + 90) * Math.PI) / 180;
  return [112 + Math.cos(a) * r, 112 + Math.sin(a) * r];
};
const points = (...ps) => ps.map((p) => p.join(",")).join(" ");
function sideIndices(piece) {
  const j = piece % 4,
    index = piece % 8 >= 4 ? (3 - j + 4) % 4 : j;
  return piece < 8
    ? [piece < 4 ? (index + 3) % 4 : (index + 1) % 4, index]
    : [index];
}
const pieceLabel = (p) =>
  PIECES[p] +
  " · " +
  (p % 8 < 4 ? "白" : "黄") +
  sideIndices(p)
    .map((i) => names[i])
    .join("") +
  (p < 8 ? "角" : "棱");
function sectors(row) {
  const start = row.findIndex((p, i) => p !== row[(i + 11) % 12]);
  let out = [],
    done = 0;
  for (let n = 0; n < 12 && done < 12; n++) {
    const index = (Math.max(0, start) + done) % 12,
      p = row[index];
    let width = 1;
    while (done + width < 12 && row[(index + width) % 12] === p) width++;
    out.push({ index, p, width });
    done += width;
  }
  return out;
}
export function SquareBoard({ state, onCell, transition }) {
  const frame = useTurnAnimation(transition);
  const slash = frame?.move === "/";
  const base = slash && frame.progress >= .5 ? frame.to : frame?.from ?? state;
  const amounts = frame && !slash ? frame.move.slice(1,-1).split(',').map(Number) : [0,0];
  const width = slash ? Math.abs(Math.cos(Math.PI * frame.progress)) : 1;
  return (
    <>
      <div className="special-diagrams square-faces">
        {base.rings.map((row, k) => (
          <figure key={k}>
            <figcaption>{k ? "下层 · 从底面看" : "上层 · 从顶面看"}</figcaption>
            <svg
              viewBox="0 0 224 224"
              role={onCell ? "group" : "img"}
              aria-label={k ? "下层轮廓" : "上层轮廓"}
            >
              <g transform={"rotate(" + 30 * amounts[k] * (frame?.progress ?? 0) + " 112 112)"}>
              {sectors(row).map(({ index: i, p, width: w }) => {
                const r = 74,
                  corner = p < 8 && w === 2,
                  left = point(i, r),
                  right = point(i + w, r),
                  outer = point(
                    i + w / 2,
                    corner ? 101 : r * Math.cos(Math.PI / 12),
                  ),
                  center = [112, 112],
                  tip = point(i + w / 2, 48),
                  colors = sideIndices(p);
                const border = (a, b, color) => (
                  <polygon
                    points={points(
                      a,
                      b,
                      b.map((v) => 112 + (v - 112) * 0.86),
                      a.map((v) => 112 + (v - 112) * 0.86),
                    )}
                    fill={sides[color]}
                  />
                );
                return (
                  <g key={i} transform={slash && (k === 0 ? i >= 6 : i < 6) ? `translate(112 0) scale(${width} 1) translate(-112 0)` : undefined}>
                    <polygon
                      points={points(center, left, outer, right)}
                      fill={p % 8 < 4 ? "#f1eee0" : "#eac65c"}
                      stroke="#33423e"
                      strokeWidth="2"
                    />
                    {corner ? (
                      <>
                        {border(left, outer, colors[0])}
                        {border(outer, right, colors[1])}
                      </>
                    ) : (
                      border(left, right, colors[0])
                    )}
                    <text
                      x={tip[0]}
                      y={tip[1]}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill="#273a32"
                      fontFamily="monospace"
                      fontSize="12"
                    >
                      {PIECES[p]}
                    </text>
                  </g>
                );
              })}
              </g>
              <path
                d="M112 11v202"
                stroke="#466c65"
                strokeWidth="1"
                strokeDasharray="3 4"
              />
              <circle cx="112" cy="112" r="3" fill="#46584f" />
              {onCell &&
                slots.map((i) => {
                  const act = () => onCell(k * 12 + i);
                  return (
                    <polygon
                      key={i}
                      role="button"
                      tabIndex={0}
                      aria-label={
                        (k ? "下层" : "上层") +
                        (i + 1) +
                        " 扇区 " +
                        PIECES[row[i]]
                      }
                      points={points(
                        [112, 112],
                        point(i, 78),
                        point(i + 1, 78),
                      )}
                      fill="transparent"
                      onClick={act}
                      onKeyDown={(e) => {
                        if ([" ", "Enter"].includes(e.key)) {
                          e.preventDefault();
                          act();
                        }
                      }}
                    />
                  );
                })}
            </svg>
          </figure>
        ))}
      </div>
      <p className="square-waist">
        腰层 <span className={base.middle ? "waist-flipped" : ""} style={slash ? {transform:`scaleX(${width})`} : undefined} />
        {state.middle ? "翻转" : "齐平"}
      </p>
    </>
  );
}
export function SquareControls({ state, move }) {
  const [u, U] = useState("0"),
    [d, D] = useState("0");
  return (
    <>
      <div className="inline-controls">
        {[
          ["上层", u, U],
          ["下层", d, D],
        ].map(([title, v, set]) => (
          <label key={title}>
            {title}{" "}
            <Select
              aria-label={title + "步数"}
              items={amounts}
              value={v}
              onValueChange={set}
            />
          </label>
        ))}
        <Button
          disabled={u === "0" && d === "0"}
          onClick={() => move([squareTurn(+u, +d)])}
        >
          转动两层
        </Button>
        <Button disabled={!canSlash(state)} onClick={() => move(["/"])}>
          切片 /
        </Button>
      </div>
      <p className="hint">
        {canSlash(state)
          ? "两层的虚线都沿块缝，可以切片。"
          : "虚线正穿过角块，请先错开上下层。"}
      </p>
    </>
  );
}
export function SquarePicker({ state, value, onChange, onEdit }) {
  return (
    <div className="inline-controls">
      <label>
        选择实体块{" "}
        <Select
          aria-label="选择实体块"
          value={String(value)}
          onValueChange={(v) => onChange(+v)}
          items={Array.from(PIECES, (_, p) => ({
            value: String(p),
            label: pieceLabel(p),
          }))}
        />
      </label>
      <label className="timer-switch">
        <Switch
          aria-label="腰层翻转"
          checked={!!state.middle}
          onCheckedChange={(on) => onEdit({ ...state, middle: Number(on) })}
        />
        腰层翻转
      </label>
    </div>
  );
}
