import {add, center, cross, dot, scale, unit, vertices} from './geometry.js';

export const lens = 3.15;
export const plateInset = .86;
export const inert = {point:v=>v,normal:v=>v};
export const shade = (normal, across, above, forward) => Math.max(.47, Math.min(1.13,
  .78 + .15*dot(normal,forward) + .19*dot(normal,above) - .12*dot(normal,across)));

function inside(points,x,y) {
  let result=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [ax,ay]=points[i],[bx,by]=points[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)result=!result;
  }
  return result;
}
function overlap(a,b,x,y) {
  if(inside(a,x,y)&&inside(b,x,y))return [x,y];
  for(const point of a)if(inside(b,...point))return point;
  for(const point of b)if(inside(a,...point))return point;
  for(let i=0;i<a.length;i++){
    const [x,y]=a[i],[nx,ny]=a[(i+1)%a.length],dx=nx-x,dy=ny-y;
    for(let j=0;j<b.length;j++){
      const [u,v]=b[j],[nu,nv]=b[(j+1)%b.length],ex=nu-u,ey=nv-v;
      const denominator=dx*ey-dy*ex;
      if(Math.abs(denominator)<1e-9)continue;
      const s=((u-x)*ey-(v-y)*ex)/denominator;
      const t=((u-x)*dy-(v-y)*dx)/denominator;
      if(s>1e-6&&s<1-1e-6&&t>1e-6&&t<1-1e-6)return [x+s*dx,y+s*dy];
    }
  }
  return null;
}

// Resolve overlapping surfaces at a common camera ray. Center depth alone
// can hide a raised detail behind its own tilted backing plate.
export function surfaceOrder(tiles) {
  const sorted=tiles.filter(Boolean).sort((a,b)=>a.depth-b.depth);
  const bins=new Map(), behind=sorted.map(()=>[]);
  const marks=new Int32Array(sorted.length).fill(-1);
  const dense=sorted.length>2200, binSize=dense?10:5;
  const projected=sorted.map(tile=>{
    let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
    for(const [x,y] of tile.xy){
      left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
    }
    return {left,right,top,bottom,large:!dense||(right-left)*(bottom-top)>.025};
  });
  const order=(i,j)=>{
    const a=projected[i],b=projected[j];
    const left=Math.max(a.left,b.left),right=Math.min(a.right,b.right);
    const top=Math.max(a.top,b.top),bottom=Math.min(a.bottom,b.bottom);
    if(right-left<.00025||bottom-top<.00025)return;
    const aTile=sorted[i],bTile=sorted[j];
    const point=overlap(aTile.xy,bTile.xy,(left+right)/2,(top+bottom)/2);
    if(!point)return;
    const da=aTile.ray(...point),db=bTile.ray(...point);
    if(da<=0||db<=0)return;
    if(da>db+.000002)behind[j].push(i);
    else if(db>da+.000002)behind[i].push(j);
  };
  const cells=(box,visit)=>{
    for(let x=Math.floor(box.left*binSize);x<=Math.floor(box.right*binSize);x++)
      for(let y=Math.floor(box.top*binSize);y<=Math.floor(box.bottom*binSize);y++)visit(x*1024+y);
  };
  projected.forEach((box,i)=>{
    if(dense&&!box.large)return;
    cells(box,key=>{
      const list=bins.get(key)??[];
      for(const j of list)if(marks[j]!==i){marks[j]=i;order(i,j);}
      list.push(i);bins.set(key,list);
    });
  });
  if(dense)projected.forEach((box,i)=>{
    if(box.large)return;
    cells(box,key=>{
      for(const j of bins.get(key)??[])if(marks[j]!==i){marks[j]=i;order(i,j);}
    });
  });
  const result=[], done=new Uint8Array(sorted.length);
  function visit(i){
    if(done[i])return;
    done[i]=1;
    for(const j of behind[i])visit(j);
    result.push(sorted[i]);
  }
  for(let i=0;i<sorted.length;i++)visit(i);
  return result;
}

// Each colored plate sits on a block. A low-bevel collar exposes the dark
// plastic and recedes into the block, especially at the moving slice seams.
export function solidScene(scene, plateCount = scene.polygons.length) {
  if (scene.fills || scene.supports || plateCount > 1450) return scene;
  const supports = [];
  for (let i=0;i<plateCount;i++) {
    const outline = vertices(scene.polygons[i]), middle = center(outline), normal = scene.normals[scene.faceOf[i]];
    const rim = outline.map(p=>add(middle,scale(add(p,scale(middle,-1)),.992)));
    const lengths = rim.map((p,k)=>Math.hypot(...add(rim[(k+1)%rim.length],scale(p,-1))));
    const width = Math.min(...lengths.filter(n=>n>.00008));
    if (!Number.isFinite(width)) continue;
    const depth = Math.min(.19,width*.26/dot(normal,middle));
    const foot = rim.map(p=>scale(add(middle,scale(add(p,scale(middle,-1)),.93)),1-depth));
    for(let k=0;k<rim.length;k++) {
      const next=(k+1)%rim.length;
      if(lengths[k]<=.00008)continue;
      let n=unit(cross(add(rim[next],scale(rim[k],-1)),add(foot[k],scale(rim[k],-1))));
      if(dot(n,add(rim[k],scale(middle,-1)))<0)n=scale(n,-1);
      supports.push({slot:i,normal:n,points:[rim[k],rim[next],foot[next],foot[k]].flat()});
    }
  }
  return {...scene,supports};
}
