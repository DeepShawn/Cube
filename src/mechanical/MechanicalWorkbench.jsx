import React,{useEffect,useRef,useState} from 'react';
import {Button,Card,ColorPalette,Select,Segments,FACE_COLORS} from '../ui.jsx';
import {formatTime} from '../records.js';
import {mechanical,mechanicalInverse,bandLabels,cornerNames,teeth} from './rules.js';
import PuzzleScene from '../motion/PuzzleScene.jsx';
import {builtinScenes} from '../motion/builtins.js';
import {rearrange,useReplayTurn} from '../motion/useTurnAnimation.js';
import './mechanical.css';
import MechanismScene from '../motion/MechanismScene.jsx';

const faceText={U:'上白',R:'右红',F:'前绿',D:'底黄',L:'左橙',B:'后蓝'};
const opt=(value,label)=>({value,label});
const marks=state=>bandLabels(state).marked;
function Board({p,state,paint,edit,transition,onTurn,focus}) {
 if(p.id==='gearshift')return <MechanismScene id={p.id} state={state} onPick={edit} transition={transition} onTurn={onTurn}/>;
 return <PuzzleScene scene={builtinScenes.band222} palette={FACE_COLORS} state={state} title={p.name}
   transition={transition} marks={marks} onTurn={onTurn} onPick={paint} focus={focus}/>;
}
function Playback({p,start,moves,end}) {
 const [step,setStep]=useState(0),[playing,setPlaying]=useState(false);
 const state=moves.slice(0,step).reduce(p.apply,start);
 const transition=useReplayTurn(step,moves,state,move=>mechanicalInverse([move])[0]);
 useEffect(()=>{if(!playing)return;if(step>=moves.length){setPlaying(false);return;}
   const timer=setTimeout(()=>setStep(s=>s+1),720);return()=>clearTimeout(timer);
 },[playing,step,moves.length]);
 const go=s=>{setPlaying(false);setStep(s);};
 return <><Board p={p} state={state} transition={transition}/>
   <p aria-live="polite">{step} / {moves.length}　{step===moves.length?end:step?'刚完成 '+moves[step-1]:'起点'}</p>
   <div className="inline-controls"><Button disabled={!step} onClick={()=>go(step-1)}>上一步</Button>
   <Button disabled={!moves.length} onClick={()=>{if(step===moves.length)setStep(0);setPlaying(!playing);}}>{playing?'暂停':'播放'}</Button>
   <Button disabled={step===moves.length} onClick={()=>go(step+1)}>下一步</Button><Button onClick={()=>go(moves.length)}>末步</Button></div>
   <p className="machine-seq">{moves.join(' ')||'零步'}</p></>;
}
function Learn({p,practice}) {
 const [index,setIndex]=useState('0'),example=p.lessons[Number(index)];
 const initial=mechanicalInverse(example.algorithm).reduce(p.apply,p.solved);
 return <div className="work-grid"><Card className="panel"><h2>机构与复原</h2>
   <Select aria-label="选择课程" items={p.lessons.map((s,i)=>opt(String(i),(i+1)+' · '+s.title))} value={index} onValueChange={setIndex}/>
   <h3>{example.title}</h3><ol className="puzzle-steps">{example.steps.map(s=><li key={s}>{s}</li>)}</ol>
   <p className="machine-seq">{example.algorithm.join(' ')}</p><Button onClick={()=>practice(initial)}>接手示例</Button>
   <p><a href={p.url} target="_blank" rel="noreferrer">机构与可达状态资料 ↗</a></p></Card>
   <Card className="panel"><h2>公式演示</h2><Playback key={index} p={p} start={initial} moves={example.algorithm} end="示例已还原"/></Card></div>;
}
function Solver({p,state}) {
 const [a,setA]=useState(state),[b,setB]=useState(p.solved),[side,setSide]=useState('A'),[color,setColor]=useState('U');
 const [res,setRes]=useState(null),[error,setError]=useState(''),serial=useRef(0);
 const before=side==='A'?a:b;
 const [gear,setGear]=useState(0),[focus,setFocus]=useState('-1');
 function edit(s){(side==='A'?setA:setB)(s);setRes(null);setError('');}
 function change(i,v){edit(before.slice(0,i)+v+before.slice(i+1));}
 function calculate(){try{const aErr=p.validate(a),bErr=p.validate(b);if(aErr||bErr)throw Error((aErr?'起点 A：':'目标 B：')+(aErr||bErr));
   setRes({id:++serial.current,start:a,moves:p.solve(a,b)});setError('');
  }catch(e){setRes(null);setError(e.message);}}
 return <div className="work-grid"><Card className="panel"><h2>{p.id==='band222'?'录入六面':'录入八个齿位'}</h2>
  <Segments aria-label="选择录入局面" options={[opt('A','起点 A'),opt('B','目标 B')]} value={side} onValueChange={setSide}/>
  {p.id==='band222'?<><p className="hint">A 块位于左下棱，白上绿前。起点、目标始终保持相同的参考方向。</p>
    <ColorPalette value={color} onValueChange={setColor} options={[...'URFDLB'].map(f=>({
      value:f,label:faceText[f].slice(-1),color:FACE_COLORS[f],
    }))}/></>:
    <p className="hint">依次读 URF 等八个角。用复原时的齿标作零位，每个角正视自身标记，顺时针计齿。</p>}
  {p.id==='gearshift'?
    <div className="inline-controls"><Select aria-label="选择齿轮" value={String(gear)} onValueChange={v=>setGear(Number(v))}
      items={cornerNames.map((name,i)=>opt(String(i),name+' · '+teeth[i]+' 齿'))}/>
      <Select aria-label="齿位" value={before[gear]} onValueChange={value=>change(gear,value)}
        items={Array.from({length:teeth[gear]},(_,i)=>opt(String(i),'第 '+i+' 齿'))}/></div>:
    <Select aria-label="录入视角" value={focus} onValueChange={setFocus}
      items={[opt('-1','立体全览'),...[...'URFDLB'].map((f,i)=>opt(String(i),faceText[f]))]}/>}
  <Board p={p} state={before} paint={i=>change(i,color)} edit={setGear} focus={Number(focus)}/>
  <div className="inline-controls"><Button onClick={()=>edit(p.solved)}>填为复原态</Button><Button onClick={()=>edit(state)}>载入练习局面</Button>
   {side==='B'&&<><Button onClick={()=>edit(a)}>复制起点 A</Button><Button onClick={()=>edit(mechanicalInverse(p.lessons[1].algorithm).reduce(p.apply,p.solved))}>载入示例目标</Button></>}
  </div><div className="inline-controls"><Button className="primary" onClick={calculate}>计算 A → B</Button></div>
  {error&&<p role="alert" className="error">{error}</p>}</Card><Card className="panel"><h2>{res?'解法回放':'局面预览'}</h2>
  {res?<Playback key={res.id} p={p} start={res.start} moves={res.moves} end="已到达目标 B"/>:<Board p={p} state={before}/>}</Card></div>;
}
function makeRound(p) {
 const moves=p.scramble();return {moves,state:moves.reduce(p.apply,p.solved),history:[],ranked:true,known:true};
}
function Bench({id,tab,player,onRecord,onNavigate}) {
 const p=mechanical(id);
 const [round,setRound]=useState(()=>makeRound(p)),[message,setMessage]=useState(''),[time,setTime]=useState(0);
 const clock=useRef(null);
 useEffect(()=>{
   if(!clock.current)return;
   const timer=setInterval(()=>{if(clock.current)setTime(performance.now()-clock.current.t);},74);
   return()=>clearInterval(timer);
 },[round]);
 function clear(r){clock.current=null;setTime(0);setRound(r);setMessage('');}
 function practice(s){clear({moves:[],state:s,history:[],ranked:false,known:s===p.solved});onNavigate?.('play',id);}
 function resetPuzzle(shuffle){
   const next=shuffle?makeRound(p):{moves:[],state:p.solved,history:[],ranked:false,known:true};
   const reverse=round.known?mechanicalInverse([...round.moves,...round.history]):null;
   clear({...next,transition:rearrange(round.state,p.solved,reverse,next.moves,p.apply)});
 }
 function move(m) {
   if(!p.legal(round.state,m))return;
   const now=performance.now(),next=p.apply(round.state,m);let ranked=round.ranked;
   if(ranked&&!clock.current)clock.current={t:now,player:player?.trim()||'我'};
   if(next===p.solved) {
     if(ranked&&clock.current){const ms=now-clock.current.t;setTime(ms);
       onRecord?.({puzzle:id,penalty:'OK',player:clock.current.player,ms,scramble:round.moves.join(' '),mode:'virtual'});
     }
     ranked=false;clock.current=null;setMessage('已还原');
   }else setMessage('');
   setRound({...round,state:next,history:[...round.history,m],ranked,transition:{from:round.state,to:next,move:m}});
 }
 if(tab==='learn')return <Learn p={p} practice={practice}/>;
 if(tab==='solve')return <Solver p={p} state={round.state}/>;
 return <div className="work-grid"><Card className="panel"><div className="section-top"><h2>{p.name}</h2><span className="mono">{formatTime(time)}</span></div>
  <Board p={p} state={round.state} transition={round.transition} onTurn={move}/><p role="status">{message||(round.ranked?'首次转动开始计时。':'自由练习')}</p>
  <p className="hint">{p.id==='band222'?'相同字母是同一实体连块，锁住的转轴会切开相连的角。':'拖动查看八个角。大齿轮与小齿轮向相反方向旋转。'}</p></Card>
  <Card className="panel"><h2>机构操作</h2><p className="hint">{p.id==='band222'?'固定下左连块，使用 U、R；半转算一步。':'A 表示整机啮合。面字母表示沿该轴拉开，转指定半部，再合上。每次点击走一齿，′ 反向。'}</p>
  <div className="inline-controls">{p.moves.map(m=><Button key={m} disabled={!p.legal(round.state,m)} aria-label={'转动 '+m} onClick={()=>move(m)}>{m}</Button>)}</div>
  <div className="inline-controls"><Button className="primary" onClick={()=>resetPuzzle(true)}>重新打乱</Button><Button onClick={()=>resetPuzzle(false)}>从复原态练习</Button>
   <Button disabled={!round.history.length} onClick={()=>{const h=round.history.slice(),last=h.pop();
     const back=mechanicalInverse([last])[0],next=p.apply(round.state,back);
     clear({...round,state:next,history:h,ranked:false,transition:{from:round.state,to:next,move:back}});
   }}>撤销</Button></div>
  <p className="machine-seq">打乱　{round.moves.join(' ')||'标准态'}</p>{!!round.history.length&&<p className="machine-seq">已转　{round.history.join(' ')}</p>}</Card></div>;
}
export default function MechanicalWorkbench(props){return <Bench key={props.id} {...props}/>;}
