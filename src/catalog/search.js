// Exact bounded-memory meet-in-the-middle search for colour-only inputs.
// The reverse table records only verified states, never approximate hashes.
const TABLE_BYTES=6*1024*1024;
const MEMO_BYTES=3*1024*1024;
const gcd=(a,b)=>b?gcd(b,a%b):a;
function powerCycles(cycles,power) {
  const out=[];
  for(const cycle of cycles) {
    const n=cycle.length,shift=((power%n)+n)%n;
    if(!shift)continue;
    const count=gcd(n,shift);
    for(let root=0;root<count;root++) {
      const part=[];
      let i=root;
      do{part.push(cycle[i]);i=(i+shift)%n;}while(i!==root);
      out.push(part);
    }
  }
  return out;
}
function compile(model) {
  const n=model.solved.length,orbits=Object.values(model.pieces),which=new Uint16Array(n);
  orbits.forEach((slots,i)=>{for(const s of slots)for(const j of s)which[j]=i;});
  const maxMoved=new Uint32Array(Math.max(1,orbits.length));
  const moves=[],disjoint=[];
  const supports=model.selectable.map(face=>new Set(model.turns[face].flat()));
  for(const [faceNo,face] of model.selectable.entries()){
    disjoint[faceNo]=supports.map(s=>![...s].some(i=>supports[faceNo].has(i)));
    const base=model.turns[face];
    const order=base.reduce((v,c)=>v/gcd(v,c.length)*c.length,1);
    const offset=moves.length;
    for(let k=1;k<order;k++) {
      const power=k>order/2?k-order:k,cycles=powerCycles(base,power);
      const counts=new Uint32Array(maxMoved.length);
      const blocks=cycles.map(indices=>{
        const orbit=which[indices[0]];
        counts[orbit]+=indices.length;
        return {indices,orbit};
      });
      counts.forEach((v,i)=>{if(v>maxMoved[i])maxMoved[i]=v;});
      moves.push({face:faceNo,token:[face,power],blocks,back:offset+order-k-1});
    }
  }
  return {moves,which,maxMoved,disjoint};
}
function rotate(state,move,goal,wrong) {
  for(const {indices,orbit} of move.blocks) {
    let carried=state[indices[indices.length-1]],delta=0;
    for(const pos of indices) {
      const prev=state[pos];
      if(wrong)delta+=(carried!==goal[pos])-(prev!==goal[pos]);
      state[pos]=carried;carried=prev;
    }
    if(wrong)wrong[orbit]+=delta;
  }
}
function packed(state) {
  // Spread in small chunks so even a very large model fits JS argument limits.
  let text='';
  for(let i=0;i<state.length;i+=1024)text+=String.fromCharCode(...state.subarray(i,i+1024));
  return text;
}
function reverseTable(model,a,b,moves,deadline) {
  const storage=model.palette.length<=256?Uint8Array:Uint16Array;
  const state=new storage(b);
  const target=packed(state),start=packed(new storage(a));
  const nodes=[{key:target,parent:-1,back:-1,depth:0}],lookup=new Map([[target,0]]);
  const limit=Math.max(1,Math.min(36000,Math.floor(TABLE_BYTES/(2*a.length+256))));
  let completed=0,begin=0,exhausted=false,partial=false;
  while(begin<nodes.length&&!partial&&completed<5) {
    const end=nodes.length;
    for(let i=begin;i<end&&!partial;i++){
      if(Date.now()>=deadline){partial=true;break;}
      const node=nodes[i];
      for(let j=0;j<state.length;j++)state[j]=node.key.charCodeAt(j);
      for(let m=0;m<moves.length;m++) {
        rotate(state,moves[m]);const next=packed(state);rotate(state,moves[moves[m].back]);
        if(lookup.has(next))continue;
        if(nodes.length>=limit){partial=true;break;}
        lookup.set(next,nodes.length);
        nodes.push({key:next,parent:i,back:moves[m].back,depth:completed+1});
        if(next===start){partial=true;break;}
      }
    }
    if(!partial){
      completed++;
      if(end===nodes.length)exhausted=true;
      begin=end;
    }
  }
  function suffix(index) {
    const path=[];
    for(let i=index;nodes[i].parent>=0;i=nodes[i].parent)path.push(moves[nodes[i].back].token);
    return path;
  }
  return {nodes,lookup,suffix,completed,exhausted,start:lookup.get(start)};
}
export function searchCatalog(model,a,b,budgetMs) {
  const started=Date.now();
  const deadline=started+budgetMs;
  const {moves,which,maxMoved,disjoint}=compile(model);
  const reverse=reverseTable(model,a,b,moves,started+Math.min(450,budgetMs*.23));
  if(reverse.start!==undefined)return reverse.suffix(reverse.start);
  if(reverse.exhausted)throw Error('已穷尽目标所在的可达分量，起点无法转到此目标。');
  const state=model.palette.length<=256?new Uint8Array(a):new Uint16Array(a);
  const wrong=new Int32Array(maxMoved.length);
  for(let j=0;j<a.length;j++)if(a[j]!==b[j])wrong[which[j]]++;
  function bound(){
    let h=0;
    for(let i=0;i<wrong.length;i++){
      if(!wrong[i])continue;
      if(!maxMoved[i])throw Error('不可移动的位置与目标颜色不一致。');
      h=Math.max(h,Math.ceil(wrong[i]/maxMoved[i]));
    }
    return h;
  }
  const trail=[];
  const memoLimit=Math.max(1,Math.min(18000,Math.floor(MEMO_BYTES/(2*a.length+192))));
  let visited=0,answer;
  function visit(left,last,memo){
    if((visited++&63)===0&&Date.now()>=deadline)
      throw Error('本轮搜索时间已到，尚未找到路径。可延长时间或选择持续搜索。');
    if(bound()>left)return false;
    const key=packed(state),hit=reverse.lookup.get(key);
    if(hit!==undefined&&reverse.nodes[hit].depth<=left){
      answer=trail.map(i=>moves[i].token).concat(reverse.suffix(hit));return true;
    }
    if(left<=reverse.completed||!left)return false;
    // Last face is part of the context because it constrains successor order.
    const memoKey=key+String.fromCharCode(last+1);
    if((memo.get(memoKey)??-1)>=left)return false;
    if(memo.size<memoLimit)memo.set(memoKey,left);
    for(let i=0;i<moves.length;i++){
      const op=moves[i];
      if(op.face===last || (last>=0 && op.face<last && disjoint[op.face][last]))continue;
      rotate(state,op,b,wrong);trail.push(i);
      if(visit(left-1,op.face,memo))return true;
      trail.pop();rotate(state,moves[op.back],b,wrong);
    }
    return false;
  }
  for(let depth=Math.max(bound(),reverse.completed+1);;depth++){
    if(visit(depth,-1,new Map()))return answer;
  }
}
