import React, {useLayoutEffect, useMemo, useRef, useState} from 'react';
import {center, dot, rotation, scale as scaled, vertices} from './geometry.js';
import {useTurnAnimation} from './useTurnAnimation.js';
import {IconButton} from '../ui.jsx';
import './scene.css';

const HOME = {yaw: .57, pitch: .36, zoom: 1};
const limit = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const identity = v => v;
const stickerColor = (state, id) => state[id];

function camera({yaw, pitch}) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  return {right: [cy, 0, -sy], down: [sy * sp, -cp, cy * sp], forward: [sy * cp, sp, cy * cp]};
}

function project(tile, view, turn = identity) {
  const facing = dot(turn(tile.normal), view.forward);
  if (facing <= .001) return null;
  const xy = tile.points.map(p => {
    const v = turn(p);
    return [dot(v, view.right), dot(v, view.down)];
  });
  const path = new Path2D();
  xy.forEach(([x,y], i) => i === 0 ? path.moveTo(x,y) : path.lineTo(x,y));
  path.closePath();
  return {id: tile.id, facing, xy, path, depth: dot(turn(tile.center), view.forward)};
}

function animatedProjection(view, tiles, base, motion, progress) {
  if (!motion || progress === 0 || progress === 1) return base;
  const {axis, angle, low, high, cuts} = motion;
  const turn = rotation(axis, angle * progress), moving = new Set(), result = [];
  for (const tile of tiles) {
    const axial = dot(tile.center, axis);
    if (axial < low || axial > high) continue;
    moving.add(tile.id);
    const projected = project(tile, view, turn);
    if (projected) result.push(projected);
  }
  for (const tile of base) if (!moving.has(tile.id)) result.push(tile);
  cuts.forEach((cut, index) => {
    if (!cut.length) return;
    const points = vertices(cut);
    const cap = {id: -1, normal: scaled(axis, index ? -1 : 1), points, center: center(points)};
    const fixed = project(cap, view);
    const turned = project({...cap, normal: scaled(cap.normal, -1)}, view, turn);
    if (fixed) result.push(fixed);
    if (turned) result.push(turned);
  });
  return result.sort((a,b) => a.depth - b.depth);
}

function motionFor(scene, move) {
  const [name, power] = Array.isArray(move) ? move : [move, 1];
  const motion = scene.motions[name];
  if (!motion) return null;
  const angle = motion.angle * power;
  return {...motion, angle};
}

