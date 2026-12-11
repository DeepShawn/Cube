// Runs inside Qt's ECMAScript engine on-device. UI, graphics, files and timing stay in C++.
import Cube from 'cubejs'
import {MIRROR_LESSONS} from '../src/mirror/lessons.js'
import {calibrationError} from '../src/mirror/geometry.js'
import {picture} from './picture.js'
import {mechanics} from './mechanical.js'
import {mechanical, mechanicalInverse, gearTurnDeltas, teeth} from '../src/mechanical/rules.js'
import {clockTurnDeltas} from '../src/special/clock-rules.js'
import {inverseClock} from '../src/special/rules.js'
import {inverseSquare} from '../src/special/square-rules.js'
import {buildCatalogCourses} from '../src/catalog/courses.js'
import {special, mechanismState} from './special.js'
import { SOLVED, FACES, applyMove, scramble, validate, invert, applyMoves } from '../src/cube.js'
import { computeSolution } from '../src/solve-worker.js'
import { LESSONS } from '../src/lessons.js'
import { pocket } from '../src/puzzles/pocket.js'
import { pyraminx } from '../src/puzzles/pyraminx.js'
import { pocketLessons, pyramidLessons } from '../src/puzzles/lessons.js'
import { apply as applyGeometry, applyAll as applySequence, scrambleModel, validateCatalog, solveCatalog } from '../src/catalog/engine.js'
import {builtinScenes, mirrorMesh} from '../src/motion/builtins.js'
import {solidScene} from '../src/motion/solids.js'
import {mechanismMesh} from '../src/motion/mechanisms.js'
const isMechanism = id => id==='clock'||id==='sq1'||id==='gearshift'
const getPuzzle = id => id==='222' ? {...pocket,lessons:pocketLessons} : {...pyraminx,lessons:pyramidLessons}
let catalog = []
const models = new Map()
export function registerIndex(json) { catalog=JSON.parse(json) }
export function registerModel(json) { const model=JSON.parse(json);models.clear();models.set(model.id,model) }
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
    return {faces:model.faceNames, size:0, solved:encode(model.solved), moves:model.selectable.flatMap(m=>[token([m,1]),token([m,-1])]),
      palette:model.palette, scene:solidScene(model.scene)}
  }
  if(op==='turn')return encode(applyGeometry(model,decode(args[0]),parse(args[1])))
  if(op==='run')return encode(applySequence(model,decode(args[0]),JSON.parse(args[1]).map(parse)))
  if(op==='validate')return validateCatalog(model,decode(args[0]))||''
  if(op==='scramble')return scrambleModel(model).map(token)
  if(op==='solve')return solveCatalog(model,decode(args[0]),decode(args[1]),{
    budgetMs:Number(args[4]||6000), solveSkeleton:computeSolution,
    traceA:args[2]?JSON.parse(args[2]).map(parse):null,traceB:args[3]?JSON.parse(args[3]).map(parse):null}).map(token)
  if(op==='lessons')return buildCatalogCourses(model,item).map(l=>({
    title:l.title,text:[l.recognize,l.method,l.check].join('\n\n'),
    moves:l.moves.map(token),start:encode(l.start),target:encode(l.target)
  }))
}
import { liftPocket } from '../src/puzzles/pocket.js'
import { solvePyraminx } from '../src/puzzles/pyraminx-search.js'

const ids = ['333', '222', 'pyram', 'clock', 'sq1','mirror','band222','gearshift','picture']
const names = { '333': '三阶魔方', '222': '二阶魔方', pyram: '金字塔魔方', clock:'魔表', sq1:'Square-1',mirror:'镜面魔方',band222:'双联块捆绑二阶',gearshift:'变速齿轮魔方', picture:'图案三阶' }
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
function inverse(id,m) {
  if(id.startsWith('pg-')){const [face,power]=parse(m);return token([face,-power])}
  if(id==='clock')return inverseClock([m])[0]
  if(id==='sq1')return inverseSquare([m])[0]
  if(id==='gearshift'||id==='band222')return mechanicalInverse([m])[0]
  return reverseMoves([m],id)[0]
}
export function invoke(op,id,...args) {
  if(op==='catalog') return ids.map(id=>({id,name:names[id]})).concat(catalog.map(({id,name})=>({id,name})))
  if(op==='inverse')return inverse(id,args[0])
  if(op==='mirrorMesh')return mirrorMesh(args[0],args[1]?JSON.parse(args[1]):undefined)
  if(op==='mechanism'){
    const [state,move,pins]=args
    return mechanismMesh(id,mechanismState(id,state),move||null,pins?pins.split(','):[])
  }
  if(op==='unturn')return invoke('turn',id,args[0],inverse(id,args[1]))
  if(op==='run'&&!id.startsWith('pg-'))return JSON.parse(args[1]).reduce((state,m)=>invoke('turn',id,state,m),args[0])
  if(op==='motion'){
    const [move]=args
    if(isMechanism(id)){
      const flip=move==='y2'||move==='/'
      const deltas=flip||move.startsWith('pin:') ? undefined : id==='clock'?clockTurnDeltas(move):id==='sq1'?move.slice(1,-1).split(',').map(Number):gearTurnDeltas(move)
      const rig=args[1] ? invoke('mechanism',id,args[1],move,args[2]) : undefined
      return {token:move,flip,deltas,rig}
    }
    const [face,power]=id.startsWith('pg-')?parse(move):[move,1]
    const motion=(builtinScenes[id] ?? models.get(id)?.scene)?.motions[face]
    return motion?{...motion,angle:motion.angle*power,token:move}:{}
  }
  if(op==='canTurn'&&id==='band222')return mechanical(id).legal(args[0],args[1])
  if(op==='canTurn'&&id==='sq1'){try{special(id,'turn',args);return true}catch{return false}}
  if(op==='canTurn')return true
  if(op==='edit'&&id==='gearshift'){
    const [state,position,color]=args, i=Number(position), v=Number(color)
    return v<teeth[i]?state.slice(0,i)+v+state.slice(i+1):state
  }
  if(op==='definition'&&builtinScenes[id])return {...definitionFor(id),scene:solidScene(builtinScenes[id])}
  if(op==='definition'&&isMechanism(id)){
    const def=id==='gearshift'?mechanics(id,op,args):special(id,op,args)
    return {...def,scene:invoke('mechanism',id,def.solved)}
  }
  if(id==='mirror'){
    if(op==='lessons')return courses(id)
    if(op==='calibrate')return calibrationError(JSON.parse(args[0]))||''
    return invoke(op,'333',...args)
  }
  if(id==='picture')return picture(op,args)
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

function definitionFor(id) {
  if(id==='picture')return picture('definition',[])
  if(id==='band222')return mechanics(id,'definition',[])
  const def=definition(id==='mirror'?'333':id)
  return {faces:def.faceOrder,size:def.faceSize,solved:def.solved,moves:Object.keys(def.turns)}
}
