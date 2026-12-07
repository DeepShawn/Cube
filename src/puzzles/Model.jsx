import React, {useRef,useState} from 'react';
import { FACE_COLORS } from '../ui.jsx';

export function palette(id) {
  return id==='222' ? FACE_COLORS : {F:FACE_COLORS.F, R:FACE_COLORS.R, L:FACE_COLORS.B, D:FACE_COLORS.D};
}
export function colorNames(id) {
  return id==='222' ? {U:'白',R:'红',F:'绿',D:'黄',L:'橙',B:'蓝'} : {F:'绿',R:'红',L:'蓝',D:'黄'};
}
const cubePlanes = [
  [[0,1,0],[1,0,0],[0,0,1]], [[1,0,0],[0,0,-1],[0,-1,0]],
  [[0,0,1],[1,0,0],[0,-1,0]], [[0,-1,0],[1,0,0],[0,0,-1]],
  [[-1,0,0],[0,0,1],[0,-1,0]], [[0,0,-1],[-1,0,0],[0,-1,0]],
];
function makeCube() {
  return cubePlanes.flatMap(([normal,right,down],f) =>
    Array.from({length:4}, (_,i) => {
      const x=i%2-1,y=Math.floor(i/2)-1;
      const points=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]].map(([h,v]) =>
        normal.map((n,a)=>n+right[a]*h+down[a]*v));
      return {points,normal,action:'URFDLB'[f]};
    }));
}
const verts=[[0,Math.sqrt(8/9),1/3],[-Math.sqrt(2/3),-Math.sqrt(2/9),1/3],
  [Math.sqrt(2/3),-Math.sqrt(2/9),1/3],[0,0,-1]];
const triangles=[[0,1,2],[0,2,3],[0,3,1],[3,2,1]];
const opposite=[3,1,2,0];
const axis='ULRB';
function makePyramid() {
  return triangles.flatMap((face,fi) => {
    const normal=verts[opposite[fi]].map(x=>-x);
    const point=(r,c)=>[0,1,2].map(dim=>
      ((3-r)*verts[face[0]][dim]+(r-c)*verts[face[1]][dim]+c*verts[face[2]][dim])/3);
    const action=[axis[face[0]].toLowerCase(),null,axis[face[0]],null,axis[face[1]].toLowerCase(),
      axis[face[1]],null,axis[face[2]],axis[face[2]].toLowerCase()];
    const patches=[];
    const add=(points)=>patches.push({normal,points,action:action[patches.length]});
    for(let r=0;r<3;r++) for(let c=0;c<=r;c++) {
      add([point(r,c),point(r+1,c),point(r+1,c+1)]);
      if(c<r) add([point(r,c),point(r+1,c+1),point(r,c+1)]);
    }
    return patches;
  });
}
const meshes={'222':makeCube(),pyram:makePyramid()};
export function Model({puzzle,state,onTurn,activeMove}) {
  const initial=puzzle.id==='222'?[-.48,.31]:[-.37,.15];
  const [angle,setAngle]=useState(initial);
  const pointer=useRef(null);
  const [yaw,pitch]=angle;
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  function rotate([x,y,z]) {
    const depth=sy*x+cy*z;
    return [cy*x-sy*z,cp*y-sp*depth,sp*y+cp*depth];
  }
  const scale=puzzle.id==='222'?55:110;
  const colors=palette(puzzle.id);
  function finish(e,cancel=false) {
    const drag=pointer.current;
    if(!drag || drag.id!==e.pointerId) return;
    pointer.current=null;
    if(!cancel && !drag.moved && drag.move) onTurn?.(drag.move);
  }
  return <svg className="puzzle-model" viewBox="0 0 270 208" role="img" aria-label={puzzle.title+'三维模型，可拖动查看背面'}
    onPointerDown={e=>{
      if(pointer.current) return;
      pointer.current={id:e.pointerId,x:e.clientX,y:e.clientY,angle,move:e.target.dataset.move,moved:false};
      e.currentTarget.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e=>{
      const drag=pointer.current;if(!drag || drag.id!==e.pointerId) return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(Math.abs(dx)+Math.abs(dy)>4) drag.moved=true;
      if(drag.moved) setAngle([drag.angle[0]-dx*.013,drag.angle[1]+dy*.013]);
    }}
    onPointerCancel={e=>finish(e,true)} onPointerUp={finish}>
    {meshes[puzzle.id].map((tile,i)=>{
      if(rotate(tile.normal)[2]<=0) return null;
      const points=tile.points.map(p=>{const [x,y]=rotate(p);return (135+scale*x)+','+(104-scale*y);}).join(' ');
      return <polygon key={i} points={points} fill={colors[state[i]]} stroke="#233a43"
        strokeWidth={activeMove && activeMove[0]===tile.action?3.9:2.7} strokeLinejoin="round" data-move={tile.action||undefined}/>;
    })}
  </svg>;
}
