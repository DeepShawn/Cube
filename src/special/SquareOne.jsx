import React, { useState } from "react";
import { Button, Select, Switch } from "../ui.jsx";
import { canSlash, squareTurn, PIECES } from "./square-rules.js";
import { squareSideIndices } from "../motion/mechanisms.js";
const names=["蓝","红","绿","橙"];
const amounts=Array.from({length:12},(_,i)=>({value:String(i-5),label:i>5?`+${i-5}`:String(i-5)}));
const pieceLabel=p=>PIECES[p]+" · "+(p%8<4?"白":"黄")+squareSideIndices(p).map(i=>names[i]).join("")+(p<8?"角":"棱");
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
          ? "上下层的切线已对齐，可以切片。"
          : "切线穿过角块，请先调整上下层。"}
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