export default function PuzzleScene({scene, state, palette, title, transition, onTurn, marks, decorate, colorOf = stickerColor}) {
  const [pose, setPose] = useState(HOME);
  const canvas = useRef(null), drag = useRef(null), draw = useRef(null), screen = useRef(null);
  const frame = useTurnAnimation(transition);
  const motion = frame && motionFor(scene, frame.move);
  const shown = frame && frame.progress < 1 ? frame.from : frame?.to ?? state;
  const tiles = useMemo(() => scene.polygons.map((polygon,id) => {
    const points = vertices(polygon);
    return {id, points, center: center(points), normal: scene.normals[scene.faceOf[id]]};
  }), [scene]);
  const view = useMemo(() => camera(pose), [pose]);
  const base = useMemo(() => tiles.map(t => project(t, view)).filter(Boolean).sort((a,b) => a.depth-b.depth), [tiles,view]);
  const visible = animatedProjection(view, tiles, base, motion, frame?.progress);
  const labels = marks?.(shown);
  useLayoutEffect(() => {
    function render() {
      const element = canvas.current;
      if (!element) return;
      const {clientWidth:w, clientHeight:h} = element;
      if (!w || !h) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2), k = Math.min(w,h) * .46 * pose.zoom;
      if (element.width !== Math.round(w*dpr)) element.width = Math.round(w*dpr);
      if (element.height !== Math.round(h*dpr)) element.height = Math.round(h*dpr);
      const ctx = element.getContext('2d');
      ctx.resetTransform();
      ctx.clearRect(0,0,element.width,element.height);
      ctx.setTransform(dpr*k,0,0,dpr*k,dpr*w/2,dpr*h/2);
      ctx.lineWidth = (tiles.length > 2100 ? .48 : tiles.length > 250 ? .8 : 1.75) / k;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#20282c';
      const opacities = [0,.05,.11,.17];
      for (const tile of visible) {
        ctx.fillStyle = tile.id >= 0 ? palette[colorOf(shown,tile.id)] ?? '#aab0ae' : '#282c30';
        ctx.fill(tile.path);
        if (tile.id < 0) continue;
        ctx.stroke(tile.path);
        const shade = opacities[Math.min(3, Math.floor((1 - tile.facing) * 4))] ?? 0;
        if (shade) {ctx.fillStyle = `rgba(15,22,32,${shade})`; ctx.fill(tile.path);}
        if (decorate) decorate(ctx, tile, shown);
        if (labels?.[tile.id]) {
          const [x,y] = tile.xy.reduce(([a,b],[c,d]) => [a+c/tile.xy.length,b+d/tile.xy.length], [0,0]);
          ctx.fillStyle = '#17252a';
          ctx.font = 'bold .065px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(labels[tile.id],x,y);
        }
      }
      screen.current = {visible, k, x: w / 2, y: h / 2};
    }
    draw.current = render;
    render();
  }, [visible, shown, palette, decorate, labels, pose.zoom, tiles.length, colorOf]);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => draw.current?.());
    observer.observe(canvas.current);
    return () => observer.disconnect();
  }, []);

  function onDown(e) {
    if (e.button !== 0 || drag.current) return;
    drag.current = {id:e.pointerId, x:e.clientX, y:e.clientY, pose, moved:false};
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function onDrag(e) {
    const g = drag.current;
    if (g?.id !== e.pointerId) return;
    const dx = e.clientX-g.x, dy = e.clientY-g.y;
    if (!g.moved && Math.hypot(dx,dy) < 5) return;
    g.moved = true;
    setPose({...g.pose, yaw:g.pose.yaw-dx*.011, pitch:limit(g.pose.pitch+dy*.011,-1.53,1.53)});
  }
  function finish(e, canceled = false) {
    const g = drag.current;
    if (g?.id !== e.pointerId) return;
    drag.current = null;
    if (canceled || g.moved || !onTurn || frame || !screen.current) return;
    const {visible, k, x, y} = screen.current, r = e.currentTarget.getBoundingClientRect();
    const ctx = e.currentTarget.getContext('2d');
    ctx.save();
    ctx.resetTransform();
    const tile = visible.findLast(t => t.id >= 0 && ctx.isPointInPath(t.path, (e.clientX-r.left-x)/k, (e.clientY-r.top-y)/k));
    ctx.restore();
    const move = scene.touch[tile?.id];
    if (move) onTurn(move);
  }
  function onKeyDown(e) {
    const directions = {ArrowLeft:[-.2,0], ArrowRight:[.2,0], ArrowUp:[0,.2], ArrowDown:[0,-.2]};
    const direction = directions[e.key];
    if (e.key === 'Home') setPose(HOME);
    else if (direction) setPose(p => ({...p,yaw:p.yaw+direction[0],pitch:limit(p.pitch+direction[1],-1.53,1.53)}));
    else return;
    e.preventDefault();
  }
  function zoom(factor) { setPose(p => ({...p,zoom:limit(p.zoom*factor,.7,2.5)})); }

  return <div className="turn-scene">
    <canvas ref={canvas} className="turn-scene-canvas" role="img" tabIndex={0}
      aria-label={title + '立体视图。拖动或用方向键查看各面' + (onTurn?'，点面片转动':'') + '。'}
      onPointerDown={onDown} onPointerMove={onDrag} onPointerUp={finish}
      onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>finish(e,true)} onKeyDown={onKeyDown}/>
    <div className="turn-scene-tools" aria-label="视图控制">
      <IconButton aria-label="放大视图" title="放大视图" onClick={()=>zoom(1.3)}><span aria-hidden="true">＋</span></IconButton>
      <IconButton aria-label="缩小视图" title="缩小视图" onClick={()=>zoom(1/1.3)}><span aria-hidden="true">−</span></IconButton>
      <IconButton aria-label="复位视图" title="复位视图" onClick={()=>setPose(HOME)}><span aria-hidden="true">↺</span></IconButton>
    </div>
  </div>;
}
