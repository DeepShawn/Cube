import React, { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, Segments, Select, Slider } from "../ui.jsx";
import { ClockBoard, ClockControls, ClockPicker } from "./Clock.jsx";
import { SquareBoard, SquareControls, SquarePicker } from "./SquareOne.jsx";
import {
  clockSolved,
  clockMove,
  editClockDial,
  solveClock,
  validateClock,
} from "./clock-rules.js";
import {
  squareSolved,
  squareMove,
  inverseSquare,
  squareEqual,
  solveSquare,
  validateSquare,
} from "./square-rules.js";
import { specialScramble, inverseClock, SPECIAL_LESSONS } from "./rules.js";
import { useReplayTurn } from "../motion/useTurnAnimation.js";
const specs = {
  clock: {
    solved: clockSolved,
    move: clockMove,
    solve: solveClock,
    error: validateClock,
    eq: (a, b) => a.every((n, i) => n === b[i]),
    inverse: inverseClock,
    Board: ClockBoard,
    Controls: ClockControls,
    Picker: ClockPicker,
  },
  sq1: {
    solved: squareSolved,
    move: squareMove,
    solve: solveSquare,
    error: validateSquare,
    eq: squareEqual,
    inverse: inverseSquare,
    Board: SquareBoard,
    Controls: SquareControls,
    Picker: SquarePicker,
  },
};
function practiceBoard(id) {
  const spec = specs[id],
    scramble = specialScramble(id),
    start = scramble.reduce(spec.move, spec.solved());
  return { history: [start], actions: [], offset: 0, scramble, ranked: true };
}
function turnSequence(spec, state, moves) {
  return moves.map(move => {
    const from = state;
    state = spec.move(state, move);
    return {from, to:state, move, duration:move==='y2'||move==='/' ? 310 : 230};
  });
}
function Review({ spec, origin, moves, onPractice }) {
  const [n, setN] = useState(0),
    [run, setRun] = useState(false),
    [delay, setDelay] = useState("750");
  const frames = useMemo(() => {
    const list = [origin];
    for (const m of moves) list.push(spec.move(list.at(-1), m));
    return list;
  }, [origin, moves, spec]);
  const end = n === moves.length;
  const transition = useReplayTurn(n, moves, frames[n], move => spec.inverse([move])[0]);
  useEffect(() => {
    if (!run || end) return;
    const timer = setTimeout(() => {
      setN(n + 1);
      if (n + 1 === moves.length) setRun(false);
    }, Number(delay));
    return () => clearTimeout(timer);
  }, [n, run, end, delay, moves]);
  const go = (x) => {
    setRun(false);
    setN(x);
  };
  return (
    <>
      <spec.Board state={frames[n]} transition={transition} />
      <p className="lesson-progress" aria-live="polite">
        {n} / {moves.length} 步 · {end ? "已到达目标" : "下一步 " + moves[n]}
      </p>
      {moves.length > 0 && (
        <Slider
          aria-label="演示进度"
          min={0}
          max={moves.length}
          step={1}
          value={n}
          onValueChange={go}
        />
      )}
      <div className="inline-controls">
        <Button disabled={!n} onClick={() => go(n - 1)}>
          上一步
        </Button>
        <Button
          disabled={!moves.length}
          onClick={() => {
            if (end) setN(0);
            setRun(!run);
          }}
        >
          {run ? "暂停" : end ? "重播" : "播放"}
        </Button>
        <Button disabled={end} onClick={() => go(n + 1)}>
          下一步
        </Button>
        <Select
          aria-label="播放速度"
          value={delay}
          onValueChange={setDelay}
          items={[
            { value: "1350", label: "慢速" },
            { value: "750", label: "标准" },
            { value: "320", label: "快速" },
          ]}
        />
        <Button onClick={() => onPractice(frames[n])}>接手练习</Button>
      </div>
      {moves.length > 0 && (
        <div className="scramble">
          <strong>完整公式</strong>
          <code>{moves.join(" ")}</code>
        </div>
      )}
    </>
  );
}
function Tutorial({ id, spec, onPractice }) {
  const lessons = SPECIAL_LESSONS[id],
    [index, setIndex] = useState("0"),
    item = lessons[+index];
  const start = useMemo(
    () => spec.inverse(item.moves).reduce(spec.move, spec.solved()),
    [spec, item],
  );
  return (
    <div className="work-grid">
      <Card className="panel">
        <div className="section-top">
          <h2>机构与转法</h2>
        </div>
        <label className="face-picker">
          选择课程{" "}
          <Select
            aria-label="选择课程"
            value={index}
            onValueChange={setIndex}
            items={lessons.map((l, i) => ({
              value: String(i),
              label: i + 1 + " · " + l.title,
            }))}
          />
        </label>
        <h3>{item.title}</h3>
        <p>{item.body}</p>
        <p className="hint">{item.goal}</p>
        <Button onClick={() => onPractice(start)}>从例题起点跟练</Button>
      </Card>
      <Card className="panel">
        <h2>公式演示</h2>
        <Review
          key={index}
          spec={spec}
          origin={start}
          moves={item.moves}
          onPractice={onPractice}
        />
      </Card>
    </div>
  );
}
function Editor({ id, spec, current, onPractice }) {
  const [a, A] = useState(current),
    [b, B] = useState(spec.solved),
    [side, setSide] = useState("A"),
    [pick, setPick] = useState(0),
    [result, setResult] = useState(null),
    [error, setError] = useState("");
  const state = side === "A" ? a : b;
  function edit(s) {
    (side === "A" ? A : B)(s);
    setResult(null);
    setError("");
  }
  function paint(index) {
    if (id === "clock") edit(editClockDial(state, index, pick));
    else {
      const rings = state.rings.map((row) => row.slice());
      rings[Math.floor(index / 12)][index % 12] = pick;
      edit({ ...state, rings });
    }
  }
  function calculate() {
    try {
      const badA = spec.error(a),
        badB = spec.error(b);
      if (badA || badB)
        throw Error((badA ? "起点 A：" : "目标 B：") + (badA || badB));
      const moves = spec.solve(a, b);
      setResult({ a, moves });
      setError("");
    } catch (e) {
      setResult(null);
      setError(e.message);
    }
  }
  return (
    <div className="work-grid">
      <Card className="panel">
        <div className="section-top">
          <h2>{id === "clock" ? "录入表盘" : "录入实体块"}</h2>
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
          {id === "clock"
            ? "选定整点，点任意表盘设针。角表盘共用轮轴，另一面的对应角会自动反向。"
            : "根据顶色与侧色选择实体块，再点图中扇区。角块要连续点两格，棱块点一格。中轴竖线用于核对朝向。"}{" "}
        </p>
        <spec.Picker
          value={pick}
          onChange={setPick}
          state={state}
          onEdit={edit}
        />
        <spec.Board state={state} onCell={paint} />
        <div className="inline-controls">
          <Button onClick={() => edit(spec.solved())}>填为复原态</Button>
          <Button onClick={() => edit(current)}>载入练习局面</Button>
          {side === "B" && <Button onClick={() => edit(a)}>复制起点 A</Button>}
          <Button className="primary" onClick={calculate}>
            计算 A → B
          </Button>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </Card>
      <Card className="panel">
        <h2>{result ? "解法回放" : "目标预览"}</h2>
        {result ? (
          <Review
            key={JSON.stringify(result)}
            spec={spec}
            origin={result.a}
            moves={result.moves}
            onPractice={onPractice}
          />
        ) : (
          <spec.Board state={b} />
        )}
      </Card>
    </div>
  );
}
export default function SpecialWorkbench({
  id,
  tab,
  onRecord,
  player,
  onNavigate,
}) {
  return <Workbench key={id} {...{ id, tab, onRecord, player, onNavigate }} />;
}
function Workbench({ id, tab, onRecord, player, onNavigate }) {
  const spec = specs[id],
    [board, setBoard] = useState(() => practiceBoard(id)),
    timing = useRef(null);
  const current = board.history[board.offset];
  function replace(next) {
    timing.current = null;
    setBoard(next);
  }
  function takeOver(s) {
    replace({ history: [s], actions: [], offset: 0, scramble: [], ranked: false });
    onNavigate?.("play");
  }
  function apply(moves) {
    const transition = turnSequence(spec, current, moves);
    const next = transition.at(-1)?.to;
    if (!next) return;
    if (spec.eq(current, next)) {setBoard({...board, transition});return;}
    if (board.ranked && !timing.current)
      timing.current = {
        start: performance.now(),
        player: player?.trim() || "我",
      };
    const solved = spec.eq(next, spec.solved());
    if (timing.current && solved && board.ranked) {
      onRecord?.({
        ms: performance.now() - timing.current.start,
        player: timing.current.player,
        mode: "virtual",
        puzzle: id,
        scramble: board.scramble.join(" "),
      });
      timing.current = null;
    }
    setBoard({
      ...board,
      history: [...board.history.slice(0, board.offset + 1), next],
      actions: [...board.actions.slice(0, board.offset), moves],
      transition,
      offset: board.offset + 1,
      ranked: board.ranked && !solved,
    });
  }
  function seek(delta) {
    const offset = board.offset + delta;
    const moves = delta > 0 ? board.actions[board.offset] : spec.inverse(board.actions[offset]);
    replace({...board, offset, ranked:false, transition:turnSequence(spec,current,moves)});
  }
  if (tab === "learn")
    return <Tutorial id={id} spec={spec} onPractice={takeOver} />;
  if (tab === "solve")
    return (
      <Editor id={id} spec={spec} current={current} onPractice={takeOver} />
    );
  return (
    <div className="work-grid">
      <Card className="panel special-board">
        <div className="section-top">
          <h2>互动视图</h2>
          <span className="mono">
            {board.offset} 步 ·{" "}
            {spec.eq(current, spec.solved())
              ? "已复原"
              : board.ranked
                ? "计时练习"
                : "自由练习"}
          </span>
        </div>
        <spec.Board state={current} transition={board.transition} />
      </Card>
      <div className="sidebar">
        <Card className="panel">
          <h2>{id === "clock" ? "拨针与齿轮" : "转层与切片"}</h2>
          <spec.Controls state={current} move={apply} />
          <div className="inline-controls">
            <Button
              disabled={!board.offset}
              onClick={() => seek(-1)}
            >
              撤销
            </Button>
            <Button
              disabled={board.offset + 1 === board.history.length}
              onClick={() => seek(1)}
            >
              重做
            </Button>
            <Button onClick={() => takeOver(spec.solved())}>复位</Button>
          </div>
        </Card>
        <Card className="panel recipe-card">
          <div className="section-top">
            <h2>当前打乱</h2>
            <Button onClick={() => replace(practiceBoard(id))}>重新打乱</Button>
          </div>
          <code>{board.scramble.join(" ") || "自由局面"}</code>
        </Card>
      </div>
    </div>
  );
}
