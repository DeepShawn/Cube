import React, { useState } from "react";
import { Button, Select, Switch } from "../ui.jsx";
import { PIN_NAMES, clockTurnDeltas, clockWheel, flipPins } from "./clock-rules.js";
import { useTurnAnimation } from "../motion/useTurnAnimation.js";
const pinLabels = { UL: "左上", UR: "右上", DL: "左下", DR: "右下" };
const hours = Array.from({ length: 12 }, (_, i) => i);
const dials = Array.from({ length: 9 }, (_, i) => i);
const hourLabel = (n) => String(n || 12);
export function ClockBoard({ state, onCell, transition }) {
  const frame = useTurnAnimation(transition);
  const flipping = frame?.move === "y2";
  const base = flipping && frame.progress >= .5 ? frame.to : frame?.from ?? state;
  const delta = frame && !flipping ? clockTurnDeltas(frame.move) : null;
  return (
    <div className="special-diagrams clock-faces">
      {[0, 1].map((side) => (
        <figure key={side}>
          <figcaption>{side ? "背面" : "正面"}</figcaption>
          <svg style={flipping ? {transform: `scaleX(${Math.abs(Math.cos(Math.PI * frame.progress))})`} : undefined}
            role={onCell ? "group" : "img"}
            aria-label={side ? "背面九个表盘" : "正面九个表盘"}
            viewBox="0 0 240 238"
          >
            <rect
              x="5"
              y="4"
              width="230"
              height="230"
              rx="26"
              fill={side ? "#344c57" : "#154d49"}
            />
            {dials.map((i) => {
              const index = side * 9 + i,
                n = state[index],
                cx = 47 + (i % 3) * 73,
                cy = 45 + Math.floor(i / 3) * 73;
              const action = () => onCell?.(index);
              return (
                <g
                  key={i}
                  transform={"translate(" + cx + " " + cy + ")"}
                  tabIndex={onCell ? 0 : undefined}
                  role={onCell ? "button" : undefined}
                  aria-label={
                    (side ? "背" : "正") +
                    "面第" +
                    (i + 1) +
                    "格，" +
                    hourLabel(n) +
                    "点"
                  }
                  onClick={action}
                  onKeyDown={(e) => {
                    if (onCell && ["Enter", " "].includes(e.key)) {
                      e.preventDefault();
                      action();
                    }
                  }}
                >
                  <circle
                    r="32"
                    fill={side ? "#f4f4e9" : "#f6f2d9"}
                    stroke="#122f31"
                    strokeWidth="2"
                  />
                  {hours.map((h) => (
                    <path
                      key={h}
                      transform={"rotate(" + h * 30 + ")"}
                      d={h % 3 === 0 ? "M0 -28v5" : "M0 -28v2"}
                      stroke="#516058"
                      strokeWidth={h % 3 === 0 ? 2 : 1}
                    />
                  ))}
                  <path
                    d="M-2 4 L-2 -15 L0 -23 L2 -15 L2 4 Z"
                    transform={"rotate(" + 30 * (base[index] + (delta ? delta[index] * frame.progress : 0)) + ")"}
                    fill={side ? "#394a65" : "#b14b39"}
                  />
                  <circle r="3" fill="#213e3d" />
                </g>
              );
            })}
          </svg>
        </figure>
      ))}
    </div>
  );
}
export function ClockControls({ move }) {
  const [pins, setPins] = useState(["UL"]),
    [amount, setAmount] = useState("1");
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
