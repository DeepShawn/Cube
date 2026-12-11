import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { SOLVED, applyMove, applyMoves, invert, scramble } from "./cube.js";
import { CubeView } from "./CubeView.jsx";
import { Button, Card, Tabs, Segments, Input, FACE_NAMES, isShortcutControl } from "./ui.jsx";
import Lessons from "./Lessons.jsx";
import Solver from "./Solver.jsx";
import { PhysicalTimer, Scores, useElapsed } from "./Timing.jsx";
import { allRecords, formatTime, saveRecord } from "./records.js";
import PuzzleWorkbench from "./puzzles/PuzzleWorkbench.jsx";
import PictureWorkbench from './picture/PictureWorkbench.jsx';
import CatalogWorkbench from "./catalog/Workbench.jsx";
import {MirrorMode} from "./mirror/mode.jsx";
import Directory from "./catalog/Directory.jsx";
import {byId,loadModel} from "./catalog/library.js";
import {scrambleModel,notation} from "./catalog/engine.js";
import MechanicalWorkbench from "./mechanical/MechanicalWorkbench.jsx";
import {mechanicalScramble} from "./mechanical/rules.js";
import SpecialWorkbench from "./special/SpecialWorkbench.jsx";
import {specialScramble} from "./special/rules.js";
import {rearrange} from "./motion/useTurnAnimation.js";
import "./style.css";
import "./catalog/catalog.css";

const navigationIcons = {
  play: <><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z"/><path d="m4.5 7.8 7.5 4.3 7.5-4.3M12 12v8.2"/></>,
  learn: <><path d="M3.5 5.5c3-1.2 6-.8 8.5 1.1 2.5-1.9 5.5-2.3 8.5-1.1v12.3c-3-1.2-5.7-.8-8.5 1.1-2.8-1.9-5.5-2.3-8.5-1.1Z"/><path d="M12 7v11.7"/></>,
  solve: <><path d="M4 5.5h6.5V12H4zM4 15h6.5v5H4zM13.5 13.5H20V20h-6.5z"/><path d="m17 2 4 4-4 4-4-4z"/></>,
  time: <><circle cx="12" cy="13.5" r="7.5"/><path d="M9.5 2.5h5M12 6V3m5.5 4.5 1.5-1.7M12 14l2.7-3.2"/></>,
  catalog: <><rect x="3.5" y="3.5" width="6.5" height="6.5" rx="1.3"/><rect x="14" y="3.5" width="6.5" height="6.5" rx="1.3"/><rect x="3.5" y="14" width="6.5" height="6.5" rx="1.3"/><rect x="14" y="14" width="6.5" height="6.5" rx="1.3"/></>,
};

function NavigationIcon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{navigationIcons[name]}</svg>;
}

const TABS = [
  ["play", "练习"],
  ["learn", "教学"],
  ["solve", "求解"],
  ["time", "计时与成绩"],
  ["catalog","目录"],
].map(([value, label]) => ({ value, label, icon: <NavigationIcon name={value} /> }));
function currentTab() {
  const t = location.hash.slice(1).split("/")[0];
  return TABS.some((x) => x.value === t) ? t : "play";
}
function currentModel() {
  const requested=location.hash.slice(1).split("/")[1] || prefs("cube.model","333");
  return byId.has(requested)?requested:"333";
}
function prefs(key, alternate) {
  try {
    return localStorage.getItem(key) ?? alternate;
  } catch {
    return alternate;
  }
}
const pages = {
  catalog:["魔方目录","按型号、转轴结构或英文名称查找练习项目。"],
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
      </span>{" "}
      <span className="brand-name">Cube</span><span className="brand-by">DeepShawn</span>
    </span>
  );
}

