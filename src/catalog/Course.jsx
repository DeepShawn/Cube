import React, { useEffect, useMemo, useState } from "react";
import { Button, Card, Select } from "../ui.jsx";
import PuzzleScene from "../motion/PuzzleScene.jsx";
import { useReplayTurn } from "../motion/useTurnAnimation.js";
import { buildCatalogCourses, diagnoseCatalogState } from "./courses.js";
import { applyAll, inverse, notation } from "./engine.js";
export default function CatalogCourse({
  model,
  row,
  state,
  onPractice,
  onSolve,
}) {
  const courses = useMemo(() => buildCatalogCourses(model, row), [model, row]);
  const diagnostic = useMemo(
    () => diagnoseCatalogState(model, state),
    [model, state],
  );
  const [i, I] = useState(0),
    [step, S] = useState(0),
    [playing, P] = useState(false),
    [pace, V] = useState("800");
  const course = courses[i],
    { moves } = course,
    end = step === moves.length;
  const frame = useMemo(
    () => applyAll(model, course.start, moves.slice(0, step)),
    [model, course, moves, step],
  );
  const transition = useReplayTurn(step, moves, frame, ([name,power]) => [name,-power]);
  useEffect(() => {
    if (!playing || end) return;
    const t = setTimeout(() => {
      S(step + 1);
      if (step + 1 === moves.length) P(false);
    }, Number(pace));
    return () => clearTimeout(t);
  }, [step, playing, end, pace, moves]);
  function seek(n) {
    P(false);
    S(n);
  }
  function change(n) {
    I(n);
    seek(0);
  }
  return (
    <div className="work-grid">
      <Card className="panel">
        <h2>{row.name} · 分步教学</h2>
        <label className="face-picker">
          选择课程{" "}
          <Select
            aria-label="选择课程"
            value={String(i)}
            onValueChange={(v) => change(+v)}
            items={courses.map((l, k) => ({
              value: String(k),
              label: k + 1 + " · " + l.title,
            }))}
          />
        </label>
        <h3>{course.title}</h3>
        <dl>
          <dt>如何识别</dt>
          <dd>{course.recognize}</dd>
          <dt>持方与操作</dt>
          <dd>{course.method}</dd>
          <dt>完成判据</dt>
          <dd>{course.check}</dd>
        </dl>
        <div className="scramble">
          <strong>当前练习局面</strong>
          <p>{diagnostic.text}</p>
          <div className="inline-controls">
            <Button onClick={() => change(diagnostic.course)}>
              查看对应练习
            </Button>
            <Button onClick={onSolve}>求当前局面的还原步骤</Button>
          </div>
        </div>
      </Card>
      <Card className="panel">
        <h2>公式演示</h2>
        <PuzzleScene scene={model.scene} title={row.name} state={frame} palette={model.palette} transition={transition} />
        <p className="catalog-progress mono" aria-live="polite">
          {step} / {moves.length} 步 ·{" "}
          {end ? "已复原" : "下一步 " + notation(moves[step])}
        </p>
        <code>{moves.map(notation).join(" ")}</code>
        <div className="inline-controls">
          <Button disabled={!step} onClick={() => seek(step - 1)}>
            上一步
          </Button>
          <Button
            onClick={() => {
              if (end) S(0);
              P(!playing);
            }}
          >
            {playing ? "暂停" : end ? "重播" : "播放"}
          </Button>
          <Button disabled={end} onClick={() => seek(step + 1)}>
            下一步
          </Button>
          <Select
            aria-label="播放速度"
            value={pace}
            onValueChange={V}
            items={[
              { value: "1400", label: "慢速" },
              { value: "800", label: "标准" },
              { value: "350", label: "快速" },
            ]}
          />
        </div>
        <div className="inline-controls">
          <Button onClick={() => onPractice(inverse(moves))}>
            从例题起点跟练
          </Button>
          <Button
            onClick={() =>
              onPractice([...inverse(moves), ...moves.slice(0, step)])
            }
          >
            接手当前步骤
          </Button>
        </div>
      </Card>
    </div>
  );
}
