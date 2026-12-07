import React,{useEffect,useRef,useState} from 'react';
import {Button,GlassCard,Segments,Select} from '../ui.jsx';
import {supportsBigCube} from './advanced-solvers.js';
import Board from './Board.jsx';
import {applyAll,scrambleModel,same,inverse,notation} from './engine.js';
const opt=(value,label=value)=>({value,label});
const labels={正阶:'分别观察中心块、棱组和角块。先用单层转动观察同一棱组，再试第二层；复原时先建中心、配棱，最后处理降阶后的局面。',立方异形:'先找出转轴穿过面、角还是棱。每次只转一层，观察哪些贴纸作为同一块移动。',四面体:'固定一个三角面作为底面，跟踪同一顶点附近的块，再比较相邻三角面。',八面体:'选定一对相邻三角面，辨认会随面转动的棱、角和中心区域。',十二面体:'先固定一个五边形面，逐圈识别邻面与共享棱。保持参照面方向，避免在多面展开图上看错邻面。',长方体:'方形截面允许四分之一圈；矩形截面的动作标为 ²，表示只能半转。本模型使用保持长方体外形的转法。',二十面体:'从一个三角面开始，记住共享顶点的面序；对照每次转动后的邻接关系。'};
export default function CatalogWorkbench({model,row,tab,onRecord,player}){
  const specialized=!!model.stabilizer || !!model.colorChain || supportsBigCube(model);
  const [history,setHistory]=useState(()=>scrambleModel(model,8));
  const [position,setPosition]=useState(history.length);
  const [mix,setMix]=useState(history);
  const [ranked,setRanked]=useState(true);
  const [reverse,setReverse]=useState(false),started=useRef(null);
  const [source,setSource]=useState(()=>({state:applyAll(model,model.solved,history),trace:history}));
  const [goal,setGoal]=useState(()=>({state:model.solved,trace:[]}));
  const [side,setSide]=useState('A'),[color,setColor]=useState('0'),[face,setFace]=useState('-1');
  const [budget,setBudget]=useState('4000'),[busy,setBusy]=useState(false),[error,setError]=useState(''),worker=useRef(null);
  const [solution,setSolution]=useState(null),[step,setStep]=useState(0),[playing,setPlaying]=useState(false);
  const [lessonStep,setLessonStep]=useState(0);
  const [first,second]=model.selectable;const demonstration=[[first,1],[second||first,-1],[first,-1]];
  const trace=history.slice(0,position),state=applyAll(model,model.solved,trace);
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
    const next=[...trace,op];setHistory(next);setPosition(next.length);
    if(ranked){
      const now=performance.now();if(started.current===null)started.current=now;
      if(same(applyAll(model,state,[op]),model.solved)){
        onRecord({puzzle:row.id,mode:'virtual',player:player.trim()||'我',ms:now-started.current,scramble:mix.map(notation).join(' ')});setRanked(false);started.current=null;
      }
    }
  }
  function reset(next,competition){setHistory(next);setPosition(next.length);setMix(next);setRanked(competition);started.current=null;}
  function solve(){
    cancel();setError('');setSolution(null);setPlaying(false);setStep(0);setBusy(true);
    const w=import.meta.env.DEV?new Worker(new URL('./catalog-worker.js',import.meta.url),{type:'module'}):new Worker(new URL('./catalog-worker.js',import.meta.url));worker.current=w;
    w.onmessage=({data})=>{cancel();if(data.error)setError(data.error);else setSolution({a:source.state,b:goal.state,moves:data.moves});};
    w.onerror=()=>{cancel();setError('求解模块加载失败。');};
    w.postMessage({model,a:source.state,b:goal.state,options:{traceA:source.trace,traceB:goal.trace,budgetMs:Number(budget)}});
  }
  if(tab==='learn')return <GlassCard className="panel"><h2>{row.name} · 转法与复原练习</h2><p>{labels[row.family]}</p><p>本例用 {first} 与 {second} 两个转层。先从右边读打乱公式，检查最后一步，再以相反方向复原。展开图按固定视角展示。</p>
    <p className="scramble"><strong>练习打乱</strong><code>{demonstration.map(notation).join(' ')}</code><strong>还原公式</strong><code>{inverse(demonstration).map(notation).join(' ')}</code></p>
    <Board model={model} state={applyAll(model,model.solved,demonstration.concat(inverse(demonstration).slice(0,lessonStep)))}/>
    <div className="inline-controls"><Button disabled={!lessonStep} onClick={()=>setLessonStep(lessonStep-1)}>上一步</Button><span>{lessonStep} / {demonstration.length}</span><Button disabled={lessonStep===demonstration.length} onClick={()=>setLessonStep(lessonStep+1)}>下一步</Button><Button onClick={()=>setLessonStep(0)}>重播例题</Button></div></GlassCard>;
  if(tab==='solve')return <div className="work-grid"><GlassCard className="panel"><h2>手工录入</h2>
    <Segments options={[opt('A','起点 A'),opt('B','目标 B')]} value={side} onValueChange={setSide} aria-label="编辑局面"/>
    <div className="inline-controls"><Select aria-label="涂色" value={color} onValueChange={setColor} items={model.faceNames.map((n,i)=>opt(String(i),'颜色 '+n))}/><span className="paint-sample" style={{background:model.palette[Number(color)]}}/><Select aria-label="放大面" value={face} onValueChange={setFace} items={[opt('-1','展开全部面'),...model.faceNames.map((n,i)=>opt(String(i),'放大 '+n))]}/></div>
    <Board model={model} state={edit.state} face={Number(face)} paint={i=>{const c=edit.state.slice();c[i]=Number(color);assign({state:c,trace:null});}}/>
    <div className="inline-controls"><Button onClick={()=>assign({state,trace})}>载入练习局面</Button><Button onClick={()=>assign({state:model.solved,trace:[]})}>填为标准态</Button>{side==='B'&&<Button onClick={()=>assign(source)}>复制起点 A</Button>}</div>
    <p className="hint">{specialized?'本机可按块的位置和朝向构造解法。高阶公式可能较长，可跳至末步。':'手工局面采用限时搜索。较深局面可能超时；从练习载入的局面保留完整动作，可直接构造路径。'}</p>
    {(!specialized||model.colorChain)&&<Select value={budget} aria-label="搜索时限" onValueChange={setBudget} items={[opt('4000','4 秒'),opt('20000','20 秒'),opt('90000','90 秒')]}/>}
    <div className="inline-controls"><Button disabled={busy} onClick={solve}>计算 A → B</Button>{busy&&<Button onClick={cancel}>取消</Button>}</div>{error&&<p role="alert">{error}</p>}</GlassCard>
    <GlassCard className="panel"><h2>步骤回放</h2><Board model={model} state={solution?(step===solution.moves.length?solution.b:applyAll(model,solution.a,solution.moves.slice(0,step))):edit.state}/>
    {solution&&<><p>{step} / {solution.moves.length} 步 · {step===solution.moves.length?'已到达目标 B':'下一步 '+notation(solution.moves[step])}</p><div className="inline-controls"><Button disabled={!step} onClick={()=>{setPlaying(false);setStep(step-1);}}>上一步</Button><Button onClick={()=>{if(step===solution.moves.length)setStep(0);setPlaying(!playing);}}>{playing?'暂停':'播放'}</Button><Button disabled={step===solution.moves.length} onClick={()=>{setPlaying(false);setStep(step+1);}}>下一步</Button><Button onClick={()=>{setPlaying(false);setStep(solution.moves.length);}}>末步</Button></div><details><summary>完整公式</summary><code>{solution.moves.map(notation).join(' ')||'零步'}</code></details></>}</GlassCard></div>;
  return <div className="work-grid"><GlassCard className="panel"><h2>{row.name}展开图</h2><Board model={model} state={state}/><p className="hint">{model.faceNames.length} 个面 · {state.length} 片 · {same(state,model.solved)?'已复原':'练习中'}</p></GlassCard>
    <GlassCard className="panel"><h2>转层</h2><Segments options={[opt('cw','正转'),opt('ccw','逆转')]} value={reverse?'ccw':'cw'} onValueChange={v=>setReverse(v==='ccw')} aria-label="转动方向"/>
    <div className="inline-controls turn-list">{model.selectable.map(name=><Button key={name} onClick={()=>move([name,reverse?-1:1])}>{name}</Button>)}</div>
    <div className="inline-controls"><Button disabled={position===0} onClick={()=>{setRanked(false);setPosition(position-1);}}>撤销</Button><Button disabled={position===history.length} onClick={()=>{setRanked(false);setPosition(position+1);}}>重做</Button><Button onClick={()=>reset(scrambleModel(model,8),true)}>重新打乱</Button><Button onClick={()=>reset([],false)}>复位</Button></div><p className="scramble"><strong>打乱公式</strong><code>{mix.map(notation).join(' ')||'标准态'}</code></p></GlassCard></div>;
}
