import {mechanical,mechanicalInverse,bandLabels,cornerNames,teeth} from '../src/mechanical/rules.js'
export function mechanics(id,op,args){
  const p=mechanical(id),gear=id==='gearshift'
  if(op==='definition')return {faces:gear?Array.from({length:8},(_,i)=>''+i):[...'URFDLB'],labels:gear?Array.from({length:8},(_,i)=>'齿位 '+i):[],size:gear?0:4,solved:p.solved,moves:p.moves}
  if(op==='turn')return p.apply(args[0],args[1])
  if(op==='validate')return p.validate(args[0])||''
  if(op==='solve')return p.solve(args[0],args[1])
  if(op==='scramble')return p.scramble()
  if(op==='lessons')return p.lessons.map(l=>({title:l.title,text:l.steps.join('\n\n'),moves:l.algorithm,target:p.solved,start:mechanicalInverse(l.algorithm).reduce(p.apply,p.solved)}))
}
