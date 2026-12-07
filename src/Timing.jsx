import React, { useEffect, useRef, useState } from "react";
import { Button, GlassCard, Select, Segments, Switch, Modal } from "./ui.jsx";
import { scramble } from "./cube.js";
import { getPuzzle } from "./puzzles/index.js";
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
export function PhysicalTimer({ puzzle = "333", ...props }) {
  return <TimerPad key={puzzle} puzzle={puzzle} {...props} />;
}
function TimerPad({ player, record, visible, puzzle, scrambleFactory }) {
  const factory = useRef(scrambleFactory);
  factory.current = scrambleFactory;
  const [moves, setMoves] = useState(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    let current = true;
    async function prepare() {
      try {
        const sequence =
          puzzle === "333"
            ? scramble()
            : puzzle === "222" || puzzle === "pyram"
              ? getPuzzle(puzzle).scramble()
              : await factory.current?.();
        if (current)
          setMoves(
            Array.isArray(sequence)
              ? sequence.join(" ")
              : String(sequence ?? ""),
          );
      } catch {
        if (current) setMoves("");
      }
    }
    prepare();
    return () => {
      current = false;
    };
  }, [puzzle, round]);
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
      if (moves === null) return;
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
        scramble: moves,
        puzzle,
      });
      setMoves(null);
      setRound((i) => i + 1);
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
    <GlassCard className="panel timer-pad">
      <div className="section-top">
        <h2>实物计时</h2>
        <label className="mini timer-switch">
          <Switch
            aria-label="观察计时"
            checked={inspection}
            disabled={phase !== "ready"}
            onCheckedChange={setInspection}
          />
          观察计时
        </label>
      </div>
      <p className="timer-digits" role="timer">
        {formatTime(phase === "ready" ? (last ? effective(last) : 0) : elapsed)}
      </p>
      <Button className="primary" disabled={moves === null} onClick={act}>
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
        <code>
          {moves === null ? "正在生成…" : moves || "请自行打乱实物后开始计时。"}
        </code>
      </div>
    </GlassCard>
  );
}
export function Scores({ records, player, refresh, onError, puzzle = "333" }) {
  const [mode, setMode] = useState("physical");
  const [show, setShow] = useState(20);
  const [everyone, setEveryone] = useState(false);
  const input = useRef(null);
  const [pendingDelete, setPendingDelete] = useState(null);
  const matches = records.filter(
    (r) => (r.puzzle || "333") === puzzle && r.mode === mode,
  );
  const mine = matches
    .filter((r) => r.player === (player.trim() || "我"))
    .sort((a, b) => b.at - a.at);
  const list = everyone ? matches : mine;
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
    <GlassCard className="panel">
      <div className="section-top">
        <h2>本地成绩</h2>
        <Select
          aria-label="成绩项目"
          value={mode}
          onValueChange={setMode}
          items={[
            { value: "physical", label: "实物计时" },
            { value: "virtual", label: "虚拟练习" },
          ]}
        />
      </div>
      <Segments
        className="score-filter"
        aria-label="排行榜范围"
        value={everyone ? "all" : "mine"}
        onValueChange={(v) => setEveryone(v === "all")}
        options={[
          { value: "mine", label: "当前玩家" },
          { value: "all", label: "所有玩家" },
        ]}
      />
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
              <Select
                aria-label="调整罚时"
                value={r.penalty}
                onValueChange={(penalty) =>
                  update(() => saveRecord({ ...r, penalty }))
                }
                items={["OK", "+2", "DNF"].map((value) => ({
                  value,
                  label: value,
                }))}
              />
              <Button onClick={() => setPendingDelete(r)}>删除</Button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="empty">
          这个项目还没有成绩。完成一次计时后会显示在这里。
        </p>
      )}
      {pendingDelete && (
        <Modal
          open
          closeButton={false}
          title="删除这条成绩？"
          onOpenChange={(open) => {
            if (!open) setPendingDelete(null);
          }}
          footer={
            <>
              <Button onClick={() => setPendingDelete(null)}>取消</Button>
              <Button
                className="danger"
                onClick={() => {
                  const id = pendingDelete.id;
                  setPendingDelete(null);
                  update(() => removeRecord(id));
                }}
              >
                确认删除
              </Button>
            </>
          }
        >
          <p>
            {pendingDelete.player} · {formatTime(effective(pendingDelete))} ·{" "}
            {new Date(pendingDelete.at).toLocaleString("zh-CN")}
          </p>
        </Modal>
      )}
      {ranking.length > show && (
        <Button onClick={() => setShow(show + 20)}>再显示 20 条</Button>
      )}
      <div className="inline-controls">
        <Button onClick={download}>导出成绩</Button>
        <Button onClick={() => input.current.click()}>导入成绩</Button>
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
    </GlassCard>
  );
}
