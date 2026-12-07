import React, { useEffect, useRef, useState } from "react";
import { Button } from "./ui.jsx";
import { scramble } from "./cube.js";
import {
  average5,
  effective,
  formatTime,
  importRecords,
  removeRecord,
  saveRecord,
} from "./records.js";

export function useElapsed(start) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (start === null) return;
    setNow(performance.now());
    const id = setInterval(() => setNow(performance.now()), 37);
    return () => clearInterval(id);
  }, [start]);
  return start === null ? 0 : Math.max(0, now - start);
}
export function PhysicalTimer({ player, record, visible }) {
  const [moves, setMoves] = useState(() => scramble());
  const [inspection, setInspection] = useState(false);
  const [phase, setPhase] = useState("ready");
  const [start, setStart] = useState(null);
  const [last, setLast] = useState(null);
  const timing = useRef({ phase: "ready" });
  const elapsed = useElapsed(start);
  function change(next, since = null) {
    setPhase(next);
    setStart(since);
  }
  function act() {
    const now = performance.now();
    const prev = timing.current;
    if (prev.phase === "ready") {
      const phase = inspection ? "inspect" : "run";
      timing.current = {
        phase,
        since: now,
        penalty: "OK",
        player: player.trim() || "我",
      };
      change(phase, now);
      return;
    }
    if (prev.phase === "inspect") {
      const seconds = (now - prev.since) / 1000;
      timing.current = {
        ...prev,
        phase: "run",
        since: now,
        penalty: seconds >= 17 ? "DNF" : seconds >= 15 ? "+2" : "OK",
      };
      change("run", now);
      return;
    }
    if (prev.phase === "run") {
      const ms = now - prev.since;
      timing.current = { phase: "ready" };
      setLast({ ms, penalty: prev.penalty });
      record({
        ms,
        mode: "physical",
        player: prev.player,
        penalty: prev.penalty,
        scramble: moves.join(" "),
      });
      setMoves(scramble());
      change("ready");
    }
  }
  useEffect(() => {
    function key(event) {
      if (
        !visible ||
        event.code !== "Space" ||
        event.repeat ||
        /^(INPUT|SELECT|BUTTON|TEXTAREA|A)$/.test(event.target?.tagName) ||
        event.target?.closest('[role="radio"]')
      )
        return;
      event.preventDefault();
      act();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <section className="panel timer-pad">
      <div className="section-top">
        <h2>实物计时</h2>
        <label className="mini">
          <input
            type="checkbox"
            checked={inspection}
            disabled={phase !== "ready"}
            onChange={(e) => setInspection(e.target.checked)}
          />{" "}
          观察计时
        </label>
      </div>
      <p className="timer-digits" role="timer">
        {formatTime(phase === "ready" ? (last ? effective(last) : 0) : elapsed)}
      </p>
      <Button className="primary" onClick={act}>
        {phase === "ready"
          ? inspection
            ? "开始观察"
            : "开始计时"
          : phase === "inspect"
            ? "开始还原"
            : "停止并保存"}
      </Button>
      <p className="hint">
        {phase === "inspect"
          ? "观察满 15 秒记 +2，满 17 秒记 DNF。"
          : "触屏点按或按空格启停。"}
      </p>
      <div className="scramble">
        <strong>{last && phase === "ready" ? "下一组打乱" : "实物打乱"}</strong>
        <code>{moves.join(" ")}</code>
      </div>
    </section>
  );
}
export function Scores({ records, player, refresh, onError }) {
  const [mode, setMode] = useState("physical");
  const [show, setShow] = useState(20);
  const [everyone, setEveryone] = useState(false);
  const input = useRef(null);
  const mine = records
    .filter((r) => r.player === (player.trim() || "我") && r.mode === mode)
    .sort((a, b) => b.at - a.at);
  const list = everyone ? records.filter((r) => r.mode === mode) : mine;
  const ranking = [...list].sort(
    (a, b) => effective(a) - effective(b) || a.at - b.at,
  );
  async function update(action) {
    try {
      await action();
      await refresh();
    } catch (e) {
      onError(e.message);
    }
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ version: 1, records }, null, 2)], {
        type: "application/json",
      }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "cube-scores.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  return (
    <section className="panel">
      <div className="section-top">
        <h2>本地成绩</h2>
        <select
          aria-label="成绩项目"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="physical">实物三阶</option>
          <option value="virtual">虚拟三阶</option>
        </select>
      </div>
      <div className="pills score-filter">
        {[
          [false, "当前玩家"],
          [true, "所有玩家"],
        ].map(([v, label]) => (
          <button
            key={label}
            aria-pressed={everyone === v}
            onClick={() => setEveryone(v)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="score-stats">
        <div>
          <span>单次最佳</span>
          <b>{formatTime(ranking.length ? effective(ranking[0]) : null)}</b>
        </div>
        <div>
          <span>{everyone ? "当前玩家 Ao5" : "最近 Ao5"}</span>
          <b>{formatTime(average5(mine))}</b>
        </div>
        <div>
          <span>完成记录</span>
          <b>{list.length}</b>
        </div>
      </div>
      {ranking.length > 0 ? (
        <ol className="records">
          {ranking.slice(0, show).map((r) => (
            <li key={r.id}>
              <div>
                <strong>{formatTime(effective(r))}</strong>
                <small>
                  {r.player} · {new Date(r.at).toLocaleString("zh-CN")}
                </small>
              </div>
              <select
                aria-label="调整罚时"
                value={r.penalty}
                onChange={(e) => {
                  const penalty = e.target.value;
                  update(() => saveRecord({ ...r, penalty }));
                }}
              >
                <option>OK</option>
                <option>+2</option>
                <option>DNF</option>
              </select>
              <button
                onClick={() => {
                  if (window.confirm("删除这条成绩？"))
                    update(() => removeRecord(r.id));
                }}
              >
                删除
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="empty">
          这个项目还没有成绩。完成一次计时后会显示在这里。
        </p>
      )}
      {ranking.length > show && (
        <button onClick={() => setShow(show + 20)}>再显示 20 条</button>
      )}
      <div className="inline-controls">
        <button onClick={download}>导出成绩</button>
        <button onClick={() => input.current.click()}>导入成绩</button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file)
              update(async () => {
                const data = JSON.parse(await file.text());
                if (data.version !== 1) throw Error("成绩文件版本不受支持");
                await importRecords(data.records);
              });
          }}
        />
      </div>
    </section>
  );
}
