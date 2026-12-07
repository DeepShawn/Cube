import React, { useEffect, useMemo, useRef, useState } from "react";
import { SOLVED, applyMoves, validate } from "./cube.js";
import { solveBetween } from "./solve.js";
import { CubeView } from "./CubeView.jsx";
import {
  Button,
  GlassCard,
  Select,
  Segments,
  FACE_COLORS,
  FACE_NAMES,
} from "./ui.jsx";

import { useMirrorMode } from "./mirror/mode.jsx";
import { MirrorInput, thicknessError } from "./mirror/Editor.jsx";
const FACES = "URFDLB";
const checker = applyMoves(SOLVED, ["U2", "D2", "F2", "B2", "L2", "R2"]);
const HOLD = {
  U: "将白中心朝向自己，蓝中心在上方。",
  R: "将红中心朝向自己，白中心在上方。",
  F: "将绿中心朝向自己，白中心在上方。",
  D: "将黄中心朝向自己，绿中心在上方。",
  L: "将橙中心朝向自己，白中心在上方。",
  B: "将蓝中心朝向自己，白中心在上方。",
};
function FaceEditor({ state, paint, color }) {
  const [focus, setFocus] = useState("");
  return (
    <div className="net-scroll">
      <label className="face-picker">
        录入视图{" "}
        <Select
          aria-label="录入视图"
          value={focus}
          onValueChange={setFocus}
          items={[
            { value: "", label: "六面展开图" },
            ...[...FACES].map((f) => ({
              value: f,
              label: FACE_NAMES[f] + "面放大",
            })),
          ]}
        />
      </label>
      {focus && <p className="hint">{HOLD[focus]}按实物从左到右填入九格。</p>}
      <div className={focus ? "net focused-net" : "net"}>
        {[...FACES].map((face, fi) =>
          focus && focus !== face ? null : (
            <fieldset key={face} className={"net-face face-" + face}>
              <legend>{FACE_NAMES[face]}</legend>
              <div>
                {Array.from({ length: 9 }, (_, i) => {
                  const index = fi * 9 + i,
                    value = state[index];
                  return (
                    <button
                      key={i}
                      style={{ background: FACE_COLORS[value] }}
                      disabled={i === 4}
                      aria-label={
                        face +
                        " 面第 " +
                        (i + 1) +
                        " 格，" +
                        FACE_NAMES[value]?.split(" · ")[1] +
                        (i === 4 ? "，固定中心" : "")
                      }
                      onClick={() => paint(index, color)}
                    >
                      {i === 4 ? face : <span>{value}</span>}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ),
        )}
      </div>
    </div>
  );
}
export default function Solver({ practiceState, onPractice }) {
  const mirror = useMirrorMode();
  const [a, setA] = useState(practiceState);
  const [b, setB] = useState(SOLVED);
  const [side, setSide] = useState("A");
  const [color, setColor] = useState("U");
  const [result, setResult] = useState(null);
  const [step, setStep] = useState(0);
  const [play, setPlay] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = side === "A" ? a : b;
  const job = useRef(null);
  const setCurrent = side === "A" ? setA : setB;
  const preview = useMemo(
    () =>
      result ? applyMoves(result.start, result.moves.slice(0, step)) : current,
    [result, step, current],
  );
  useEffect(
    () => () => {
      job.current?.abort();
    },
    [],
  );
  useEffect(() => {
    if (!play || !result) return;
    if (step === result.moves.length) {
      setPlay(false);
      return;
    }
    const timer = setTimeout(() => setStep((s) => s + 1), 750);
    return () => clearTimeout(timer);
  }, [play, step, result]);
  function edit(state) {
    job.current?.abort();
    job.current = null;
    setBusy(false);
    setPlay(false);
    setResult(null);
    setError("");
    setCurrent(state);
  }
  async function run() {
    const badA = validate(a),
      badB = validate(b);
    setError("");
    setPlay(false);
    if (badA || badB) {
      setError(
        (badA ? "起点 A：" : "目标 B：") +
          (mirror ? thicknessError(badA || badB) : badA || badB),
      );
      setResult(null);
      return;
    }
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    try {
      const moves = await solveBetween(a, b, { signal: controller.signal });
      if (job.current === controller) {
        setStep(0);
        setResult({ start: a, moves });
      }
    } catch (err) {
      if (job.current === controller && err.name !== "AbortError")
        setError(err.message);
    } finally {
      if (job.current === controller) {
        setBusy(false);
        job.current = null;
      }
    }
  }
  function go(next) {
    setPlay(false);
    setStep(next);
  }
  return (
    <div className="work-grid solver-grid">
      <GlassCard className="panel editor">
        <div className="section-top">
          <h2>{mirror ? "按厚度录入六面" : "录入六面"}</h2>
          <Segments
            aria-label="选择录入局面"
            value={side}
            onValueChange={setSide}
            options={[
              { value: "A", label: "起点 A" },
              { value: "B", label: "目标 B" },
            ]}
          />
        </div>
        <p className="hint">
          {mirror
            ? "量每一块在当前面法线方向的厚度。选与该尺寸相同的中心，再点格子；示例厚度可按实物校准。"
            : "白面朝上、绿面朝前。按照展开图选色填格，中心字母标明面向。"}
        </p>
        {mirror ? (
          <MirrorInput
            state={current}
            pick={color}
            setPick={setColor}
            paint={(n, value) =>
              edit(current.slice(0, n) + value + current.slice(n + 1))
            }
          />
        ) : (
          <>
            <Segments
              className="color-palette"
              aria-label="选择贴纸颜色"
              value={color}
              onValueChange={setColor}
              options={[...FACES].map((f) => ({
                value: f,
                label: (
                  <span className="color-label">
                    <i style={{ background: FACE_COLORS[f] }} />
                    {FACE_NAMES[f].slice(-1)}
                    <small>{[...current].filter((x) => x === f).length}</small>
                  </span>
                ),
              }))}
            />
            <FaceEditor
              state={current}
              color={color}
              paint={(n, value) =>
                edit(current.slice(0, n) + value + current.slice(n + 1))
              }
            />
          </>
        )}
        <div className="inline-controls">
          <Button onClick={() => edit(SOLVED)}>填为复原态</Button>
          <Button onClick={() => edit(practiceState)}>载入练习局面</Button>
          {side === "B" && (
            <>
              <Button onClick={() => edit(a)}>复制起点 A</Button>
              <Button onClick={() => edit(checker)}>
                {mirror ? "错层目标" : "棋盘格目标"}
              </Button>
            </>
          )}
        </div>
        <p className="hint">
          {mirror
            ? "保留复原目标可恢复成方形。切到「目标 B」可按厚度录入另一种可达的错层形状。"
            : "还原实物时保留默认目标。想拼图案时，切到「目标 B」填入想要的六面。"}
        </p>
        <div className="inline-controls">
          <Button className="primary" disabled={busy} onClick={run}>
            {busy ? "计算中…" : "计算 A → B"}
          </Button>
          {busy && (
            <Button
              onClick={() => {
                job.current?.abort();
                setBusy(false);
                job.current = null;
              }}
            >
              取消计算
            </Button>
          )}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </GlassCard>
      <GlassCard className="panel solution">
        <div className="section-top">
          <h2>
            {result ? "解法回放" : side === "A" ? "起点预览" : "目标预览"}
          </h2>
          {result && (
            <span className="mono">
              {step} / {result.moves.length}
            </span>
          )}
        </div>
        <CubeView
          state={preview}
          highlight={result && step ? result.moves[step - 1] : undefined}
        />
        {result && (
          <>
            <p aria-live="polite">
              {!result.moves.length
                ? "起点与目标完全一致，零步完成。"
                : step === result.moves.length
                  ? "已到达目标 B。"
                  : step
                    ? "当前动作 " + result.moves[step - 1]
                    : mirror
                      ? "从 A 开始，保持标定的 U、F 朝向。"
                      : "从 A 开始，白上绿前。"}
            </p>
            <div className="moves">
              {result.moves.map((m, i) => (
                <Button
                  key={i}
                  aria-current={step === i + 1 ? "step" : undefined}
                  onClick={() => go(i + 1)}
                >
                  {m}
                </Button>
              ))}
            </div>
            <div className="inline-controls">
              <Button disabled={!step} onClick={() => go(step - 1)}>
                上一步
              </Button>
              <Button
                disabled={!result.moves.length}
                onClick={() => {
                  if (step === result.moves.length) setStep(0);
                  setPlay(!play);
                }}
              >
                {play ? "暂停" : "播放"}
              </Button>
              <Button
                disabled={step === result.moves.length}
                onClick={() => go(step + 1)}
              >
                下一步
              </Button>
              <Button onClick={() => onPractice(preview)}>接手练习</Button>
            </div>
          </>
        )}
      </GlassCard>
    </div>
  );
}
