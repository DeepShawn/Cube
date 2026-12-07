import React, { useState } from "react";
import { Select } from "../ui.jsx";
import { HEIGHT_FACES, HEIGHT_NAMES } from "./geometry.js";
import { MirrorCalibration, useDimensions } from "./mode.jsx";
const upper = { U: "B", R: "U", F: "U", D: "F", L: "U", B: "U" };
export function MirrorInput({ state, paint, pick, setPick }) {
  const values = useDimensions(),
    [focus, T] = useState("F");
  return (
    <div className="mirror-grid">
      <MirrorCalibration />
      <label className="face-picker mirror-picker">
        要填的厚度{" "}
        <Select
          aria-label="要填的厚度"
          value={pick}
          onValueChange={setPick}
          items={[...HEIGHT_FACES].map((f) => ({
            value: f,
            label:
              values[f] +
              " mm · " +
              HEIGHT_NAMES[f] +
              "中心 " +
              f +
              " · 已填 " +
              [...state].filter((v) => v === f).length,
          }))}
        />
      </label>
      <label className="face-picker">
        录入视图{" "}
        <Select
          aria-label="录入视图"
          value={focus}
          onValueChange={T}
          items={[
            { value: "", label: "六面展开图" },
            ...[...HEIGHT_FACES].map((f) => ({
              value: f,
              label: HEIGHT_NAMES[f] + "面 " + f + " · " + values[f] + " mm",
            })),
          ]}
        />
      </label>
      {focus && (
        <p className="hint">
          让 {values[focus]} mm 中心正对自己，让 {values[upper[focus]]} mm
          中心在它上方，再从左到右录入九块。
        </p>
      )}
      <div className={focus ? "net focused-net" : "net"}>
        {[...HEIGHT_FACES].map((f, k) =>
          !focus || f === focus ? (
            <fieldset key={f} className={"net-face face-" + f}>
              <legend>
                {f} · {values[f]} mm
              </legend>
              <div>
                {Array.from({ length: 9 }, (_, i) => {
                  const n = k * 9 + i,
                    v = values[state[n]];
                  return (
                    <button
                      type="button"
                      key={n}
                      disabled={i === 4}
                      aria-label={
                        f +
                        " 面第 " +
                        (i + 1) +
                        " 格，" +
                        v +
                        " 毫米" +
                        (i === 4 ? "，固定中心" : "")
                      }
                      onClick={() => paint(n, pick)}
                    >
                      {v}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ) : null,
        )}
      </div>
    </div>
  );
}
export function thicknessError(s) {
  return s
    ?.replace(/颜色组合/g, "厚度组合")
    .replace(/每种颜色/g, "每种厚度")
    .replace(/中心配色/g, "中心厚度")
    .replace(/全部填色/g, "全部录入厚度")
    .replace(/颜色/g, "厚度");
}
