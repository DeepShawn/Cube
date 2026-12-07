import React,{useMemo,useState} from 'react';
import {Button,Disclosure,GlassCard,Input} from '../ui.jsx';
import Board from './Board.jsx';
import {notation} from './engine.js';
import {createReplay} from './replay.js';

function Formula({moves}) {
  const text=useMemo(()=>moves.map(notation).join(' ')||'零步',[moves]);
  return <code>{text}</code>;
}
function Jump({step,total,onJump}) {
  const [value,setValue]=useState('');
  const target=Number(value);
  return <form className="inline-controls" onSubmit={e=>{e.preventDefault();onJump(target);setValue('');}}>
    <Input aria-label="跳转步数" size="sm" style={{width:'9em'}} type="number" inputMode="numeric" step="1" min="0" max={total} placeholder={String(step)} value={value} onValueChange={setValue}/>
    <Button type="submit" disabled={value.trim()===''||!Number.isInteger(target)||target<0||target>total}>跳到此步</Button>
  </form>;
}
export default function Replay({model,solution,editState,step,setStep,playing,setPlaying}) {
  const frame=useMemo(()=>solution?createReplay(model,solution):null,[model,solution]);
  const total=solution?.moves.length??0;
  function jump(index){setPlaying(false);setStep(index);}
  return <GlassCard className="panel"><h2>步骤回放</h2>
    <Board model={model} state={frame?frame(step):editState}/>
    {solution&&<>
      <p>{step} / {total} 步 · {step===total?'已到达目标 B':'下一步 '+notation(solution.moves[step])}</p>
      <div className="inline-controls">
        <Button disabled={!step} onClick={()=>jump(step-1)}>上一步</Button>
        <Button disabled={!total} onClick={()=>{if(step===total)setStep(0);setPlaying(!playing);}}>{playing?'暂停':'播放'}</Button>
        <Button disabled={step===total} onClick={()=>jump(step+1)}>下一步</Button>
        <Button disabled={step===total} onClick={()=>jump(total)}>末步</Button>
      </div>
      {total>24&&<Jump step={step} total={total} onJump={jump}/>}
      <Disclosure title="完整公式"><Formula moves={solution.moves}/></Disclosure>
    </>}
  </GlassCard>;
}
