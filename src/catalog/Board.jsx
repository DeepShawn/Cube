import React,{useEffect,useRef} from 'react';
function inside(x,y,pts){
  let result=false;
  for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2){
    if((pts[i+1]>y)!==(pts[j+1]>y) && x<(pts[j]-pts[i])*(y-pts[i+1])/(pts[j+1]-pts[i+1])+pts[i])result=!result;
  }
  return result;
}
export default function Board({model,state,paint,face=-1}) {
  const ref=useRef(null), geometry=useRef(null);
  useEffect(()=>{
    const canvas=ref.current;
    const indices=model.solved.flatMap((c,i)=>face<0||c===face?[i]:[]);
    let x1=Infinity,y1=Infinity,x2=-Infinity,y2=-Infinity;
    for(const i of indices){const p=model.polygons[i];for(let j=0;j<p.length;j+=2){x1=Math.min(x1,p[j]);x2=Math.max(x2,p[j]);y1=Math.min(y1,p[j+1]);y2=Math.max(y2,p[j+1]);}}
    function draw(){
      const {width:w,height:h}=canvas.getBoundingClientRect();if(!w||!h)return;
      const dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=w*dpr;canvas.height=h*dpr;
      const scale=Math.min((w-12)/(x2-x1),(h-12)/(y2-y1)),ox=(w-(x2-x1)*scale)/2-x1*scale,oy=(h-(y2-y1)*scale)/2-y1*scale;
      const ctx=canvas.getContext('2d');ctx.setTransform(scale*dpr,0,0,scale*dpr,ox*dpr,oy*dpr);ctx.lineWidth=Math.min(1.1, .85/scale);ctx.strokeStyle='#203028';
      for(const i of indices){const p=model.polygons[i];ctx.beginPath();ctx.moveTo(p[0],p[1]);for(let k=2;k<p.length;k+=2)ctx.lineTo(p[k],p[k+1]);ctx.closePath();ctx.fillStyle=model.palette[state[i]];ctx.fill();ctx.stroke();}
      geometry.current={scale,ox,oy,indices};
    }
    const observer=new ResizeObserver(draw);observer.observe(canvas);draw();return()=>observer.disconnect();
  },[model,state,face]);
  return <canvas ref={ref} className="catalog-board" role="img" aria-label={paint?'点选面片录入颜色':'魔方当前各面展开图'} onClick={e=>{
    if(!paint||!geometry.current)return;const {scale,ox,oy,indices}=geometry.current,r=e.currentTarget.getBoundingClientRect();
    const x=(e.clientX-r.left-ox)/scale,y=(e.clientY-r.top-oy)/scale;
    const id=indices.find(i=>inside(x,y,model.polygons[i]));if(id!==undefined)paint(id);
  }}/>;
}
