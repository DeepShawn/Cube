import React, {useEffect,useRef,useState} from 'react';
import {Button, Card, ColorPalette, Sticker, Segments, Select} from '../ui.jsx';
import {formatTime} from '../records.js';
import {getPuzzle} from './index.js';
import {inverse} from './common.js';
import {Model,colorNames,palette} from './Model.jsx';
import {useReplayTurn} from '../motion/useTurnAnimation.js';
import './puzzles.css';

const faceNames={U:'上',R:'右',F:'前',D:'底',L:'左',B:'后'};
const run=(puzzle,state,moves)=>moves.reduce(puzzle.apply,state);
function newRound(puzzle) {
  let moves,state;
  do { moves=puzzle.scramble();state=run(puzzle,puzzle.solved,moves); } while(puzzle.isSolved(state));
  return {state,moves,history:[],ranked:true};
}
function Time({start}) {
  const [now,setNow]=useState(0);
  useEffect(()=>{
    if(start===null) return;
    setNow(performance.now());
    const timer=setInterval(()=>setNow(performance.now()),61);
    return ()=>clearInterval(timer);
  },[start]);
  return <span className="mono">{formatTime(start===null?0:Math.max(0,now-start))}</span>;
}
function Editor({puzzle,state,color,paint}) {
  const size=puzzle.definition.faceSize;
  const isPyramid=puzzle.id==='pyram';
  const colors=palette(puzzle.id),names=colorNames(puzzle.id);
  return <div className={'puzzle-net '+(isPyramid?'puzzle-net-pyramid':'puzzle-net-pocket')}>{puzzle.faces.map((face,f)=>
    <div className={'puzzle-net-face netpos-'+face} key={face}>
      <span className="net-face-title">{faceNames[face]} {face}</span>
      <div className="puzzle-tiles">{Array.from({length:size},(_,i)=>{
        const idx=f*size+i, row=Math.floor(Math.sqrt(i)), col=i-row*row;
        const style={backgroundColor:colors[state[idx]]};
        if(isPyramid) {
          style.left=((2-row+col)*100/6)+'%';
          style.top=(row*100/3)+'%';
        }
        return <Sticker key={i} className={'color-tile '+(isPyramid && col%2?'point-down':'point-up')}
          aria-label={face+' 面第 '+(i+1)+' 格，'+names[state[idx]]} style={style}
          onClick={()=>paint(idx,color)}><span>{state[idx]}</span></Sticker>;
      })}</div>
    </div>)}</div>;
}
function Replay({puzzle,start,moves,label}) {
  const [step,setStep]=useState(0),[playing,setPlaying]=useState(false);
  const state=run(puzzle,start,moves.slice(0,step));
  const transition=useReplayTurn(step,moves,state,move=>inverse([move])[0]);
  useEffect(()=>{
    if(!playing) return;
    if(step===moves.length){setPlaying(false);return;}
    const timer=setTimeout(()=>setStep(s=>s+1),670);
    return ()=>clearTimeout(timer);
  },[step,playing,moves.length]);
  const go=s=>{setPlaying(false);setStep(s);};
  return <div className="puzzle-replay">
    <Model puzzle={puzzle} state={state} transition={transition}/>
    <p aria-live="polite" className="replay-progress">{step} / {moves.length}　{step===moves.length?label:step?'刚完成 '+moves[step-1]:'起始局面'}</p>
    <div className="inline-controls"><Button disabled={!step} onClick={()=>go(step-1)}>上一步</Button>
      <Button disabled={!moves.length} onClick={()=>{if(step===moves.length)setStep(0);setPlaying(v=>!v);}}>{playing?'暂停':'播放'}</Button>
      <Button disabled={step===moves.length} onClick={()=>go(step+1)}>下一步</Button></div>
    <div className="moves puzzle-moves" aria-label="公式动作">{moves.map((move,i)=>
      <Button key={i} aria-label={'第 '+(i+1)+' 步 '+move} aria-current={step===i+1?'step':undefined} onClick={()=>go(i+1)}>{move}</Button>)}</div>
  </div>;
}
function Tutorial({puzzle,practice}) {
  const [chapter,setChapter]=useState('0');
  const lesson=puzzle.lessons[Number(chapter)];
  const start=run(puzzle,puzzle.solved,inverse(lesson.algorithm));
  return <div className="work-grid puzzle-workbench">
    <Card className="panel"><h2>公式教程</h2>
      <Select aria-label="选择课程" value={chapter} onValueChange={setChapter}
        items={puzzle.lessons.map((x,i)=>({value:String(i),label:(i+1)+' · '+x.title}))}/>
      <h3>{lesson.title}</h3><p>{lesson.goal}</p>
      <ol className="puzzle-steps">{lesson.steps.map(s=><li key={s}>{s}</li>)}</ol>
      <p className="puzzle-formula mono">{lesson.algorithm.join(' ')}</p>
      <Button onClick={()=>practice(start)}>从示例起点自己拼</Button>
    </Card>
    <Card className="panel"><h2>逐步演示</h2>
      <Replay key={chapter} puzzle={puzzle} start={start} moves={lesson.algorithm} label="示例已还原"/>
    </Card>
  </div>;
}
function Solver({puzzle,practiceState}) {
  const [a,setA]=useState(practiceState),[b,setB]=useState(puzzle.solved);
  const [side,setSide]=useState('A'),[color,setColor]=useState(puzzle.faces[0]);
  const [result,setResult]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
  const job=useRef(null),seq=useRef(0);
  useEffect(()=>()=>job.current?.abort(),[]);
  function cancel(){job.current?.abort();job.current=null;setBusy(false);}
  const state=side==='A'?a:b;
  function edit(s) {
    cancel();setError('');setResult(null);(side==='A'?setA:setB)(s);
  }
  async function solve() {
    cancel();setError('');setResult(null);
    const badA=puzzle.validate(a),badB=puzzle.validate(b);
    if(badA||badB) {setError((badA?'起点 A：':'目标 B：')+(badA||badB));return;}
    const controller=new AbortController();job.current=controller;setBusy(true);
    try {
      const moves=a===b?[]:await puzzle.solve(a,b,{signal:controller.signal});
      if(job.current===controller) setResult({id:++seq.current,start:a,moves});
    } catch(e) { if(job.current===controller && e.name!=='AbortError')setError(e.message); }
    finally{ if(job.current===controller){job.current=null;setBusy(false);} }
  }
  const colors=palette(puzzle.id),names=colorNames(puzzle.id);
  return <div className="work-grid puzzle-workbench">
    <Card className="panel"><div className="section-top"><h2>{puzzle.id==='222'?'六面录入':'四面录入'}</h2>
      <Segments aria-label="选择录入局面" options={[{value:'A',label:'起点 A'},{value:'B',label:'目标 B'}]} value={side} onValueChange={setSide}/></div>
      <p className="hint">{puzzle.id==='222'?'保持白上、绿前、红右的参考方向，两次录入使用同一握法。':'正视绿面，上尖朝上。绿、红、蓝面朝上的尖都是 U；底面展开图朝上的尖是 B。'}</p>
      <ColorPalette value={color} onValueChange={setColor} options={puzzle.faces.map(f=>({
        value:f,label:names[f],color:colors[f],count:[...state].filter(c=>c===f).length,
      }))}/>
      <Editor puzzle={puzzle} state={state} color={color} paint={(i,c)=>edit(state.slice(0,i)+c+state.slice(i+1))}/>
      <div className="inline-controls"><Button onClick={()=>edit(puzzle.solved)}>填为复原态</Button><Button onClick={()=>edit(practiceState)}>载入练习局面</Button>
        {side==='B'&&<><Button onClick={()=>edit(a)}>复制起点 A</Button><Button onClick={()=>edit(run(puzzle,puzzle.solved,puzzle.id==='222'?['R2','F2','R2']:['U','L',"U'","L'"]))}>载入图案目标</Button></>}</div>
      <div className="inline-controls"><Button className="primary" disabled={busy} onClick={solve}>{busy?'计算中…':'计算 A → B'}</Button>{busy&&<Button onClick={cancel}>取消计算</Button>}</div>
      {error&&<p className="error" role="alert">{error}</p>}
    </Card>
    <Card className="panel"><h2>{result?'解法回放':side==='A'?'起点预览':'目标预览'}</h2>
      {result?<Replay key={result.id} puzzle={puzzle} start={result.start} moves={result.moves} label="已到达目标 B"/>:<Model puzzle={puzzle} state={state}/>}
    </Card>
  </div>;
}
function Workbench({id,tab,onRecord,player,onNavigate}) {
  const puzzle=getPuzzle(id);
  const [round,setRound]=useState(()=>newRound(puzzle));
  const [start,setStart]=useState(null),[message,setMessage]=useState('');
  const clock=useRef(null);
  function reset(board) {clock.current=null;setStart(null);setMessage('');setRound(board);}
  function practice(state) {
    reset({state,moves:[],history:[],ranked:false});if(onNavigate)onNavigate('play',id);else location.hash='play/'+id;
  }
  function turn(move) {
    const next=puzzle.apply(round.state,move),now=performance.now();
    if(!clock.current && round.ranked){clock.current={at:now,player:player?.trim()||'我'};setStart(now);}
    let ranked=round.ranked;
    if(puzzle.isSolved(next)) {
      if(ranked && clock.current) {
        const ms=Math.max(0,now-clock.current.at);
        onRecord?.({puzzle:id,ms,mode:'virtual',
          player:clock.current.player,scramble:round.moves.join(' '),penalty:'OK'});
        setMessage('已还原 · '+formatTime(ms));ranked=false;
      } else setMessage('已还原');
      clock.current=null;setStart(null);
    }
    setRound({...round,state:next,history:[...round.history,move],ranked,transition:{from:round.state,to:next,move}});
  }
  if(tab==='learn') return <Tutorial puzzle={puzzle} practice={practice}/>;
  if(tab==='solve') return <Solver puzzle={puzzle} practiceState={round.state}/>;
  return <div className="work-grid puzzle-workbench">
    <Card className="panel puzzle-stage"><div className="section-top"><h2>{puzzle.title}练习</h2><Time start={start}/></div>
      <Model puzzle={puzzle} state={round.state} onTurn={turn} transition={round.transition}/>
      <p className="hint">{puzzle.id==='222'?'拖动查看各面，轻点可见面顺时针转一层。':'拖动查看背面，点尖顶轻转一尖，点倒三角轴心转动整层。'}</p>
      <p role="status">{message || (round.ranked?'首次转动开始计时，复原后记入本机成绩。':'自由练习')}</p>
    </Card>
    <Card className="panel"><h2>转动与打乱</h2><p className="hint">{puzzle.id==='222'?'正视对应面判断转向。带撇号逆转，2 表示半圈。':'从对应顶点向内看，大写转整层，小写转尖顶。带撇号逆转 120°。'}</p>
      <div className="puzzle-controls">{puzzle.moveNames.map(m=><Button key={m} aria-label={'转动 '+m} onClick={()=>turn(m)}>{m}</Button>)}</div>
      <div className="inline-controls"><Button className="primary" onClick={()=>reset(newRound(puzzle))}>重新打乱</Button>
        <Button disabled={!round.history.length} onClick={()=>{
          const hist=round.history.slice(),move=hist.pop();
          const back=inverse([move])[0], next=puzzle.apply(round.state,back);
          reset({...round,state:next,history:hist,ranked:false,transition:{from:round.state,to:next,move:back}});
        }}>撤销</Button>
        <Button onClick={()=>practice(puzzle.solved)}>从复原态练习</Button></div>
      {round.moves.length>0&&<p className="puzzle-formula"><strong>本局打乱</strong>　{round.moves.join(' ')}</p>}
      {round.history.length>0&&<p className="puzzle-formula"><strong>已转 {round.history.length} 步</strong>　{round.history.join(' ')}</p>}
    </Card>
  </div>;
}
export default function PuzzleWorkbench(props) {return <Workbench key={props.id} {...props}/>;}
