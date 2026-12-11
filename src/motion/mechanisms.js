import {add, center, cross, dot, rotation, scale, unit} from './geometry.js';
import {clockTurnDeltas} from '../special/clock-rules.js';
import {cornerNames, gearTurnDeltas, teeth} from '../mechanical/rules.js';

const X = [1,0,0], Y = [0,1,0], Z = [0,0,1], origin = [0,0,0];
const axes = {R:X,L:[-1,0,0],U:Y,D:[0,-1,0],F:Z,B:[0,0,-1]};
const turn = Math.PI * 2;
const caseColor = '#243447', edgeColor = '#34475c';
const sideColors = ['#398ed4','#de5957','#46a67f','#ec9750'];
export const mechanismNames = {clock:'魔表',sq1:'Square-1',gearshift:'变速齿轮魔方'};

function scene(name) {
  const mesh = {polygons:[], normals:[], faceOf:[], fills:[], picks:[], touch:[], tags:[], groups:[], motions:{}, transforms:[]};
  function face(points, normal, fill, {pick = -1, move = '', label = '', group = -1, kind = ''} = {}) {
    mesh.faceOf.push(mesh.normals.length);
    mesh.polygons.push(points.flat());
    mesh.normals.push(normal);
    mesh.fills.push(fill);
    mesh.picks.push(pick);
    mesh.touch.push(move);
    mesh.tags.push(label);
    mesh.groups.push(group);
    if (kind) (mesh.parts ??= {})[mesh.polygons.length-1] = kind;
  }
  function drive(axis, angle, pivot = origin, drift = origin, phase = 0) {
    return mesh.transforms.push({axis, angle, pivot, drift, phase}) - 1;
  }
  mesh.kind = name;
  return {mesh, face, drive};
}

function basis(normal) {
  const right = unit(cross(Math.abs(normal[1]) > .91 ? X : Y, normal));
  return [right, cross(normal, right)];
}
function plane(origin, right, up, x, y) {
  return add(origin, add(scale(right, x), scale(up, y)));
}
function disc(at, normal, radius, sides, phase = 0) {
  const [right, up] = basis(normal);
  return Array.from({length:sides}, (_, i) => {
    const a = phase + turn*i/sides;
    return plane(at, right, up, radius*Math.cos(a), radius*Math.sin(a));
  });
}

// Each part has two caps and an outward-facing side for every outline edge.
function prism(builder, outline, normal, depth, colors, meta) {
  const back = outline.map(p => add(p,scale(normal,-depth)));
  const middle = center(outline);
  builder.face(outline, normal, colors.front, meta);
  builder.face(back, scale(normal,-1), colors.back ?? colors.side, {...meta,label:''});
  for (let i = 0; i < outline.length; i++) {
    const next = (i+1)%outline.length, a = outline[i], b = outline[next];
    let side = unit(cross(add(b,scale(a,-1)),normal));
    if (dot(side,add(a,scale(middle,-1))) < 0) side = scale(side,-1);
    builder.face([a,b,back[next],back[i]], side, colors.edges?.[i] ?? colors.side, {...meta,label:''});
  }
}
function box(builder, at, widths, colors, meta) {
  const top = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z]) =>
    add(at,[widths[0]*x,widths[1],widths[2]*z]));
  prism(builder,top,Y,widths[1]*2,colors,meta);
}
function cylinder(builder, at, normal, radius, depth, colors, meta, count = 20) {
  prism(builder,disc(at,normal,radius,count),normal,depth,colors,meta);
}

