import { pyraminx, decodePyraminx } from './pyraminx.js';

const moves = ['U',"U'",'L',"L'",'R',"R'",'B',"B'"];
const operations = moves.map(m => decodePyraminx(pyraminx.apply(pyraminx.solved,m)));
const centerCount = 81;
const edgeCount = 11520; // 6!/2 even permutations × 2^5 edge orientations
let tables;
function encodeEdges(perm, flips) {
  return perm.reduce((code, piece, i) => code | ((2*piece+flips[i]) << (4*i)), 0);
}
function turnEdges(code, movement) {
  let result=0;
  for(let i=0;i<6;i++) {
    const piece = (code >>> (4*movement.perm[i])) & 15;
    result |= (piece ^ movement.flips[i]) << (4*i);
  }
  return result;
}
function buildTables() {
  const home = encodeEdges([0,1,2,3,4,5],[0,0,0,0,0,0]);
  const edgeIds = new Map([[home,0]]);
  const codes=[home];
  const edges = new Uint16Array(edgeCount*8);
  for(let i=0;i<codes.length;i++) {
    for(let m=0;m<8;m++) {
      const next=turnEdges(codes[i],operations[m]);
      if(!edgeIds.has(next)) { edgeIds.set(next,codes.length); codes.push(next); }
      edges[8*i+m]=edgeIds.get(next);
    }
  }
  if(codes.length!==edgeCount) throw Error('金字塔棱块状态表不完整。');
  const centers=new Uint8Array(centerCount*8);
  for(let c=0;c<centerCount;c++) {
    for(let m=0;m<8;m++) {
      const unit=3**Math.floor(m/2);
      const old=Math.floor(c/unit)%3;
      const turned=(old+(m%2===0?1:2))%3;
      centers[8*c+m]=c+(turned-old)*unit;
    }
  }

  const count=edgeCount*centerCount;
  const distance=new Uint8Array(count).fill(255);
  // A single table records the exact number of large turns to the origin.
  const queue=new Uint32Array(count);
  let used=1;
  distance[0]=0;
  for(let head=0;head<used;head++) {
    const state=queue[head];
    const e=Math.floor(state/centerCount)*8,c=state%centerCount*8;
    for(let m=0;m<8;m++) {
      const next=edges[e+m]*centerCount+centers[c+m];
      if(distance[next]===255) { distance[next]=distance[state]+1;queue[used++]=next; }
    }
  }
  if(used!==count) throw Error('金字塔状态表未覆盖全部局面。');
  return {edgeIds, edges, centers, distance};
}
export function solvePyraminx(a,b) {
  const start=decodePyraminx(a),goal=decodePyraminx(b);
  if(a===b) return [];
  const idx=start.perm.map(piece=>goal.perm.indexOf(piece));
  const flips=start.flips.map((flip,i)=>flip^goal.flips[idx[i]]);
  const edge=encodeEdges(idx,flips);
  const center=start.centers.reduce((s,c,i)=>s+((c-goal.centers[i]+3)%3)*3**i,0);
  if(!tables) tables=buildTables();
  const {edgeIds,edges,centers,distance}=tables;
  let state=edgeIds.get(edge)*centerCount+center;
  const result=[];
  while(state!==0) {
    const e=Math.floor(state/centerCount)*8,c=state%centerCount*8;
    let found=false;
    for(let m=0;m<8;m++) {
      const next=edges[e+m]*centerCount+centers[c+m];
      if(distance[next]===distance[state]-1) {
        result.push(moves[m]); state=next; found=true; break;
      }
    }
    if(!found) throw Error('未找到通往目标的转动。');
  }
  const preview=result.reduce(pyraminx.apply,a);
  const tips=decodePyraminx(preview).tips;
  for(const [i,tip] of tips.entries()) {
    const turn=(goal.tips[i]-tip+3)%3;
    if(turn) result.push('ulrb'[i]+(turn===2?"'":''));
  }
  if(result.reduce(pyraminx.apply,a)!==b) throw Error('金字塔回放未到达目标。');
  return result;
}
