import React, {useLayoutEffect, useMemo, useRef, useState} from 'react';
import {center, dot, rotation, scale as scaled, sliceIndex, sliceOrder, vertices} from './geometry.js';
import {inert, lens, plateInset, shade, solidScene, surfaceOrder} from './solids.js';
import {rigidTransform} from './mechanisms.js';
import {useTurnAnimation} from './useTurnAnimation.js';
import {IconButton} from '../ui.jsx';
import './scene.css';

const HOME = {yaw:.56,pitch:.39,zoom:1};
const limit = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const stickerColor = (state,id) => state[id];
const directions = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};

function camera({yaw,pitch}) {
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
  return {right:[cy,0,-sy],down:[sy*sp,-cp,cy*sp],forward:[sy*cp,sp,cy*cp]};
}
function pathOf(points) {
  const path=new Path2D();
  path.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)path.lineTo(...points[i]);
  path.closePath();
  return path;
}
function project(tile, view, transform = inert) {
  const position=transform.point(tile.center), normal=transform.normal(tile.normal);
  const camera=dot(normal,view.forward)*lens;
  const distance=camera-dot(normal,position), across=dot(normal,view.right), down=dot(normal,view.down);
  if(distance<=.001*lens)return null;
  const xy=tile.points.map(p=>{
    const v=transform.point(p), depth=dot(v,view.forward), size=lens/(lens-depth);
    return [dot(v,view.right)*size,dot(v,view.down)*size];
  });
  const depth=dot(position,view.forward);
  const x=dot(position,view.right)*lens/(lens-depth), y=dot(position,view.down)*lens/(lens-depth);
  const ray=(x,y)=>distance/(camera-x*across-y*down);
  return {...tile,xy,x,y,path:pathOf(xy),depth,ray,light:shade(normal,view.right,scaled(view.down,-1),view.forward)};
}
function surfaces(scene) {
  const result=scene.polygons.map((polygon,id)=>{
    const points=vertices(polygon), middle=center(points), fill=scene.fills?.[id];
    return {id,points,center:middle,anchor:scene.anchors?.[id]??middle,normal:scene.normals[scene.faceOf[id]],
      pick:scene.picks?.[id]??id,move:scene.touch[id],group:scene.groups?.[id],fill,label:scene.tags?.[id]};
  });
  for(const {slot,points:coords,normal} of scene.supports??[]) {
    const points=vertices(coords);
    result.push({id:-1,points,center:center(points),anchor:result[slot].anchor,normal,fill:'#293849',pick:-1});
  }
  return result;
}
function animatedProjection(view, tiles, base, scene, motion, progress, splitShell) {
  if (scene.transforms?.length) {
    const groups=scene.transforms.map(t=>rigidTransform(t,progress));
    return surfaceOrder(tiles.map(t=>project(t,view,groups[t.group]??inert)));
  }
  if(!motion || !progress || progress===1)return base;
  const {axis,angle,low,high,cuts}=motion;
  const rotate=rotation(axis,angle*progress), transform={point:rotate,normal:rotate};
  const slice=tile=>sliceIndex(dot(tile.anchor,axis),low,high);
  const result=[], slabs=splitShell?[[],[],[]]:null;
  const add=(tile,group)=>{
    if(tile)(slabs?.[group]??result).push(tile);
  };
  for(const tile of base){
    const group=slice(tile);
    if(group!==1)add(tile,group);
  }
  for(const tile of tiles)if(slice(tile)===1)add(project(tile,view,transform),1);
  const planes=[-Infinity,Infinity];
  if(!scene.anchors)cuts.forEach((cut,index)=>{
    if(!cut.length)return;
    const points=vertices(cut), cap={id:-1,pick:-1,fill:'#394859',normal:scaled(axis,index?-1:1),points,center:center(points)};
    planes[index]=dot(cap.center,axis);
    add(project(cap,view),index?2:0);
    add(project({...cap,normal:scaled(cap.normal,-1)},view,transform),1);
  });
  if(slabs)return sliceOrder(dot(view.forward,axis)*lens,...planes).flatMap(group=>slabs[group]);
  return surfaceOrder(result);
}
function motionFor(scene,move) {
  const [name,power]=Array.isArray(move)?move:[move,1];
  const motion=scene.motions[name];
  return motion?{...motion,angle:motion.angle*power}:null;
}
function viewOf(normal) {
  if (!normal) return HOME;
  return {...HOME,yaw:Math.atan2(normal[0],normal[2]),pitch:limit(Math.asin(normal[1]),-1.54,1.54),zoom:1.16};
}
function coated(color,light) {
  if(!/^#[0-9a-f]{6}$/i.test(color))return color;
  const value=parseInt(color.slice(1),16);
  const channel=shift=>Math.min(255,Math.round(((value>>shift)&255)*light));
  return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
}

export default function PuzzleScene({scene,meshFor,state,palette,title,transition,onTurn,onPick,marks,decorate,
  focus=-1,protectedPick,swipe=false,colorOf=stickerColor,home=HOME,referenceNormals,selectLabel}) {
  const [pose,setPose]=useState(home), [selected,setSelected]=useState(-1);
  const canvas=useRef(null), drag=useRef(null), draw=useRef(null), screen=useRef(null);
  const fingers=useRef(new Map()), pinch=useRef(null);
  const frame=useTurnAnimation(transition);
  const shown=frame&&frame.progress<1?frame.from:frame?.to??state;
  const meshMove=frame&&frame.progress<1?frame.move:null;
  const detail=frame?.progress===1?frame.afterDetail:frame?.beforeDetail;
  const geometry=useMemo(()=>solidScene(meshFor?meshFor(shown,meshMove,detail):scene),[scene,meshFor,shown,meshMove,detail]);
  const motion=frame&&motionFor(geometry,frame.move);
  const tiles=useMemo(()=>surfaces(geometry),[geometry]);
  const view=useMemo(()=>camera(pose),[pose.yaw,pose.pitch]);
  // Dense meshes use the closed convex shell. The moving and fixed slabs
  // have disjoint interiors, so each can be projected and drawn as a unit.
  const splitShell=!geometry.fills&&!geometry.anchors&&!geometry.supports?.length;
  const base=useMemo(()=>{
    const projected=tiles.map(tile=>project(tile,view));
    return splitShell?projected.filter(Boolean):surfaceOrder(projected);
  },[tiles,view,splitShell]);
  const visible=animatedProjection(view,tiles,base,geometry,motion,frame?.progress??0,splitShell);
  const labels=marks?.(shown);
  const selectable=t=>t.pick>=0&&!protectedPick?.(t.pick);

  useLayoutEffect(()=>{setPose(focus<0?home:viewOf((referenceNormals??scene?.normals)?.[focus]));setSelected(-1);},[focus,home,referenceNormals,scene]);
  useLayoutEffect(()=>{
    function render(){
      const element=canvas.current;
      if(!element)return;
      const {clientWidth:w,clientHeight:h}=element;
      if(!w||!h)return;
      const dpr=Math.min(window.devicePixelRatio||1,2), k=Math.min(w,h)*.435*pose.zoom;
      if(element.width!==Math.round(w*dpr))element.width=Math.round(w*dpr);
      if(element.height!==Math.round(h*dpr))element.height=Math.round(h*dpr);
      const ctx=element.getContext('2d');
      ctx.resetTransform();ctx.clearRect(0,0,element.width,element.height);
      const x=w/2+(pose.x??0), y=h*.475+(pose.y??0);
      ctx.setTransform(dpr*k,0,0,dpr*k,dpr*x,dpr*y);
      ctx.save();ctx.translate(0,.77);ctx.scale(1,.29);
      const shadow=ctx.createRadialGradient(0,0,0,0,0,.82);
      shadow.addColorStop(0,'rgba(0,0,0,.62)');shadow.addColorStop(1,'rgba(0,0,0,0)');
      ctx.fillStyle=shadow;ctx.fillRect(-.85,-.85,1.7,1.7);ctx.restore();
      ctx.lineJoin='round';
      const detailed=!geometry.kind&&geometry.polygons.length<2200;
      for(const tile of visible){
        const color=tile.fill??palette?.[colorOf(shown,tile.id)]??'#bfc9d0';
        const fixed=!!tile.fill;
        let plate=tile.path, xy=tile.xy;
        if(!fixed&&detailed){
          ctx.fillStyle=coated('#273344',tile.light);ctx.fill(plate);
          xy=tile.xy.map(([x,y])=>[tile.x+(x-tile.x)*plateInset,tile.y+(y-tile.y)*plateInset]);
          plate=pathOf(xy);
        }
        ctx.fillStyle=coated(color,tile.light);ctx.fill(plate);
        if(!fixed || geometry.fills){
          ctx.lineWidth=(fixed?.28:detailed?.82:.61)/k;
          ctx.strokeStyle=fixed?'rgba(16,26,36,.33)':detailed?'rgba(235,245,252,.36)':'#283446';ctx.stroke(plate);
        }
        if(decorate&&tile.id>=0&&!fixed)decorate(ctx,{...tile,xy,path:plate},shown);
        const label=labels?.[tile.id]||tile.label;
        if(label){
          ctx.fillStyle='#1c3540';ctx.font='bold .061px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillText(label,tile.x,tile.y);
        }
        if(onPick&&selected===tile.pick&&selected>=0){ctx.lineWidth=2/k;ctx.strokeStyle='#effaff';ctx.stroke(plate);}
      }
      screen.current={visible,k,x,y};
    }
    draw.current=render;render();
  },[visible,shown,palette,decorate,labels,pose,geometry,colorOf,selected,onPick]);
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(()=>draw.current?.());
    observer.observe(canvas.current);
    return()=>observer.disconnect();
  },[]);

  function hit(e){
    if(!screen.current)return null;
    const {visible,k,x,y}=screen.current, bounds=e.currentTarget.getBoundingClientRect(), ctx=e.currentTarget.getContext('2d');
    ctx.save();ctx.resetTransform();
    const found=visible.findLast(t=>ctx.isPointInPath(t.path,(e.clientX-bounds.left-x)/k,(e.clientY-bounds.top-y)/k));
    ctx.restore();return found;
  }
  function fingerPose(){
    const [a,b]=[...fingers.current.values()];
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.hypot(a.x-b.x,a.y-b.y)};
  }
  function onDown(e){
    if(e.button!==0)return;
    if(e.pointerType==='touch'){
      fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      e.currentTarget.setPointerCapture(e.pointerId);
      if(fingers.current.size===2){
        pinch.current={...fingerPose(),pose};drag.current=null;return;
      }
    }
    if(drag.current||pinch.current)return;
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,pose,moved:false,tile:hit(e)};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onDrag(e){
    if(fingers.current.has(e.pointerId)){
      fingers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});
      const start=pinch.current;
      if(start&&fingers.current.size>=2){
        const next=fingerPose(), rect=e.currentTarget.getBoundingClientRect();
        const zoom=limit(start.pose.zoom*next.distance/Math.max(start.distance,1),.65,4);
        const ratio=zoom/start.pose.zoom;
        const x=rect.left+rect.width/2, y=rect.top+rect.height*.475;
        setPose({...start.pose,zoom,
          x:next.x-x+((start.pose.x??0)+x-start.x)*ratio,
          y:next.y-y+((start.pose.y??0)+y-start.y)*ratio});
        return;
      }
    }
    const g=drag.current;
    if(g?.id!==e.pointerId||g.turned)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.moved&&Math.hypot(dx,dy)<6)return;
    g.moved=true;
    if(swipe&&onTurn&&g.tile?.move&&!frame&&!e.shiftKey){
      if(Math.hypot(dx,dy)<15)return;
      const legal=Object.keys(geometry.motions).filter(m=>m.length===1);
      let best=null,score=.54;
      for(const move of legal){
        const turn=geometry.motions[move],level=dot(g.tile.anchor,turn.axis);
        if(level<turn.low||level>turn.high)continue;
        const velocity=rotation(turn.axis,turn.angle*.025)(g.tile.center).map((n,i)=>n-g.tile.center[i]);
        const x=dot(velocity,view.right),y=dot(velocity,view.down),length=Math.hypot(x,y)*Math.hypot(dx,dy);
        const match=length?(x*dx+y*dy)/length:0;
        if(Math.abs(match)>score){score=Math.abs(match);best=move+(match<0?"'":'');}
      }
      if(best){g.turned=true;onTurn(best);return;}
    }
    setPose({...g.pose,yaw:g.pose.yaw-dx*.011,pitch:limit(g.pose.pitch+dy*.011,-1.54,1.54)});
  }
  function finish(e,canceled=false){
    fingers.current.delete(e.pointerId);
    if(pinch.current){
      if(!fingers.current.size)pinch.current=null;
      return;
    }
    const g=drag.current;
    if(g?.id!==e.pointerId)return;
    drag.current=null;
    if(canceled||g.moved||frame)return;
    const tile=hit(e);
    if(tile&&onPick&&selectable(tile)){setSelected(tile.pick);onPick(tile.pick);}
    else if(tile?.move&&onTurn)onTurn(tile.move);
  }
  function onKeyDown(e){
    const dir=directions[e.key];
    if(e.key==='Home')setPose(focus<0?home:viewOf((referenceNormals??scene?.normals)?.[focus]));
    else if(onPick&&!e.shiftKey&&(dir||e.key==='Enter'||e.key===' ')){
      const choices=(screen.current?.visible??[]).filter(selectable);
      const now=choices.findLast(t=>t.pick===selected)??choices.reduce((best,t)=>!best||Math.hypot(t.x,t.y)<Math.hypot(best.x,best.y)?t:best,null);
      if(!now)return;
      if(dir){
        let best=now, distance=Infinity;
        for(const next of choices){
          if(next.pick===now.pick)continue;
          const x=next.x-now.x,y=next.y-now.y,along=x*dir[0]+y*dir[1];
          const diagonal=Math.abs(x*dir[1]-y*dir[0]);
          if(along>0&&along+3*diagonal<distance){best=next;distance=along+3*diagonal;}
        }
        setSelected(best.pick);
      }else{setSelected(now.pick);onPick(now.pick);}
    }else if(dir)setPose(p=>({...p,yaw:p.yaw+dir[0]*.2,pitch:limit(p.pitch-dir[1]*.2,-1.54,1.54)}));
    else return;
    e.preventDefault();
  }
  function zoom(factor){setPose(p=>({...p,zoom:limit(p.zoom*factor,.65,4)}));}
  const label=onPick?`${title}立体录入。拖动查看各面。方向键选择部件，回车录入，Shift 加方向键转视角。`:title+'立体视图。拖动或用方向键查看各面'+(onTurn?'，点面片转动':'')+'。';
  return <div className="turn-scene" data-puzzle-view="3d">
    <canvas ref={canvas} className="turn-scene-canvas" role={onPick?'application':'img'} tabIndex={0} aria-label={label}
      onPointerDown={onDown} onPointerMove={onDrag} onPointerUp={finish} onPointerCancel={e=>finish(e,true)}
      onLostPointerCapture={e=>finish(e,true)} onKeyDown={onKeyDown}/>
    {onPick&&selected>=0&&<span className="visually-hidden" aria-live="polite">{selectLabel?.(selected)??`已选第 ${selected+1} 格`}</span>}
    <div className="turn-scene-tools" aria-label="视图控制">
      <IconButton aria-label="放大视图" title="放大视图" onClick={()=>zoom(1.4)}><span aria-hidden="true">＋</span></IconButton>
      <IconButton aria-label="缩小视图" title="缩小视图" onClick={()=>zoom(1/1.4)}><span aria-hidden="true">−</span></IconButton>
      <IconButton aria-label="复位视图" title="复位视图" onClick={()=>setPose(focus<0?home:viewOf((referenceNormals??scene?.normals)?.[focus]))}><span aria-hidden="true">↺</span></IconButton>
    </div>
  </div>;
}
