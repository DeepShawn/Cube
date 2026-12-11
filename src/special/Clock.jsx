import React, { useState } from "react";
import { Button, Select, Switch } from "../ui.jsx";
import { PIN_NAMES, clockWheel, flipPins } from "./clock-rules.js";
const pinLabels = { UL: "左上", UR: "右上", DL: "左下", DR: "右下" };
const hours = Array.from({ length: 12 }, (_, i) => i);
const hourLabel = (n) => String(n || 12);
export function ClockControls({ move, pins, setPins }) {
  const [amount, setAmount] = useState("1");
  return (
    <>
      <p className="hint">
        顶起当前面的针，再拨动任一角轮。按下的针从背面联动。
      </p>
      <div className="clock-pins">
        {PIN_NAMES.map((k) => (
          <label key={k}>
            <Switch
              checked={pins.includes(k)}
              aria-label={pinLabels[k] + "针"}
              onCheckedChange={(on) =>
                setPins(on ? [...pins, k] : pins.filter((p) => p !== k))
              }
            />
            {pinLabels[k]}针
          </label>
        ))}
      </div>
      <label className="face-picker">
        拨动格数{" "}
        <Select
          aria-label="拨动格数"
          value={amount}
          onValueChange={setAmount}
          items={[1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6].map((x) => ({
            value: String(x),
            label: (x > 0 ? "顺时针 " : "逆时针 ") + Math.abs(x) + " 格",
          }))}
        />
      </label>
      <div className="inline-controls">
        {PIN_NAMES.map((k) => (
          <Button key={k} onClick={() => move(clockWheel(pins, k, +amount))}>
            {pinLabels[k]}轮
          </Button>
        ))}
        <Button
          onClick={() => {
            move(["y2"]);
            setPins(flipPins(pins));
          }}
        >
          翻面 y2
        </Button>
      </div>
    </>
  );
}
export function ClockPicker({ value, onChange }) {
  return (
    <label className="face-picker">
      选择整点{" "}
      <Select
        aria-label="选择整点"
        value={String(value)}
        onValueChange={(n) => onChange(+n)}
        items={hours.map((n) => ({
          value: String(n),
          label: hourLabel(n) + " 点",
        }))}
      />
    </label>
  );
}
