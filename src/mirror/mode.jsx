import React, {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";
import { Button, Input } from "../ui.jsx";
import {
  MIRROR_DIMENSIONS,
  HEIGHT_FACES,
  HEIGHT_NAMES,
  calibrationError,
} from "./geometry.js";
import "./mirror.css";
export const MirrorMode = createContext(false);
export const useMirrorMode = () => useContext(MirrorMode);
const key = "cube.mirror.dimensions.v1";
let dimensions = MIRROR_DIMENSIONS;
try {
  const stored = JSON.parse(localStorage.getItem(key));
  if (stored && !calibrationError(stored)) dimensions = stored;
} catch {}
const listeners = new Set();
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
export const useDimensions = () =>
  useSyncExternalStore(
    subscribe,
    () => dimensions,
    () => MIRROR_DIMENSIONS,
  );
function store(value) {
  dimensions = value;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
  for (const notify of listeners) notify();
}
export function MirrorCalibration() {
  const current = useDimensions(),
    [open, O] = useState(false),
    [draft, D] = useState(current),
    [message, M] = useState("");
  function save() {
    const value = Object.fromEntries(
      Object.entries(draft).map(([k, v]) => [k, Number(v)]),
    );
    const err = calibrationError(value);
    if (err) {
      M(err);
      return;
    }
    store(value);
    M("已保存本机尺寸");
    O(false);
  }
  return (
    <div className="mirror-calibration">
      <Button
        aria-expanded={open}
        onClick={() => {
          D(current);
          M("");
          O(!open);
        }}
      >
        {open ? "收起校准" : "校准实物中心厚度"}
      </Button>
      {open && (
        <>
          <p className="hint">
            固定上、右、前、下、左、后六面。沿每面的法线，量中心块从银面到同方向第一道转层切缝的距离；再量两道平行切缝间中层的宽度。单位为毫米。
          </p>
          <div className="mirror-fields">
            {[...HEIGHT_FACES, "center"].map((f) => (
              <label key={f}>
                {f === "center" ? "中层宽度" : HEIGHT_NAMES[f] + "面 " + f}
                <Input
                  type="number"
                  step=".1"
                  min=".1"
                  max="500"
                  aria-label={
                    f === "center" ? "中层宽度毫米" : f + "中心厚度毫米"
                  }
                  value={String(draft[f])}
                  onValueChange={(v) => D({ ...draft, [f]: v })}
                />
              </label>
            ))}
          </div>
          <div className="inline-controls">
            <Button onClick={save}>应用尺寸</Button>
            <Button
              onClick={() => {
                D(MIRROR_DIMENSIONS);
                M("");
              }}
            >
              填入示例尺寸
            </Button>
          </div>
        </>
      )}
      {message && (
        <p className="hint" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