const clockGroups = ['UL','U','UR','L','ALL','R','DL','D','DR'];
function clockScene(state, move, pins) {
  const builder = scene('clock'), {face, drive} = builder;
  const flip = move === 'y2';
  const pin = move?.startsWith('pin:') ? move.slice(4) : null;
  const whole = flip ? drive(Y,Math.PI) : -1;
  const ticks = move && !flip && !pin ? clockTurnDeltas(move) : [];
  const shell = Array.from({length:24},(_,i) => {
    const a = turn*i/24, x = Math.cos(a), y = Math.sin(a);
    return [.59*Math.sign(x)+.18*x,.59*Math.sign(y)+.18*y,.132];
  });
  prism(builder,shell,Z,.264,{front:'#28666a',back:'#28666a',side:'#1a414b'},{group:whole,kind:'case'});
  for (let side = 0; side < 2; side++) {
    const sign = side ? -1 : 1, normal = [0,0,sign];
    const horizontal = [sign,0,0];
    for (let i = 0; i < 9; i++) {
      const index = side*9+i, x = (i%3-1)*.465*sign, y = (1-Math.floor(i/3))*.465;
      const pick = {pick:index, move:side ? '' : clockGroups[i]+'1+', group:whole,kind:'dial'};
      const raised = [x,y,sign*.158];
      cylinder(builder,raised,normal,.215,.035,{front:'#f4e8cb',side:'#132b36'},pick,24);
      const dial = [x,y,sign*.172], rim=disc(dial,normal,.216,24), trim=disc(dial,normal,.192,24);
      for(let j=0;j<rim.length;j++){
        const next=(j+1)%rim.length;
        face([rim[j],rim[next],trim[next],trim[j]],normal,'#132b36',pick);
      }
      for (let n = 0; n < 12; n++) {
        const bearing = n*turn/12;
        const tick = (radius, width) => plane([x,y,sign*.175],horizontal,Y,
          radius*Math.sin(bearing)+width*Math.cos(bearing),radius*Math.cos(bearing)-width*Math.sin(bearing));
        const start = n%3===0?.134:.154;
        face([tick(start,-.005),tick(.177,-.005),tick(.177,.005),tick(start,.005)],normal,'#5e665f',pick);
      }
      const pivot = [x,y,sign*.188], initial = rotation(normal,-state[index]*turn/12);
      const swing = ticks[index] ? drive(normal,-ticks[index]*turn/12,pivot) : whole;
      const arrow = [[-.016,-.034],[-.016,.093],[0,.146],[.016,.093],[.016,-.034]].map(([a,b]) =>
        add(pivot,initial(plane(origin,horizontal,Y,a,b))));
      prism(builder,arrow,normal,.011,{front:'#dc593a',side:'#863822'},{...pick,group:swing,kind:'hand'});
      cylinder(builder,[x,y,sign*.204],normal,.025,.022,{front:'#223842',side:'#3d5352'},pick,12);
    }
  }
  const pinNames = ['UL','UR','DL','DR'];
  for (const [i, [x,y]] of [[-.705,.705],[.705,.705],[-.705,-.705],[.705,-.705]].entries()) {
    const pivot = [x,y,0];
    const tick = ticks[[0,2,6,8][i]] ?? 0;
    const wheel = tick ? drive(Z,-tick*turn/12,pivot) : whole;
    cylinder(builder,[x,y,.123],Z,.118,.246,{front:'#82a09f',side:'#597779'},{group:wheel,kind:'wheel'},20);
    for(let j=0;j<12;j++) {
      const a = turn*j/12;
      box(builder,[x+.117*Math.sin(a),y+.117*Math.cos(a),0],[.013,.013,.085],
        {front:'#9cb8b1',side:'#809e99'},{group:wheel,kind:'wheel'});
    }
    const name=pinNames[i], py=y*.47, px=x*.47, raised=pins.includes(name);
    const group=pin===name ? drive(Z,0,origin,[0,0,raised?-.05:.05],2) : whole;
    const part={group,move:'pin:'+name,kind:'pin'};
    cylinder(builder,[px,py,raised?.231:.181],Z,.039,.054,{front:'#eac36a',side:'#aa7940'},part,12);
    cylinder(builder,[px,py,raised?-.181:-.231],scale(Z,-1),.039,.054,{front:'#eac36a',side:'#aa7940'},part,12);
  }
  return builder.mesh;
}

const wrap = index => (index%12+12)%12;
export function squareSideIndices(piece) {
  const j = piece%4, face = piece%8>=4 ? (3-j+4)%4 : j;
  return piece<8 ? [piece<4?(face+3)%4:(face+1)%4,face] : [face];
}
function squareScene(state, move) {
  const builder = scene('sq1'), {face, drive} = builder;
  const slash = move === '/';
  const shifts = move && !slash ? move.slice(1,-1).split(',').map(Number) : [0,0];
  const rings = shifts.map((count, i) => count ? drive(Y,(i?1:-1)*count*Math.PI/6) : -1);
  const slice = slash ? drive(X,Math.PI) : -1;
  const point = (layer, slot, radius, y) => {
    const angle = slot*Math.PI/6;
    return [(layer?1:-1)*Math.sin(angle)*radius,y,Math.cos(angle)*radius];
  };
  state.rings.forEach((row, layer) => {
    const first = Math.max(0,row.findIndex((p,i)=> p!==row[wrap(i-1)]));
    const sign = layer ? -1 : 1, normal = [0,sign,0];
    for(let done=0;done<12;) {
      const index = wrap(first+done), piece = row[index];
      const width = piece<8 && done<11 && row[wrap(index+1)]===piece ? 2 : 1;
      done += width;
      const group = slash && (layer ? index<6 : index>=6) ? slice : rings[layer];
      const y = .447*sign, r = .645;
      const edgeColor = piece%8 < 4 ? '#eee7d5' : '#f3c449';
      const side = squareSideIndices(piece).map(i=>sideColors[i]);
      const outer = [[0,y,0],point(layer,index,r,y)];
      if(width===2)outer.push(point(layer,index+1,.881,y));
      outer.push(point(layer,index+width,r,y));
      const middle = center(outer);
      const inset = (polygon, amount, lift=0) => polygon.map(p=>add(add(middle,scale(add(p,scale(middle,-1)),amount)),scale(normal,lift)));
      const pick = layer*12+index;
      const info = {pick, group, move: layer?'(0,1)':'(1,0)',kind:'wedge'};
      const shell = inset(outer,.966);
      prism(builder,shell,normal,.276,{front:caseColor,side:edgeColor,edges:[edgeColor,...side,edgeColor]},info);
      const surface = inset(outer,.91,.008);
      if(width===2) {
        face([surface[0],surface[1],surface[2]],normal,edgeColor,info);
        face([surface[0],surface[2],surface[3]],normal,edgeColor,{...info,pick:layer*12+wrap(index+1)});
      }else face(surface,normal,edgeColor,info);
    }
  });
  for(const side of [-1,1]) {
    const moving = side === 1 ? slice : -1, waist = {pick:24,group:moving,move:'/',kind:'waist'};
    box(builder,[side*.24,0,0],[.232,.15,.492],{front:'#4d6271',side:'#273847'},waist);
    const y = state.middle && side===1 ? -.079 : .079;
    for(const z of [-1,1]) {
      const normal = [0,0,z], at = [side*.243,y,z*.496];
      prism(builder,disc(at,normal,.023,10),normal,.009,{front:'#d9a858',side:'#946a34'},waist);
    }
  }
  return builder.mesh;
}

