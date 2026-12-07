import React, { useEffect, useMemo, useState } from "react";
import { CubeView } from "./CubeView.jsx";
import { Button } from "./ui.jsx";
import { buildFrames, LESSONS } from "./lessons.js";

const faceNames = {
  U: "上面（白中心）",
  D: "下面（黄中心）",
  F: "前面（绿中心）",
  B: "后面（蓝中心）",
  R: "右面（红中心）",
  L: "左面（橙中心）",
};

function describeMove(move) {
  const amount = move.endsWith("2")
    ? "转半圈"
    : move.endsWith("'")
      ? "逆时针转 90°"
      : "顺时针转 90°";
  return "正对" + faceNames[move[0]] + "，" + amount;
}

function LessonPlayer({ drill, onPractice }) {
  const frames = useMemo(() => buildFrames(drill), [drill]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [delay, setDelay] = useState(950);
  const lastStep = drill.moves.length;
  const atEnd = step === lastStep;

  useEffect(() => {
    if (!playing || atEnd) return;
    const timer = window.setTimeout(() => {
      const nextStep = step + 1;
      setStep(nextStep);
      if (nextStep === lastStep) setPlaying(false);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [atEnd, delay, lastStep, playing, step]);

  function seek(nextStep) {
    setPlaying(false);
    setStep(nextStep);
  }

  function togglePlay() {
    if (atEnd) setStep(0);
    setPlaying(!playing);
  }

  return (
    <div className="lesson-stage">
      <p>{drill.example}</p>
      <CubeView state={frames[step]} highlight={drill.moves[step] || ""} />
      <p className="lesson-progress" aria-live="polite">
        已完成 {step} / {lastStep} 步　
        {atEnd
          ? drill.completion
          : "下一步 " +
            drill.moves[step] +
            " · " +
            describeMove(drill.moves[step])}
      </p>
      <div className="lesson-steps" aria-label="选择演示进度">
        <button
          type="button"
          className="lesson-move"
          aria-current={step === 0 ? "step" : undefined}
          onClick={() => seek(0)}
        >
          起点
        </button>
        {drill.moves.map((move, i) => (
          <button
            type="button"
            key={i}
            className="lesson-move"
            aria-label={"跳至第 " + (i + 1) + " 步完成后，" + move}
            aria-current={step === i + 1 ? "step" : undefined}
            onClick={() => seek(i + 1)}
          >
            {move}
          </button>
        ))}
      </div>
      <div className="lesson-actions">
        <Button
          onClick={() => seek(Math.max(step - 1, 0))}
          disabled={step === 0}
        >
          上一步
        </Button>
        <Button onClick={togglePlay}>
          {playing ? "暂停" : atEnd ? "重播" : "播放"}
        </Button>
        <Button
          onClick={() => seek(Math.min(step + 1, lastStep))}
          disabled={atEnd}
        >
          下一步
        </Button>
        <label>
          速度{" "}
          <select
            value={delay}
            onChange={(e) => setDelay(Number(e.target.value))}
          >
            <option value={1700}>慢速</option>
            <option value={950}>标准</option>
            <option value={450}>快速</option>
          </select>
        </label>
      </div>
      <div className="lesson-actions">
        <Button onClick={() => onPractice(drill.start)}>从本例起点跟练</Button>
        {step > 0 && step < lastStep && (
          <Button onClick={() => onPractice(frames[step])}>
            从当前步骤接手
          </Button>
        )}
      </div>
    </div>
  );
}

function LessonCases({ lesson, onPractice }) {
  const [caseIndex, chooseCase] = useState(0);
  return (
    <div className="lesson-cases">
      <h3>公式演示</h3>
      {lesson.drills.length > 1 && (
        <label className="lesson-case-picker">
          选择练习局面
          <select
            value={caseIndex}
            onChange={(event) => chooseCase(Number(event.target.value))}
          >
            {lesson.drills.map((drill, i) => (
              <option key={drill.title} value={i}>
                {drill.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <LessonPlayer
        key={caseIndex}
        drill={lesson.drills[caseIndex]}
        onPractice={onPractice}
      />
    </div>
  );
}

export default function Lessons({ onPractice }) {
  const [index, setIndex] = useState(0);
  const lesson = LESSONS[index];
  return (
    <section className="lessons" aria-label="三阶魔方入门教程">
      <h2>三阶七步入门</h2>
      <p>
        演示开始时白面朝上、绿面朝前、红面朝右。七段主线首尾相接；遇到不同局面时，可在对应课程里切换案例。
      </p>
      <div className="lesson-layout">
        <nav className="lesson-nav" aria-label="选择教程章节">
          {LESSONS.map((item, i) => (
            <button
              type="button"
              key={item.title}
              className="lesson-tab"
              aria-current={i === index ? "step" : undefined}
              onClick={() => setIndex(i)}
            >
              <span>{String(i + 1).padStart(2, "0")}</span> {item.title}
            </button>
          ))}
        </nav>
        <article className="lesson-content">
          <h3>
            第 {index + 1} 课 · {lesson.title}
          </h3>
          <p className="lesson-hint">{lesson.goal}</p>
          <dl>
            <dt>识别与持方</dt>
            <dd>{lesson.hold}</dd>
            <dt>转动方法</dt>
            <dd>{lesson.method}</dd>
            <dt>检查与换位</dt>
            <dd>{lesson.next}</dd>
          </dl>
          <p className="lesson-alg">{lesson.formula}</p>
          <details className="lesson-notation">
            <summary>怎么看公式？</summary>
            <p>
              U 上、D 下、F 前、B 后、R 右、L
              左。正对要转的那一面看，单个字母表示顺时针 90°，带 ′ 表示逆时针
              90°，带 2 表示转
              180°。按从左到右的顺序做。持方指整颗魔方在手里的朝向；转 U
              只转顶层。
            </p>
          </details>
          <LessonCases key={index} lesson={lesson} onPractice={onPractice} />
          {index < LESSONS.length - 1 && (
            <Button onClick={() => setIndex(index + 1)}>
              下一课 · {LESSONS[index + 1].title}
            </Button>
          )}
        </article>
      </div>
    </section>
  );
}
