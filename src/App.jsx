import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { SOLVED, applyMove, applyMoves, scramble } from "./cube.js";
import { CubeView } from "./CubeView.jsx";
import { Button, GlassCard, GlassTabs, FACE_NAMES } from "./ui.jsx";
import Lessons from "./Lessons.jsx";
import Solver from "./Solver.jsx";
import { PhysicalTimer, Scores, useElapsed } from "./Timing.jsx";
import { allRecords, formatTime, saveRecord } from "./records.js";
import "./style.css";

const TABS = [
  ["play", "练习"],
  ["learn", "教学"],
  ["solve", "求解"],
  ["time", "计时与成绩"],
].map(([value, label]) => ({ value, label }));
function currentTab() {
  const t = location.hash.slice(1);
  return TABS.some((x) => x.value === t) ? t : "play";
}
function prefs(key, alternate) {
  try {
    return localStorage.getItem(key) ?? alternate;
  } catch {
    return alternate;
  }
}
const pages = {
  play: ["三阶魔方", "沿贴纸滑动转层，拖动空白处调整视角。"],
  learn: ["分层教学", "按七个阶段学习三阶还原，从底层十字走到最后一个顶角。"],
  solve: ["点色求解", "录入手中的六面，把三阶魔方拧到你指定的局面。"],
  time: ["计时与成绩", "用相同的打乱练习实物，记录每一次还原。"],
};
function initialBoard() {
  const moves = scramble();
  return {
    states: [applyMoves(SOLVED, moves)],
    pos: 0,
    seq: [],
    mix: moves,
    ranked: true,
  };
}
function Brand() {
  return (
    <span className="brand">
      <span className="mark" aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
      </span>{" "}
      Cube<span className="brand-by"> / DeepShawn</span>
    </span>
  );
}
function App() {
  const [tab, setTab] = useState(currentTab);
  const [board, setBoard] = useState(initialBoard);
  const [power, setPower] = useState("");
  const [started, setStarted] = useState(null);
  const virtual = useRef({ start: null, player: "" });
  const [notice, setNotice] = useState("");
  const [records, setRecords] = useState([]);
  const [player, setPlayer] = useState(() => prefs("cube.player", "我"));
  const [cacheState, setCache] = useState("");
  const elapsed = useElapsed(started);
  const state = board.states[board.pos];
  function navigate(t) {
    if (t !== currentTab()) location.hash = t;
    setTab(t);
  }
  useEffect(() => {
    const change = () => setTab(currentTab());
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("cube.player", player);
    } catch {}
  }, [player]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  async function refresh() {
    setRecords(await allRecords());
  }
  useEffect(() => {
    refresh().catch(() => setNotice("当前浏览器无法打开本地成绩数据库。"));
  }, []);
  useEffect(() => {
    if (
      location.protocol === "file:" ||
      !import.meta.env.PROD ||
      !("serviceWorker" in navigator)
    )
      return;
    let active = true;
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + "sw.js")
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        if (active) setCache("已可离线使用");
      })
      .catch(() => {
        if (active) setCache("离线缓存未就绪");
      });
    return () => {
      active = false;
    };
  }, []);
  async function record(entry) {
    try {
      await saveRecord({
        id:
          crypto.randomUUID?.() ||
          Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
            n.toString(16).padStart(2, "0"),
          ).join(""),
        at: Date.now(),
        puzzle: "333",
        penalty: "OK",
        ...entry,
      });
      await refresh();
      setNotice("已保存本次成绩");
    } catch {
      setNotice("本次成绩写入失败，请检查浏览器存储权限。");
    }
  }
  function cancelTime() {
    virtual.current.start = null;
    setStarted(null);
  }
  function replace(next) {
    cancelTime();
    setBoard(next);
  }
  function practice(s) {
    replace({ states: [s], pos: 0, seq: [], mix: [], ranked: false });
    navigate("play");
  }
  function move(m) {
    const next = applyMove(state, m);
    if (board.ranked && state !== SOLVED) {
      const now = performance.now();
      if (virtual.current.start === null) {
        virtual.current = { start: now, player: player.trim() || "我" };
        setStarted(now);
      }
      if (next === SOLVED) {
        record({
          ms: now - virtual.current.start,
          player: virtual.current.player,
          mode: "virtual",
          scramble: board.mix.join(" "),
        });
        cancelTime();
      }
    }
    setBoard({
      ...board,
      states: [...board.states.slice(0, board.pos + 1), next],
      seq: [...board.seq.slice(0, board.pos), m],
      pos: board.pos + 1,
      ranked: board.ranked && next !== SOLVED,
    });
  }
  function seek(pos) {
    cancelTime();
    setBoard({ ...board, pos, ranked: false });
  }
  useEffect(() => {
    if (tab !== "play") return;
    function key(e) {
      if (
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)
      )
        return;
      if (/^[URFDLB]$/i.test(e.key)) {
        e.preventDefault();
        move(e.key.toUpperCase() + (e.shiftKey ? "'" : power));
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const activeNote =
    state === SOLVED ? "已复原" : board.ranked ? "计时练习" : "自由练习";
  return (
    <>
      <header>
        <div className="header-wrap">
          <a className="brand-link" href="#play" aria-label="Cube 练习首页">
            <Brand />
          </a>
          <GlassTabs
            aria-label="主导航"
            className="main-tabs"
            options={TABS}
            value={tab}
            onValueChange={navigate}
          />
        </div>
      </header>
      <main>
        <div className="page-heading">
          <div>
            <h1>{pages[tab][0]}</h1>
            <p>{pages[tab][1]}</p>
          </div>
          <div className="model-label">
            <span className="dot" />3 × 3 × 3
          </div>
        </div>
        {tab === "play" && (
          <div className="work-grid">
            <section className="display-panel">
              <div className="display-meta">
                <span>互动视图</span>
                <span className="view-state">
                  <i />
                  {activeNote}
                </span>
              </div>
              <CubeView
                state={state}
                onMove={move}
                highlight={board.seq[board.pos - 1]}
              />
              <div className="display-bottom">
                <span className="mono">{board.pos} 步</span>
                <button onClick={() => navigate("solve")}>点色求解 ↗</button>
              </div>
            </section>
            <div className="sidebar">
              <section className="panel">
                <div className="section-top">
                  <h2>转层控制</h2>
                  <span className="mono">{formatTime(elapsed)}</span>
                </div>
                <p className="hint">面向所选的一面判断旋转方向。</p>
                <div className="pills power">
                  {[
                    ["", "顺时针"],
                    ["'", "逆时针"],
                    ["2", "半圈"],
                  ].map(([v, label]) => (
                    <button
                      key={label}
                      aria-pressed={power === v}
                      onClick={() => setPower(v)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="turn-keys">
                  {[..."URFDLB"].map((f) => (
                    <button
                      key={f}
                      aria-label={"转动 " + f + power}
                      onClick={() => move(f + power)}
                    >
                      <b>{f + power}</b>
                      <small>{FACE_NAMES[f][0]}面</small>
                    </button>
                  ))}
                </div>
                <div className="inline-controls">
                  <button
                    disabled={board.pos === 0}
                    onClick={() => seek(board.pos - 1)}
                  >
                    ↶ 撤销
                  </button>
                  <button
                    disabled={board.pos === board.states.length - 1}
                    onClick={() => seek(board.pos + 1)}
                  >
                    ↷ 重做
                  </button>
                  <button onClick={() => practice(SOLVED)}>复位</button>
                </div>
              </section>
              <GlassCard className="panel recipe-card rounded-2xl">
                <div className="section-top">
                  <h2>当前打乱</h2>
                  <button
                    className="text-button"
                    onClick={() => replace(initialBoard())}
                  >
                    重新打乱 ↻
                  </button>
                </div>
                <code>
                  {board.mix.length ? board.mix.join(" ") : "自由局面"}
                </code>
                <p className="hint">
                  {board.ranked
                    ? "首次有效转层开始计时，复原后自动保存。"
                    : "重新打乱即可开始一轮计时练习。"}
                </p>
              </GlassCard>
            </div>
          </div>
        )}
        {tab === "learn" && <Lessons onPractice={practice} />}
        {tab === "solve" && (
          <Solver practiceState={state} onPractice={practice} />
        )}
        <div hidden={tab !== "time"} inert={tab !== "time" ? true : undefined}>
          {tab === "time" && (
            <div className="player">
              <label>
                本地玩家{" "}
                <input
                  maxLength={40}
                  value={player}
                  onChange={(e) => setPlayer(e.target.value)}
                  onBlur={() => setPlayer((p) => p.trim() || "我")}
                />
              </label>
            </div>
          )}
          <div className="work-grid">
            <PhysicalTimer
              player={player}
              record={record}
              visible={tab === "time"}
            />
            <Scores
              player={player}
              records={records}
              refresh={refresh}
              onError={setNotice}
            />
          </div>
        </div>
      </main>
      <footer>
        <span>DeepShawn / Cube</span>
        <span>
          {cacheState ||
            (location.protocol === "file:" ? "离线版" : "三阶魔方练习台")}
        </span>
      </footer>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