function PlayTime({started}) {
  return <span className="mono">{formatTime(useElapsed(started))}</span>;
}
function App() {
  const [tab, setTab] = useState(currentTab);
  const [puzzle,setPuzzle]=useState(currentModel);
  const [geometry,setGeometry]=useState(null);
  const [modelError,setModelError]=useState("");
  const row=byId.get(puzzle);
  const isThree=puzzle==="333"||puzzle==="mirror";
  const isMechanical=puzzle==="band222"||puzzle==="gearshift";
  const isGeometry=puzzle.startsWith("pg-"), isSpecial=["clock","sq1"].includes(puzzle);
  useEffect(()=>{
    let active=true;setGeometry(null);setModelError("");
    if(isGeometry) loadModel(puzzle).then(m=>{if(active)setGeometry(m)}).catch(e=>{if(active)setModelError(e.message);});
    return ()=>{active=false;};
  },[puzzle]);
  const [board, setBoard] = useState(initialBoard);
  const [power, setPower] = useState("");
  const [started, setStarted] = useState(null);
  const virtual = useRef({ start: null, player: "" });
  const selectedModel=useRef(puzzle);
  function selectModel(id) {
    if(selectedModel.current===id)return;
    selectedModel.current=id;
    // Reset together with the selection so newly mounted editors see this
    // model's starting position even on a direct hash/history navigation.
    virtual.current={start:null,player:""};
    setStarted(null); setPower("");
    if(id==="333"||id==="mirror")setBoard(initialBoard());
    setPuzzle(id);
  }
  const [notice, setNotice] = useState("");
  const [records, setRecords] = useState([]);
  const [player, setPlayer] = useState(() => prefs("cube.player", "我"));
  const [cacheState, setCache] = useState("");
  const state = board.states[board.pos];
  function navigate(t,id=puzzle) {
    if(!byId.has(id))id=puzzle;
    const next=t+"/"+id;
    if(location.hash.slice(1)!==next){location.hash=next;window.scrollTo({top:0,behavior:"auto"});}
    selectModel(id);setTab(t);
    try{localStorage.setItem("cube.model",id);}catch{}
  }
  useEffect(() => {
    const change = () => {setTab(currentTab());selectModel(currentModel());};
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
    let installing;
    const update = () => {
      if (!active || !installing) return;
      if (installing.state === "redundant") setCache("离线缓存未完成，联网重开可重试");
      if (installing.state === "activated") setCache("已可离线使用");
    };
    navigator.serviceWorker.register(import.meta.env.BASE_URL + "sw.js", {updateViaCache:"none"}).then(registration => {
      if (!active) return;
      if (registration.active) setCache("已可离线使用");
      else setCache("正在下载离线型号包…");
      installing = registration.installing || registration.waiting;
      installing?.addEventListener("statechange", update);
      update();
    }).catch(() => {
      if (active) setCache("离线缓存未就绪");
    });
    return () => {
      active = false;
      installing?.removeEventListener("statechange", update);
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
        puzzle,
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
  function resetBoard(shuffle) {
    const next = shuffle ? initialBoard() : {states:[SOLVED],pos:0,seq:[],mix:[],ranked:false};
    const trace = board.mix.length || board.states[0] === SOLVED ? [...board.mix,...board.seq.slice(0,board.pos)] : null;
    replace({...next,transition:rearrange(state,SOLVED,trace ? invert(trace) : null,next.mix,applyMove)});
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
      transition: {from:state,to:next,move:m,duration:m.endsWith('2')?470:365},
      ranked: board.ranked && next !== SOLVED,
    });
  }
  function seek(pos) {
    cancelTime();
    const m = pos>board.pos?board.seq[board.pos]:invert([board.seq[pos]])[0];
    setBoard({ ...board, pos, ranked: false, transition:{from:state,to:board.states[pos],move:m} });
  }
  useEffect(() => {
    if (tab !== "play" || !isThree) return;
    function key(e) {
      if (
        e.repeat ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        isShortcutControl(e)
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
    <MirrorMode.Provider value={puzzle==="mirror"}>
      <header>
        <div className="header-wrap">
          <a className="brand-link" href="#play" aria-label="Cube 练习首页">
            <Brand />
          </a>
          <Tabs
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
            <h1>{tab==="play"?row.name:tab==="solve"&&puzzle==="mirror"?"按厚度求解":pages[tab][0]}</h1>
            <p>{tab==="catalog"?pages.catalog[1]:puzzle==="333"?pages[tab][1]:puzzle==="mirror"&&tab==="solve"?"对照中心厚度录入银色块形，把实物还原或拼成指定外形。":row.name+" · "+row.en}</p>
          </div>
          {tab!=="catalog"&&<Button className="model-switch" onClick={()=>navigate("catalog")}>更换型号</Button>}
        </div>
        {isThree && tab === "play" && (
          <div className="work-grid practice-grid">
            <Card className="display-panel">
              <div className="display-meta">
                <span className="stage-heading">互动视图</span>
                <span className="view-state">
                  <i />
                  {activeNote}
                </span>
              </div>
              <CubeView
                state={state}
                onMove={move}
                transition={board.transition ?? null}
                highlight={board.seq[board.pos - 1]}
              />
              <div className="display-bottom">
                <span className="mono">{board.pos} 步</span>
                <Button onClick={() => navigate("solve")}>{puzzle==="mirror"?"按厚度求解":"点色求解"} ↗</Button>
              </div>
            </Card>
            <div className="sidebar">
              <Card className="panel">
                <div className="section-top">
                  <h2>转层控制</h2>
                  <PlayTime started={started}/>
                </div>
                <p className="hint">面向所选的一面判断旋转方向。</p>
                <Segments className="power" aria-label="转动方向" options={[{value:"normal",label:"顺时针"},{value:"'",label:"逆时针"},{value:"2",label:"半圈"}]} value={power||"normal"} onValueChange={v=>setPower(v==="normal"?"":v)}/>
                <div className="turn-keys">
                  {[..."URFDLB"].map((f) => (
                    <Button
                      key={f}
                      className="turn-key"
                      aria-label={"转动 " + f + power}
                      onClick={() => move(f + power)}
                    >
                      <span className="turn-label"><b>{f + power}</b><small>{FACE_NAMES[f][0]}面</small></span>
                    </Button>
                  ))}
                </div>
                <div className="inline-controls">
                  <Button
                    disabled={board.pos === 0}
                    onClick={() => seek(board.pos - 1)}
                  >
                    ↶ 撤销
                  </Button>
                  <Button
                    disabled={board.pos === board.states.length - 1}
                    onClick={() => seek(board.pos + 1)}
                  >
                    ↷ 重做
                  </Button>
                  <Button onClick={() => resetBoard(false)}>复位</Button>
                </div>
              </Card>
              <Card className="panel recipe-card">
                <div className="section-top">
                  <h2>当前打乱</h2>
                  <Button
                    className="text-button"
                    onClick={() => resetBoard(true)}
                  >
                    重新打乱 ↻
                  </Button>
                </div>
                <code>
                  {board.mix.length ? board.mix.join(" ") : "自由局面"}
                </code>
                <p className="hint">
                  {board.ranked
                    ? "首次有效转层开始计时，复原后自动保存。"
                    : "重新打乱即可开始一轮计时练习。"}
                </p>
              </Card>
            </div>
          </div>
        )}
        {isThree && tab === "learn" && <Lessons key={puzzle} onPractice={practice} />}
        {isThree && tab === "solve" && (
          <Solver key={puzzle} practiceState={state} onPractice={practice} />
        )}
        {tab==="catalog"&&<Directory choose={id=>navigate("play",id)}/>}
        {["222","pyram"].includes(puzzle) && tab!=="time" && tab!=="catalog" && <PuzzleWorkbench key={puzzle} id={puzzle} tab={tab} player={player} onRecord={record} onNavigate={navigate}/>}
        {puzzle==="picture" && tab!=="time" && tab!=="catalog" && <PictureWorkbench key={puzzle} tab={tab} player={player} onRecord={record} onNavigate={navigate}/>}
        {isMechanical && tab!=="time" && tab!=="catalog" && <MechanicalWorkbench key={puzzle} id={puzzle} tab={tab} player={player} onRecord={record} onNavigate={navigate}/>}
        {isSpecial && tab!=="time" && tab!=="catalog" && <SpecialWorkbench key={puzzle} id={puzzle} tab={tab} player={player} onRecord={record} onNavigate={navigate}/>}
        {isGeometry && tab!=="time" && tab!=="catalog" && (geometry?.id===puzzle?<CatalogWorkbench key={puzzle} model={geometry} row={row} tab={tab} player={player} onRecord={record} onNavigate={navigate}/>:<p role="status">{modelError||"正在打开型号…"}</p>)}
        <div hidden={tab !== "time"} inert={tab !== "time" ? true : undefined}>
          {tab === "time" && (
            <div className="player">
              <label>
                本地玩家{" "}
                <Input
                  aria-label="本地玩家"
                  maxLength={40}
                  value={player}
                  onValueChange={setPlayer}
                  onBlur={() => setPlayer((p) => p.trim() || "我")}
                />
              </label>
            </div>
          )}
          <div className="work-grid">
            <PhysicalTimer key={puzzle} puzzle={puzzle} scrambleFactory={isGeometry?async()=>scrambleModel(await loadModel(puzzle),12).map(notation):isMechanical?()=>mechanicalScramble(puzzle):isSpecial?()=>specialScramble(puzzle):["mirror","picture"].includes(puzzle)?scramble:undefined}
              player={player}
              record={record}
              visible={tab === "time"}
            />
            <Scores puzzle={puzzle}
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
            (location.protocol === "file:" ? "离线版" : "魔方工具库")}
        </span>
      </footer>
      {notice && (
        <div role="status" className="toast">
          {notice}
        </div>
      )}
    </MirrorMode.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
