// Runs inside Qt's ECMAScript engine on-device. UI, graphics, files and timing stay in C++.
import Cube from 'cubejs'
import {MIRROR_LESSONS} from '../src/mirror/lessons.js'
import {calibrationError} from '../src/mirror/geometry.js'
import {mechanics} from './mechanical.js'
import {special} from './special.js'
import { SOLVED, FACES, applyMove, scramble, validate, invert, applyMoves } from '../src/cube.js'
import { computeSolution } from '../src/solve-worker.js'
import { LESSONS } from '../src/lessons.js'
import { pocket } from '../src/puzzles/pocket.js'
import { pyraminx } from '../src/puzzles/pyraminx.js'
import { pocketLessons, pyramidLessons } from '../src/puzzles/lessons.js'
import { apply as applyGeometry, applyAll as applySequence, scrambleModel, validateCatalog, solveCatalog } from '../src/catalog/engine.js'
const getPuzzle = id => id==='222' ? {...pocket,lessons:pocketLessons} : {...pyraminx,lessons:pyramidLessons}
let catalog = []
const models = new Map()
export function registerIndex(json) { catalog=JSON.parse(json) }
export function registerModel(json) { const model=JSON.parse(json);models.set(model.id,model) }
const encode = state => state.map(n=>String.fromCharCode(65+n)).join('')
const decode = state => state.split('').map(c=>c.charCodeAt(0)-65)
function token([face,power]) { return face+(power===1?'':power===-1?"'":(power<0?'^-':'^')+Math.abs(power)) }
function parse(m) {
  const power=m.indexOf('^')
  if(power>=0)return [m.slice(0,power), Number(m.slice(power+1))]
  return m.endsWith("'") ? [m.slice(0,-1),-1] : [m,1]
}
function geometry(op,id,args) {
  const model=models.get(id), item=catalog.find(row=>row.id===id)
  if(!model)throw Error('缺少该型号的本地数据')
  if(op==='definition') {
    const touchTurns=Array(model.solved.length).fill('')
    for(const name of model.selectable)for(const cycle of model.turns[name])for(const i of cycle) {
      if(!touchTurns[i] || model.faceNames[model.solved[i]]===name)touchTurns[i]=name
    }
    return {faces:model.faceNames, size:0, solved:encode(model.solved), moves:model.selectable.flatMap(m=>[token([m,1]),token([m,-1])]), palette:model.palette, polygons:model.polygons, touchTurns}
  }
  if(op==='turn')return encode(applyGeometry(model,decode(args[0]),parse(args[1])))
  if(op==='validate')return validateCatalog(model,decode(args[0]))||''
  if(op==='scramble')return scrambleModel(model).map(token)
  if(op==='solve')return solveCatalog(model,decode(args[0]),decode(args[1]),{
    budgetMs:Number(args[4]||6000), solveSkeleton:computeSolution,
    traceA:args[2]?JSON.parse(args[2]).map(parse):null,traceB:args[3]?JSON.parse(args[3]).map(parse):null}).map(token)
  if(op==='lessons'){
    const first=model.selectable[0], second=model.selectable.find(f=>f!==first)
    const recipes=[[[first,1]],second?[[first,1],[second,1],[first,-1],[second,-1]]:[[first,-1]]]
    return recipes.map((moves,i)=>{
      const backwards=moves.slice().reverse().map(([f,p])=>[f,-p])
      return {title:i?'两轴换位练习':'识别转层与还原',text:item.name+' · '+item.family+'。观察展开图上的 '+first+' 层'+(second?'与 '+second+' 层':'')+'。'+(i?'跟随四步交换子，观察哪些面片改变了位置。':'让该层的色块重新对齐相邻面。')+'操作后逐格对照各面的中心或基准色。本课演示这一局面的复原路径。',moves:moves.map(token),start:encode(applySequence(model,model.solved,backwards)),target:encode(model.solved)}
    })
  }
}
import { liftPocket } from '../src/puzzles/pocket.js'
import { solvePyraminx } from '../src/puzzles/pyraminx-search.js'

const ids = ['333', '222', 'pyram', 'clock', 'sq1','mirror','band222','gearshift']
const names = { '333': '三阶魔方', '222': '二阶魔方', pyram: '金字塔魔方', clock:'魔表', sq1:'Square-1',mirror:'镜面魔方',band222:'双联块捆绑二阶',gearshift:'变速齿轮魔方' }
function definition(id) {
  return id === '333'
    ? { faceOrder: [...FACES], faceSize: 9, solved: SOLVED, turns: Object.fromEntries([...FACES].flatMap(f => [f,f+"'",f+'2']).map(m=>[m,true])) }
    : getPuzzle(id).definition
}
function reverseMoves(sequence, id) {
  if (id === '333') return invert(sequence)
  return sequence.slice().reverse().map(m=> m.endsWith('2') ? m : m.endsWith("'") ? m.slice(0,-1) : m+"'")
}
function move(id, state, m) {
  return id === '333' ? applyMove(state, m) : getPuzzle(id).apply(state, m)
}
function courses(id) {
  if (id === '333' || id==='mirror') {
    return (id==='mirror'?MIRROR_LESSONS:LESSONS).flatMap(l => l.drills.map(d => ({
      title: l.title + ' · ' + d.title, text: [l.goal,l.hold,l.method,l.next,d.example].join('\n\n'),
      moves: d.moves, start: d.start, target: d.target
    })))
  }
  const p = getPuzzle(id)
  return p.lessons.map(l => {
    const moves=l.algorithm, start=reverseMoves(moves,id).reduce((s,m)=>move(id,s,m),p.solved)
    return {title:l.title, text:[l.goal,...l.steps].join('\n\n'), moves,start,target:p.solved}
  })
}
export function seedTables(json) {
  const tables=JSON.parse(json)
  Cube.moveTables=tables.moves
  Cube.pruningTables=tables.pruning
}
export function invoke(op,id,...args) {
  if(op==='catalog') return ids.map(id=>({id,name:names[id]})).concat(catalog.map(({id,name})=>({id,name})))
  if(id==='mirror'){
    if(op==='lessons')return courses(id)
    if(op==='calibrate')return calibrationError(JSON.parse(args[0]))||''
    return invoke(op,'333',...args)
  }
  if(id==='gearshift'||id==='band222')return mechanics(id,op,args)
  if(id==='clock'||id==='sq1')return special(id,op,args)
  if(id.startsWith('pg-')) return geometry(op,id,args)
  const def=definition(id)
  if(op==='definition') return {faces:def.faceOrder, size:def.faceSize, solved:def.solved, moves:Object.keys(def.turns)}
  if(op==='lessons') return courses(id)
  if(op==='turn') return move(id,args[0],args[1])
  if(op==='scramble') return id==='333' ? scramble() : getPuzzle(id).scramble()
  if(op==='validate') return (id==='333' ? validate(args[0]) : getPuzzle(id).validate(args[0])) || ''
  if(op==='solve') {
    const [a,b] = args
    for(const state of [a,b]) {
      const error=invoke('validate',id,state)
      if(error) throw Error(error)
    }
    if(a===b) return []
    const moves = id==='333' ? computeSolution(a,b) : id==='222' ? computeSolution(liftPocket(a),liftPocket(b)) : solvePyraminx(a,b)
    if(moves.reduce((s,m)=>move(id,s,m),a)!==b) throw Error('求解步骤未能重放到选择的目标')
    return moves
  }
  throw Error('未知操作')
}
