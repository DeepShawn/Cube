import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  Button,
  Disclosure,
  FACE_COLORS,
  FACE_NAMES,
  Card,
  Segments,
  Select,
  Slider,
} from "../ui.jsx";
import { FACES, invert, scramble } from "../cube.js";
import { solveBetween } from "../solve.js";
import PuzzleScene from "../motion/PuzzleScene.jsx";
import { builtinScenes } from "../motion/builtins.js";
import { useReplayTurn } from "../motion/useTurnAnimation.js";
import {
  pictureSolved,
  pictureEqual,
  pictureMove,
  pictureTiles,
  PICTURE_LESSONS,
  pictureError,
  solvePicture,
} from "./rules.js";
import "./picture.css";

const faces = [...FACES],
  names = ["上", "右", "下", "左"];
const options = faces.map((f) => ({ value: f, label: FACE_NAMES[f] }));
const art = [
  "M0 76 64 10 100 48 146 0 240 92 300 28 M0 221 96 114 152 173 202 118 300 213",
  "M-20 255 80 155 130 205 235 100 271 136 325 82 M-20 168 100 48 157 105 260 2",
  "M-5 240 Q65 166 130 222 T310 159 M-10 179 Q85 54 160 129 T312 44",
  "M-10 220 99 88 153 160 204 77 315 205 M0 273 86 186 144 236 228 155 309 236",
  "M-4 247 C79 247 143 147 154 41 C251 87 211 181 147 193 Q85 219 -4 247 M28 129 C67 138 104 110 129 70",
  "M-5 186 Q74 93 136 168 T304 89 M-5 241 Q84 145 162 220 T310 158 M19 62 59 22 105 62",
];
const pictureCache = new WeakMap();
const glyphs = art.map(path => new Path2D(path));
const arrow = new Path2D('M50 72V27 M35 42l15-15 15 15');
const pictureColor = (state,index) => state.colors[index];
function drawPicture(ctx, tile, state) {
  if (!pictureCache.has(state)) pictureCache.set(state, pictureTiles(state));
  const sticker = pictureCache.get(state)[tile.id];
  if (!sticker) return;
  const [a,b,,d] = tile.xy;
  ctx.save();
  ctx.clip(tile.path);
  ctx.transform((b[0]-a[0])/100,(b[1]-a[1])/100,(d[0]-a[0])/100,(d[1]-a[1])/100,a[0],a[1]);
  ctx.translate(50,50); ctx.rotate(sticker.direction*Math.PI/2); ctx.translate(-50,-50);
  ctx.save();
  ctx.translate(-(sticker.home%3)*100,-Math.floor(sticker.home%9/3)*100);
  ctx.strokeStyle='rgba(23,41,46,.53)'; ctx.lineWidth=11; ctx.stroke(glyphs[Math.floor(sticker.home/9)]);
  ctx.strokeStyle='rgba(255,255,255,.64)'; ctx.lineWidth=3; ctx.stroke(glyphs[Math.floor(sticker.home/9)]);
  ctx.restore();
  ctx.strokeStyle='#192e36'; ctx.lineWidth=5; ctx.lineCap='round'; ctx.stroke(arrow);
  ctx.font='bold 13px monospace'; ctx.textAlign='center'; ctx.fillStyle='#172a35';
  ctx.fillText(String(sticker.home%9+1),50,90);
  ctx.restore();
}
function PictureScene(props) {
  return <PuzzleScene scene={builtinScenes.picture} title="图案三阶" palette={FACE_COLORS}
    colorOf={pictureColor} decorate={drawPicture} {...props}/>;
}
function PictureBoard({ state, onTile, focus = "all" }) {
  const tiles = useMemo(() => pictureTiles(state), [state]);
  const mark = useId().replace(/[^a-z0-9_-]/gi, "");
  return (
    <div
      className={"picture-sheets" + (focus === "all" ? "" : " picture-focus")}
    >
      {faces.map((face, f) => {
        if (focus !== "all" && focus !== face) return null;
        return (
          <div className="picture-face" key={face}>
            <span>{FACE_NAMES[face]}</span>
            <svg
              viewBox="0 0 300 300"
              aria-label={FACE_NAMES[face] + "面图案"}
              role={onTile ? "group" : "img"}
            >
              <defs>
                {faces.map((source, i) => (
                  <g id={mark + "-" + face + "-" + source} key={source}>
                    <rect width="300" height="300" fill={FACE_COLORS[source]} />
                    <path
                      d={art[i]}
                      fill="none"
                      stroke="#17292e"
                      strokeOpacity=".53"
                      strokeWidth="11"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    <path
                      d={art[i]}
                      fill="none"
                      stroke="#fff"
                      strokeOpacity=".64"
                      strokeWidth="3"
                    />
                  </g>
                ))}
              </defs>
              {Array.from({ length: 9 }, (_, j) => {
                const index = f * 9 + j,
                  tile = tiles[index],
                  source = state.colors[index],
                  x = (j % 3) * 100,
                  y = Math.floor(j / 3) * 100;
                const text =
                  face +
                  " 面第 " +
                  (j + 1) +
                  " 格，" +
                  (tile
                    ? "图案 " +
                      source +
                      ((tile.home % 9) + 1) +
                      "，朝" +
                      names[tile.direction]
                    : "颜色 " + source + "，需要核对相邻格");
                return (
                  <g
                    key={j}
                    transform={"translate(" + x + " " + y + ")"}
                    role={onTile ? "button" : undefined}
                    tabIndex={onTile ? 0 : undefined}
                    aria-label={onTile ? text : undefined}
                    onClick={onTile ? () => onTile(index) : undefined}
                    onKeyDown={
                      onTile
                        ? (e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              if (!e.repeat) onTile(index);
                            }
                          }
                        : undefined
                    }
                  >
                    {tile ? (
                      <g
                        transform={"rotate(" + 90 * tile.direction + " 50 50)"}
                      >
                        <svg
                          width="100"
                          height="100"
                          viewBox={
                            ((tile.home % 9) % 3) * 100 +
                            " " +
                            Math.floor((tile.home % 9) / 3) * 100 +
                            " 100 100"
                          }
                        >
                          <use href={"#" + mark + "-" + face + "-" + source} />
                        </svg>
                        <path
                          d="m50 12-11 15h7v14h8V27h7z"
                          fill="#172a32"
                          stroke="#fff"
                          strokeWidth="2"
                        />
                        <text
                          x="50"
                          y="74"
                          textAnchor="middle"
                          className="picture-number"
                        >
                          {source}
                          {(tile.home % 9) + 1}
                        </text>
                      </g>
                    ) : (
                      <>
                        <rect
                          width="100"
                          height="100"
                          fill={FACE_COLORS[source]}
                        />
                        <text
                          x="50"
                          y="60"
                          textAnchor="middle"
                          className="picture-number"
                        >
                          ?
                        </text>
                      </>
                    )}
                    <rect
                      className="picture-cell-border"
                      x="2"
                      y="2"
                      width="96"
                      height="96"
                      rx="5"
                      fill="none"
                      stroke="#203034"
                      strokeWidth="4"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        );
      })}
    </div>
  );
}
function Review({ start, moves, onPractice }) {
  const [step, S] = useState(0),
    [playing, P] = useState(false),
    [speed, V] = useState("620");
  const frames = useMemo(() => {
    const all = [start];
    for (const m of moves) all.push(pictureMove(all.at(-1), m));
    return all;
  }, [start, moves]);
  const end = step === moves.length;
  const transition = useReplayTurn(step,moves,frames[step],move=>invert([move])[0]);
  useEffect(() => {
    if (!playing || end) return;
    const t = setTimeout(() => {
      S(step + 1);
      if (step + 1 === moves.length) P(false);
    }, Number(speed));
    return () => clearTimeout(t);
  }, [playing, step, end, moves, speed]);
  function go(n) {
    P(false);
    S(n);
  }
  return (
    <>
      <PictureScene state={frames[step]} transition={transition} />
      <p aria-live="polite">
        {step} / {moves.length} 步 ·{" "}
        {end ? "已到达目标图案" : "下一步 " + moves[step]}
      </p>
      {!!moves.length && (
        <Slider
          aria-label="图案回放进度"
          min={0}
          max={moves.length}
          step={1}
          value={step}
          onValueChange={go}
        />
      )}
      <div className="inline-controls">
        <Button disabled={!step} onClick={() => go(step - 1)}>
          上一步
        </Button>
        <Button
          disabled={!moves.length}
          onClick={() => {
            if (end) S(0);
            P(!playing);
          }}
        >
          {playing ? "暂停" : end ? "重播" : "播放"}
        </Button>
        <Button disabled={end} onClick={() => go(step + 1)}>
          下一步
        </Button>
        <Button onClick={() => go(moves.length)}>末步</Button>
        <Select
          aria-label="图案播放速度"
          value={speed}
          onValueChange={V}
          items={[
            { value: "1100", label: "慢速" },
            { value: "620", label: "标准" },
            { value: "250", label: "快速" },
          ]}
        />
        <Button onClick={() => onPractice(frames[step])}>接手当前图案</Button>
      </div>
      <Disclosure title="完整公式">
        <code>{moves.join(" ") || "零步"}</code>
      </Disclosure>
    </>
  );
}
function Learn({ onPractice }) {
  const [i, I] = useState("0"),
    lesson = PICTURE_LESSONS[+i],
    start = useMemo(
      () => invert(lesson.algorithm).reduce(pictureMove, pictureSolved()),
      [lesson],
    );
  return (
    <div className="work-grid">
      <Card className="panel">
        <h2>按图案复原</h2>
        <Select
          aria-label="选择课程"
          value={i}
          onValueChange={I}
          items={PICTURE_LESSONS.map((l, k) => ({
            value: String(k),
            label: k + 1 + " · " + l.title,
          }))}
        />
        <h3>{lesson.title}</h3>
        <ol className="puzzle-steps">
          {lesson.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </Card>
      <Card className="panel">
        <h2>公式演示</h2>
        <Review
          key={i}
          start={start}
          moves={lesson.algorithm}
          onPractice={onPractice}
        />
      </Card>
    </div>
  );
}
function Editor({ current, onPractice }) {
  const [a, A] = useState(current),
    [b, B] = useState(pictureSolved),
    [side, Q] = useState("A"),
    [color, C] = useState("U"),
    [focus, F] = useState("all"),
    [error, E] = useState(""),
    [result, R] = useState(null),
    [busy, W] = useState(false);
  const job = useRef(null),
    serial = useRef(0),
    state = side === "A" ? a : b;
  useEffect(() => () => job.current?.abort(), []);
  function cancel() {
    job.current?.abort();
    job.current = null;
    W(false);
  }
  function edit(next) {
    cancel();
    (side === "A" ? A : B)(next);
    R(null);
    E("");
  }
  function paint(i) {
    if (i % 9 === 4) {
      const centers = state.centers.slice();
      centers[Math.floor(i / 9)] = (centers[Math.floor(i / 9)] + 1) % 4;
      edit({ ...state, centers });
    } else
      edit({
        ...state,
        colors: state.colors.slice(0, i) + color + state.colors.slice(i + 1),
      });
  }
  async function run() {
    cancel();
    const ctl = new AbortController();
    job.current = ctl;
    E("");
    R(null);
    W(true);
    try {
      for (const [s, name] of [
        [a, "起点 A"],
        [b, "目标 B"],
      ]) {
        const error = pictureError(s);
        if (error) throw Error(name + " · " + error);
      }
      const moves = await solvePicture(a, b, (from, to) =>
        solveBetween(from, to, { signal: ctl.signal }),
      );
      if (job.current === ctl) R({ id: ++serial.current, start: a, moves });
    } catch (e) {
      if (job.current === ctl) E(e.message);
    } finally {
      if (job.current === ctl) {
        job.current = null;
        W(false);
      }
    }
  }
  return (
    <div className="work-grid">
      <Card className="panel">
        <h2>录入图案与中心方向</h2>
        <Segments
          aria-label="编辑端点"
          options={[
            { value: "A", label: "起点 A" },
            { value: "B", label: "目标 B" },
          ]}
          value={side}
          onValueChange={Q}
        />
        <p className="hint">
          点角棱格涂色，点中心格将图案顺转
          90°。模型根据同一角棱的颜色确定其原图位置与朝向。上面以蓝面为上边，下面以绿面为上边，四个侧面均以白面为上边。
        </p>
        <div className="inline-controls">
          <Select
            aria-label="涂色"
            value={color}
            onValueChange={C}
            items={options}
          />
          <Select
            aria-label="放大面"
            value={focus}
            onValueChange={F}
            items={[{ value: "all", label: "六面全图" }, ...options]}
          />
        </div>
        <PictureBoard state={state} onTile={paint} focus={focus} />
        <div className="inline-controls">
          <Button onClick={() => edit(pictureSolved())}>填为复原图案</Button>
          <Button onClick={() => edit(current)}>载入练习局面</Button>
          {side === "B" && <Button onClick={() => edit(a)}>复制起点 A</Button>}
          <Button disabled={busy} onClick={run}>
            计算 A → B
          </Button>
          {busy && <Button onClick={cancel}>取消计算</Button>}
        </div>
        {error && <p role="alert">{error}</p>}
      </Card>
      <Card className="panel">
        <h2>{result ? "解法回放" : "目标预览"}</h2>
        {result ? (
          <Review
            key={result.id}
            start={result.start}
            moves={result.moves}
            onPractice={onPractice}
          />
        ) : (
          <PictureBoard state={b} />
        )}
      </Card>
    </div>
  );
}
function round() {
  const sequence = scramble(),
    state = sequence.reduce(pictureMove, pictureSolved());
  return { frames: [state], moves: [], i: 0, sequence, ranked: true };
}
export default function PictureWorkbench({
  tab,
  onNavigate,
  onRecord,
  player,
}) {
  const [board, B] = useState(round),
    clock = useRef(null),
    current = board.frames[board.i];
  function setRound(next) {
    clock.current = null;
    B(next);
  }
  function practice(s) {
    setRound({ frames: [s], moves: [], i: 0, sequence: [], ranked: false });
    onNavigate?.("play", "picture");
  }
  function move(m) {
    const next = pictureMove(current, m),
      at = performance.now(),
      solved = pictureEqual(next, pictureSolved());
    if (board.ranked && !clock.current)
      clock.current = { at, player: player?.trim() || "我" };
    if (board.ranked && solved) {
      onRecord?.({
        mode: "virtual",
        puzzle: "picture",
        ms: at - clock.current.at,
        player: clock.current.player,
        scramble: board.sequence.join(" "),
      });
      clock.current = null;
    }
    B({
      ...board,
      frames: [...board.frames.slice(0, board.i + 1), next],
      moves: [...board.moves.slice(0, board.i), m],
      transition: {from:current,to:next,move:m},
      i: board.i + 1,
      ranked: board.ranked && !solved,
    });
  }
  function seek(delta) {
    const i=board.i+delta;
    const move=delta>0 ? board.moves[board.i] : invert([board.moves[i]])[0];
    setRound({...board,i,ranked:false,transition:{from:current,to:board.frames[i],move}});
  }
  if (tab === "learn") return <Learn onPractice={practice} />;
  if (tab === "solve")
    return <Editor current={current} onPractice={practice} />;
  return (
    <div className="work-grid">
      <Card className="panel">
        <h2>立体图案</h2>
        <PictureScene
          state={current}
          transition={board.transition}
          onTurn={move}
        />
        <p className="hint">
          {pictureEqual(current, pictureSolved()) ? "图案已复原" : "图案练习中"}{" "}
          · 拖动查看各面，点面片顺转所在面。
        </p>
      </Card>
      <Card className="panel">
        <h2>转动与打乱</h2>
        <div className="inline-controls">
          {faces
            .flatMap((f) => [f, f + "'", f + "2"])
            .map((m) => (
              <Button key={m} aria-label={"转动 " + m} onClick={() => move(m)}>
                {m}
              </Button>
            ))}
        </div>
        <div className="inline-controls">
          <Button onClick={() => setRound(round())}>重新打乱</Button>
          <Button onClick={() => practice(pictureSolved())}>复位</Button>
          <Button
            disabled={!board.i}
            onClick={() => seek(-1)}
          >
            撤销
          </Button>
          <Button
            disabled={board.i + 1 >= board.frames.length}
            onClick={() => seek(1)}
          >
            重做
          </Button>
        </div>
        <p className="scramble">
          <strong>打乱公式</strong>
          <code>{board.sequence.join(" ") || "自由练习"}</code>
        </p>
      </Card>
    </div>
  );
}
