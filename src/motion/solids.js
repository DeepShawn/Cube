import {add, center, cross, dot, scale, unit, vertices} from './geometry.js';

export const lens = 3.15;
export const plateInset = .81;
export const inert = {point:v=>v,normal:v=>v};
export const shade = (normal, across, above, forward) => Math.max(.47, Math.min(1.13,
  .78 + .15*dot(normal,forward) + .19*dot(normal,above) - .12*dot(normal,across)));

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
    const foot = rim.map(p=>add(add(middle,scale(add(p,scale(middle,-1)),.93)),scale(normal,-width*.47)));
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
