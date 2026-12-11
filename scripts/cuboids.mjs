import {buildScene} from '../src/motion/geometry.js';

// Rigid cuboids. A non-square layer may only turn 180 degrees without changing shape.
const sides=[
 ['U',[0,1,0],[1,0,0],[0,0,1],'#f5f3e9'],['R',[1,0,0],[0,0,-1],[0,-1,0],'#e94f42'],
 ['F',[0,0,1],[1,0,0],[0,-1,0],'#36aa79'],['D',[0,-1,0],[1,0,0],[0,0,-1],'#f8cd45'],
 ['L',[-1,0,0],[0,0,1],[0,-1,0],'#f0994e'],['B',[0,0,-1],[-1,0,0],[0,-1,0],'#568cdb']
];
const axis=v=>v.findIndex(x=>x!==0);
function rot(v,n,q){if(q===2)return v.map((x,i)=>n[i]!==0?x:-x);const d=v.reduce((s,x,i)=>s+x*n[i],0);return v.map((x,i)=>d*n[i]-n[(i+1)%3]*v[(i+2)%3]+n[(i+2)%3]*v[(i+1)%3]);}
export function cuboid(dims) {
 const [x,y,z]=dims;
 const offsets=[[z,0],[z+x,z],[z,z],[z,z+y],[0,z],[z+x+z,z]], factor=Math.min(755/(2*x+2*z),465/(2*z+y));
 const solved=[],polygons=[],slots=[],turns={},pieces={};
 for(const [f,[face,n,right,down]] of sides.entries()){
  const cols=dims[axis(right)],rows=dims[axis(down)],idx=axis(n);
  for(let v=0;v<rows;v++)for(let u=0;u<cols;u++){
   const p=n.map((a,i)=>a*(dims[idx]-1)+right[i]*(2*u-cols+1)+down[i]*(2*v-rows+1));
   solved.push(f);slots.push({p,n});
   const px=20+(offsets[f][0]+u)*factor,py=15+(offsets[f][1]+v)*factor;
   polygons.push([px,py,px+factor,py,px+factor,py+factor,px,py+factor].map(a=>Math.round(a*10)/10));
  }
 }
 const loc=new Map(slots.map(({p,n},i)=>[p+';'+n,i]));
 const piecesByPoint=new Map();
 slots.forEach(({p},i)=>{const k=p.join(',');if(!piecesByPoint.has(k))piecesByPoint.set(k,[]);piecesByPoint.get(k).push(i);});

 for(const [face,n,right,down]of sides){
  const a=axis(n),count=dims[a],quarter=dims[axis(right)]===dims[axis(down)];
  for(let layer=1;layer<=Math.ceil(count/2);layer++){
   if(layer*2===count+1&&n[a]<0)continue;
   const slice=count-2*layer+1, dest=slots.map(({p,n:normal},i)=>p[a]*n[a]===slice?loc.get(rot(p,n,quarter?1:2)+';'+rot(normal,n,quarter?1:2)):i);
   const visited=new Set(),cycles=[];
   for(let i=0;i<dest.length;i++){
    if(visited.has(i))continue;const c=[];let k=i;while(!visited.has(k)){if(!Number.isInteger(k))throw Error('cuboid permutation');c.push(k);visited.add(k);k=dest[k];}
    if(c.length>1)cycles.push(c);
   }if(cycles.length)turns[(layer===1?'':layer)+face+(quarter?'':'²')]=cycles;
  }
 }
 const cells=[...piecesByPoint.values()], cellOf=[];
 cells.forEach((cell,i)=>{
   if(cell.length===3){
     const [a,b,c]=cell.map(k=>slots[k].n);
     const det=a[0]*(b[1]*c[2]-b[2]*c[1])+a[1]*(b[2]*c[0]-b[0]*c[2])+a[2]*(b[0]*c[1]-b[1]*c[0]);
     if(det<0)[cell[1],cell[2]]=[cell[2],cell[1]];
   }
   for(const k of cell)cellOf[k]=i;
 });
 const parent=cells.map((_,i)=>i);
 function find(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i];}return i;}
 for(const cycles of Object.values(turns))for(const c of cycles)for(const k of c)parent[find(cellOf[k])]=find(cellOf[c[0]]);
 cells.forEach((cell,i)=>(pieces['orbit'+find(i)]??=[]).push(cell));
 const id='pg-cuboid-'+dims.join('x');
 const selectable=Object.keys(turns), touch=solved.map(()=> '');
 for(const move of selectable)for(const cycle of turns[move])for(const i of cycle){
   if(!touch[i] || move.replace('²','')===sides[solved[i]][0])touch[i]=move;
 }
 const around=[[-1,-1],[1,-1],[1,1],[-1,1]];
 const scene=buildScene({id, faceOf:solved, turns, touch,
   axes:sides.map(([,n])=>({axis:n,order:4})),
   hull:sides.map(([,n,r,d])=>around.flatMap(([a,b])=>n.map((v,i)=>(v+a*r[i]+b*d[i])*dims[i]))),
   polygons:slots.map(({p,n},i)=>{
     const [,,r,d]=sides[solved[i]];
     return around.flatMap(([a,b])=>p.map((v,j)=>v+n[j]+a*r[j]+b*d[j]));
   })});
 return {id,faceNames:sides.map(s=>s[0]),palette:sides.map(s=>s[4]),solved,polygons,turns,pieces,selectable,scene};
}
export const cuboidSizes=[[2,2,3],[2,2,4],[2,3,3],[3,3,4],[3,3,5],[3,4,5],[4,4,5],[4,4,6],[2,3,4]];
