import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Button,Card,Segments,Select} from '../ui.jsx';
import {supportsBigCube} from './advanced-solvers.js';
import PuzzleScene from '../motion/PuzzleScene.jsx';
import CatalogCourse from './Course.jsx';
import Replay from './Replay.jsx';
import {apply,applyAll,scrambleModel,same,notation} from './engine.js';
import {rearrange} from '../motion/useTurnAnimation.js';
const opt=(value,label=value)=>({value,label});
export default function CatalogWorkbench({model,row,tab,onRecord,player,onNavigate}){
  const specialized=!!model.stabilizer || !!model.colorChain || supportsBigCube(model);
  const [history,setHistory]=useState(()=>scrambleModel(model,8));
  const [position,setPosition]=useState(history.length);
  const [state,setState]=useState(()=>applyAll(model,model.solved,history));
  const [transition,setTransition]=useState(null);
  const [layer,setLayer]=useState(model.selectable[0]);
  const layers=useMemo(()=>model.selectable.map(name=>opt(name)),[model]);
  const [mix,setMix]=useState(history);
  const [ranked,setRanked]=useState(true);
  const [reverse,setReverse]=useState(false),started=useRef(null);
  const [source,setSource]=useState(()=>({state,trace:history}));
  const [goal,setGoal]=useState(()=>({state:model.solved,trace:[]}));
  const [side,setSide]=useState('A'),[color,setColor]=useState('0'),[face,setFace]=useState('-1');
  const [budget,setBudget]=useState('4000'),[busy,setBusy]=useState(false),[error,setError]=useState(''),worker=useRef(null);
  const [solution,setSolution]=useState(null),[step,setStep]=useState(0),[playing,setPlaying]=useState(false);
  const trace=useMemo(()=>position===history.length?history:history.slice(0,position),[history,position]);
  const edit=side==='A'?source:goal;
  function cancel(){worker.current?.terminate();worker.current=null;setBusy(false);}
  useEffect(()=>()=>worker.current?.terminate(),[]);
  useEffect(()=>{
    if(!playing||!solution)return;
    if(step>=solution.moves.length){setPlaying(false);return;}
    const t=setTimeout(()=>setStep(i=>i+1),650);return()=>clearTimeout(t);
  },[playing,step,solution]);
  function assign(value){cancel();setSolution(null);setPlaying(false);setError('');(side==='A'?setSource:setGoal)(value);}
  function move(op){
    const next=[...trace,op],nextState=apply(model,state,op);setState(nextState);setHistory(next);setPosition(next.length);
    setTransition({from:state,to:nextState,move:op});
    if(ranked){
      const now=performance.now();if(started.current===null)started.current=now;
      if(same(nextState,model.solved)){
        onRecord({puzzle:row.id,mode:'virtual',player:player.trim()||'我',ms:now-started.current,scramble:mix.map(notation).join(' ')});setRanked(false);started.current=null;
      }
    }
  }
  function seekHistory(delta){
    const [name,power]=history[delta>0?position:position-1];
    const op=[name,delta*power], next=apply(model,state,op);
    setState(next);setTransition({from:state,to:next,move:op});setPosition(position+delta);setRanked(false);
  }
  function reset(next,competition){
    const reverse=trace.slice().reverse().map(([name,power])=>[name,-power]);
    setTransition(rearrange(state,model.solved,reverse,next,(s,op)=>apply(model,s,op)));
    setState(applyAll(model,model.solved,next));setHistory(next);setPosition(next.length);setMix(next);setRanked(competition);started.current=null;
  }
  function solve(){
    cancel();setError('');setSolution(null);setPlaying(false);setStep(0);setBusy(true);
    const w=import.meta.env.DEV?new Worker(new URL('./catalog-worker.js',import.meta.url),{type:'module'}):new Worker(new URL('./catalog-worker.js',import.meta.url));worker.current=w;
    w.onmessage=({data})=>{cancel();if(data.error)setError(data.error);else setSolution({a:source.state,b:goal.state,moves:data.moves});};
    w.onerror=()=>{cancel();setError('求解模块加载失败。');};
    const {scene,polygons,...rules}=model;
    w.postMessage({model:rules,a:source.state,b:goal.state,options:{traceA:source.trace,traceB:goal.trace,budgetMs:Number(budget)}});
  }
  if(tab==='learn')return <CatalogCourse model={model} row={row} state={state}
    onPractice={moves=>{reset(moves,false);if(onNavigate)onNavigate('play',model.id);else location.hash='play/'+model.id;}}
    onSolve={()=>{cancel();setPlaying(false);setStep(0);setSolution(null);setError('');setSource({state,trace});setGoal({state:model.solved,trace:[]});setSide('A');if(onNavigate)onNavigate('solve',model.id);else location.hash='solve/'+model.id;}}/>;
  if(tab==='solve')return <div className="work-grid"><Card className="panel"><h2>手工录入</h2>
    <Segments options={[opt('A','起点 A'),opt('B','目标 B')]} value={side} onValueChange={setSide} aria-label="编辑局面"/>
    <div className="inline-controls"><Select aria-label="涂色" value={color} onValueChange={setColor} items={model.faceNames.map((n,i)=>opt(String(i),'颜色 '+n))}/><span className="paint-sample" style={{background:model.palette[Number(color)]}}/><Select aria-label="放大面" value={face} onValueChange={setFace} items={[opt('-1','立体全览'),...model.faceNames.map((n,i)=>opt(String(i),'放大 '+n))]}/></div>
    <PuzzleScene scene={model.scene} state={edit.state} palette={model.palette} title={row.name} focus={Number(face)}
      selectLabel={i=>model.faceNames[model.solved[i]]+' 面，当前颜色 '+model.faceNames[edit.state[i]]}
      onPick={i=>{const c=edit.state.slice();c[i]=Number(color);assign({state:c,trace:null});}}/>
    <div className="inline-controls"><Button onClick={()=>assign({state,trace})}>载入练习局面</Button><Button onClick={()=>assign({state:model.solved,trace:[]})}>填为标准态</Button>{side==='B'&&<Button onClick={()=>assign(source)}>复制起点 A</Button>}</div>
    <p className="hint">{specialized?'本机可按块的位置和朝向构造解法。高阶公式可能较长，可跳至末步。':'手工局面可选择限时或持续搜索。较深局面可能需要很长时间，计算期间可随时取消。从练习载入的局面保留完整动作，可以直接生成路径。'}</p>
    {(!specialized||model.colorChain)&&<Select value={budget} aria-label="搜索时限" onValueChange={setBudget} items={[opt('4000','4 秒'),opt('20000','20 秒'),opt('90000','90 秒'),opt('0','持续搜索（可取消）')]}/>}
    <div className="inline-controls"><Button disabled={busy} onClick={solve}>计算 A → B</Button>{busy&&<Button onClick={cancel}>取消</Button>}</div>{error&&<p role="alert">{error}</p>}</Card>
    <Replay model={model} solution={solution} editState={edit.state} step={step} setStep={setStep} playing={playing} setPlaying={setPlaying}/></div>;
  return <div className="work-grid"><Card className="panel"><h2>立体视图</h2><PuzzleScene scene={model.scene} title={row.name} state={state} palette={model.palette} transition={transition} onTurn={name=>move([name,reverse?-1:1])}/><p className="hint">拖动查看各面，点面片转层。{same(state,model.solved)?'已复原':'练习中'}</p></Card>
    <Card className="panel"><h2>转层</h2><Segments options={[opt('cw','正转'),opt('ccw','逆转')]} value={reverse?'ccw':'cw'} onValueChange={v=>setReverse(v==='ccw')} aria-label="转动方向"/>
    <div className="inline-controls turn-list">{(layers.length<=36?model.selectable:model.selectable.filter(name=>/^[URFDLB]$/.test(name))).map(name=><Button key={name} aria-label={'转动 '+name} onClick={()=>move([name,reverse?-1:1])}>{name}</Button>)}</div>
    {layers.length>36&&<div className="inline-controls"><Select aria-label="选择转层" items={layers} value={layer} onValueChange={setLayer}/><Button onClick={()=>move([layer,reverse?-1:1])}>转动选定层</Button></div>}
    <div className="inline-controls"><Button disabled={position===0} onClick={()=>seekHistory(-1)}>撤销</Button><Button disabled={position===history.length} onClick={()=>seekHistory(1)}>重做</Button><Button onClick={()=>reset(scrambleModel(model,8),true)}>重新打乱</Button><Button onClick={()=>reset([],false)}>复位</Button></div><p className="scramble"><strong>打乱公式</strong><code>{mix.map(notation).join(' ')||'标准态'}</code></p></Card></div>;
}
