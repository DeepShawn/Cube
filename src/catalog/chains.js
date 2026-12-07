// A base-and-strong-generating-set chain of the actual sticker permutation group.
// Each level fixes one more piece. Equal-coloured pieces may require backtracking.
const cached = new WeakMap();
function compile(model, turn) {
  const chain=model.colorChain;
  const identity=model.solved.map((_,i)=>i);
  const words=chain.words.map(word=>word.map(v=>[chain.names[Math.abs(v)-1],Math.sign(v)]));
  const inverseWords=words.map(w=>w.slice().reverse().map(([f,p])=>[f,-p]));
  const permutations=inverseWords.map(w=>w.reduce((s,m)=>turn(model,s,m),identity));
  const levels=chain.rows.map(([slots,paths])=>({slots, choices:paths.map(p=>{
    const indices=p.slice().reverse();
    const sourceIndices=indices.reduce((s,i)=>permutations[i].map(j=>s[j]),identity);
    return {sourceIndices,indices};
  })}));
  const result={levels,inverseWords};cached.set(model,result);return result;
}
export function colorChainSolve(model,from,to,turn,budgetMs) {
  const {levels,inverseWords}=cached.get(model)||compile(model,turn);
  const deadline=Date.now()+Math.max(2000,budgetMs);
  const steps=[];
  function visit(s,level){
    if(Date.now()>deadline)throw Error('同色块有多种排列，本轮计算已超时；可延长搜索。');
    if(level===levels.length)return s.every((v,i)=>v===to[i]);
    const {slots,choices}=levels[level];
    for(const {indices,sourceIndices} of choices){
      if(slots.some(i=>s[sourceIndices[i]]!==to[i]))continue;
      const next=indices.length?sourceIndices.map(j=>s[j]):s;
      steps.push(indices);
      if(visit(next,level+1))return true;steps.pop();
    }
    return false;
  }
  if(!visit(from,0))throw Error('当前机构无法由 A 转到 B，请核对持方和块的朝向。');
  const result=[];
  for(const path of steps)for(const i of path)for(const [f,p] of inverseWords[i]){
    const last=result[result.length-1], order=model.turns[f][0].length;
    let power=p;
    if(last && last[0]===f)power+=result.pop()[1];
    power=(power%order+order)%order;
    if(power)result.push([f,power>order/2?power-order:power]);
  }
  return result;
}