function gearScene(state, move) {
  const builder = scene('gearshift'), {face, drive} = builder;
  const deltas = move ? gearTurnDeltas(move) : teeth.map(() => 0);
  const split = axes[move?.[0]], neutral = {front:'#596e7f',side:'#304455'};
  box(builder,origin,[.247,.247,.247],{front:'#6c8797',side:'#426174'},{kind:'core'});
  for(const [i, corner] of cornerNames.entries()) {
    const signs = [corner.includes('R')?1:-1,corner.includes('U')?1:-1,corner.includes('F')?1:-1];
    const normal = unit(signs), at = scale(signs,.271);
    const pivot = add(at,scale(normal,.456));
    const drift = split ? scale(split,.18*Math.sign(dot(split,signs))) : origin;
    const mount = split ? drive(normal,0,pivot,drift,1) : -1;
    const spin = move ? drive(normal,-deltas[i]*turn/teeth[i],pivot,drift,split ? 1 : 0) : -1;
    const info = {pick:i,move:corner[0],group:mount,kind:'corner'};
    box(builder,at,[.248,.248,.248],neutral,info);
    cylinder(builder,add(pivot,scale(normal,-.091)),normal,.112,.172,{front:'#a7b5c2',side:'#4b6475'},info,14);
    const size = teeth[i], phase = Number(state[i])*turn/size, rad = size===8?.259:.225;
    const [right,up] = basis(normal);
    const contour = Array.from({length:size},(_,n) =>
      [[-.50,.79],[-.29,.79],[-.19,1],[.19,1],[.29,.79]].map(([offset,r])=>{
        const theta = (n+offset)*turn/size-phase;
        return plane(pivot,right,up,rad*r*Math.cos(theta),rad*r*Math.sin(theta));
      })).flat();
    const cog = {...info,group:spin,kind:'gear'};
    const hub = size===8 ? '#a6d4d6' : '#edb66b';
    prism(builder,contour,normal,.115,{front:hub,side:size===8?'#496e7b':'#98643d'},cog);
    const raised = add(pivot,scale(normal,.008));
    face(disc(raised,normal,.108,18),normal,size===8?'#d2e4e5':'#f5d899',cog);
    const marker = add(raised,scale(normal,.005));
    const tick = (r,a) => plane(marker,right,up,r*Math.cos(a-phase),r*Math.sin(a-phase));
    face([tick(.087,-.09),tick(rad*.73,-.07),tick(rad*.73,.07),tick(.087,.09)],normal,'#384e59',cog);
    cylinder(builder,add(marker,scale(normal,.019)),normal,.047,.028,{front:'#e5e6df',side:'#637786'},info,14);
  }
  return builder.mesh;
}

export function mechanismMesh(id, state, move = null, pins = []) {
  if (id === 'clock') return clockScene(state,move,pins);
  if (id === 'sq1') return squareScene(state,move);
  if (id === 'gearshift') return gearScene(state,move);
  throw Error('未知的立体机构 '+id);
}

const clamp = t => Math.max(0,Math.min(1,t));
export function rigidTransform(transform, progress) {
  if (!transform) return {point:v=>v,normal:v=>v};
  const {axis,angle,pivot,drift,phase} = transform;
  const shifted = phase===2 ? progress : phase===1 ? Math.min(clamp(progress/.22),clamp((1-progress)/.22)) : 0;
  const amount = phase===1 ? clamp((progress-.18)/.64) : progress;
  const rotate = rotation(axis,angle*amount);
  const offset = add(pivot,scale(drift,shifted));
  return {point:v=>add(rotate(add(v,scale(pivot,-1))),offset),normal:rotate};
}
