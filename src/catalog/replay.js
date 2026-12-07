import {applyRange} from './engine.js';

export function createReplay(model,{a,b,moves}) {
  const end=moves.length;
  const checkpoints=new Map([[0,a],[end,b]]);
  const stride=Math.max(128,Math.ceil(end/12));
  let current={step:0,state:a};
  return function stateAt(step) {
    if(!Number.isInteger(step)||step<0||step>end)throw RangeError('步数超出公式范围。');
    if(current.step===step)return current.state;
    if(checkpoints.has(step)){
      current={step,state:checkpoints.get(step)};
      return current.state;
    }
    let from=current.step,state=current.state;
    for(const [position,stored] of checkpoints) {
      if(Math.abs(position-step)<Math.abs(from-step)){from=position;state=stored;}
    }
    const forward=step>from;
    while(from!==step){
      const boundary=(forward?Math.floor(from/stride)+1:Math.ceil(from/stride)-1)*stride;
      const to=forward?Math.min(boundary,step):Math.max(boundary,step);
      state=applyRange(model,state,moves,from,to);
      if(to===boundary)checkpoints.set(to,state);
      from=to;
    }
    current={step,state};
    return state;
  };
}
