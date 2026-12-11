import React, { useEffect, useMemo, useState } from "react";
import { CubeView } from "./CubeView.jsx";
import { Button, Select, Card } from "./ui.jsx";
import { buildFrames, LESSONS } from "./lessons.js";

import { useMirrorMode, useDimensions } from "./mirror/mode.jsx";
import { MIRROR_LESSONS } from "./mirror/lessons.js";
import { HEIGHT_NAMES } from "./mirror/geometry.js";
import { invert } from "./cube.js";
import { useReplayTurn } from "./motion/useTurnAnimation.js";
const faceNames = {
  U: "上面（白中心）",
  D: "下面（黄中心）",
  F: "前面（绿中心）",
  B: "后面（蓝中心）",
  R: "右面（红中心）",
  L: "左面（橙中心）",
};

function describeMove(move, mirror, values) {
  const amount = move.endsWith("2")
    ? "转半圈"
    : move.endsWith("'")
      ? "逆时针转 90°"
      : "顺时针转 90°";
  return (
    "正对" +
    (mirror
      ? HEIGHT_NAMES[move[0]] + "面（" + values[move[0]] + " mm 中心）"
      : faceNames[move[0]]) +
    "，" +
    amount
  );
}

function LessonPlayer({ drill, onPractice }) {
  const mirror = useMirrorMode(),
    values = useDimensions();
  const frames = useMemo(() => buildFrames(drill), [drill]);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [delay, setDelay] = useState(950);
  const lastStep = drill.moves.length;
  const atEnd = step === lastStep;
  const transition = useReplayTurn(step, drill.moves, frames[step], move=>invert([move])[0]);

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
      <CubeView state={frames[step]} highlight={drill.moves[step] || ""} transition={transition} />
      <p className="lesson-progress" aria-live="polite">
        已完成 {step} / {lastStep} 步　
        {atEnd
          ? drill.completion
          : "下一步 " +
            drill.moves[step] +
            " · " +
            describeMove(drill.moves[step], mirror, values)}
      </p>
      <div className="lesson-steps" aria-label="选择演示进度">
        <Button
          type="button"
          className="lesson-move"
          aria-current={step === 0 ? "step" : undefined}
          onClick={() => seek(0)}
        >
          起点
        </Button>
        {drill.moves.map((move, i) => (
          <Button
            type="button"
            key={i}
            className="lesson-move"
            aria-label={"跳至第 " + (i + 1) + " 步完成后，" + move}
            aria-current={step === i + 1 ? "step" : undefined}
            onClick={() => seek(i + 1)}
          >
            {move}
          </Button>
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
          <Select
            aria-label="演示速度"
            value={String(delay)}
            onValueChange={(v) => setDelay(Number(v))}
            items={[
              { value: "1700", label: "慢速" },
              { value: "950", label: "标准" },
              { value: "450", label: "快速" },
            ]}
          />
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
          <Select
            aria-label="选择练习局面"
            value={String(caseIndex)}
            onValueChange={(v) => chooseCase(Number(v))}
            items={lesson.drills.map((drill, i) => ({
              value: String(i),
              label: drill.title,
            }))}
          />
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
  const mirror = useMirrorMode(),
    values = useDimensions();
  const lessons = mirror ? MIRROR_LESSONS : LESSONS;
  const lesson = lessons[index];
  const [showNotation, setShowNotation] = useState(false);
  return (
    <section
      className="lessons"
      aria-label={mirror ? "镜面魔方按形教学" : "三阶魔方入门教程"}
    >
      <h2>{mirror ? "镜面魔方 · 按形七步还原" : "三阶七步入门"}</h2>
      <p>
        {mirror
          ? "U 中心 " +
            values.U +
            " mm 朝上，F 中心 " +
            values.F +
            " mm 朝前。银面之间的厚度差就是识别块位的依据；依次练习七个阶段，逐步消除台阶。"
          : "演示开始时白面朝上、绿面朝前、红面朝右。七段主线首尾相接；遇到不同局面时，可在对应课程里切换案例。"}
      </p>
      <div className="lesson-layout">
        <Card
          role="navigation"
          className="lesson-nav"
          aria-label="选择教程章节"
        >
          {lessons.map((item, i) => (
            <Button
              type="button"
              key={item.title}
              className="lesson-tab"
              aria-current={i === index ? "step" : undefined}
              onClick={() => setIndex(i)}
            >
              <span className="lesson-number">
                {String(i + 1).padStart(2, "0")}
              </span>{" "}
              {item.title}
            </Button>
          ))}
        </Card>
        <Card role="article" className="lesson-content">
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
          <div className="lesson-notation">
            <Button
              aria-expanded={showNotation}
              onClick={() => setShowNotation(!showNotation)}
            >
              怎么看公式？
            </Button>
            {showNotation && (
              <p>
                U 上、D 下、F 前、B 后、R 右、L
                左。正对要转的那一面看，单个字母表示顺时针 90°，带 ′ 表示逆时针
                90°，带 2 表示转
                180°。按从左到右的顺序做。持方指整颗魔方在手里的朝向；转 U
                只转顶层。
              </p>
            )}
          </div>
          <LessonCases key={index} lesson={lesson} onPractice={onPractice} />
          {index < lessons.length - 1 && (
            <Button onClick={() => setIndex(index + 1)}>
              下一课 · {lessons[index + 1].title}
            </Button>
          )}
        </Card>
      </div>
    </section>
  );
}
