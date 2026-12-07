import {FACES,invert,scramble} from '../src/cube.js'
import {computeSolution} from '../src/solve-worker.js'
import {pictureSolved,pictureMove,pictureError,pictureCorrection,pictureTiles,PICTURE_LESSONS} from '../src/picture/rules.js'

const pack=({colors,centers})=>colors+centers.join('')
const unpack=text=>({colors:text.slice(0,54),centers:[...text.slice(54)].map(Number)})
const solved=pictureSolved()
const moves=[...FACES].flatMap(face=>[face,face+"'",face+"2"])

export function picture(op,args) {
  if(op==='definition')return {faces:[...FACES],size:9,solved:pack(solved),moves}
  if(op==='scramble')return scramble()
  if(op==='lessons')return PICTURE_LESSONS.map(({title,steps,algorithm})=>({
    title,text:steps.join('\n\n'),moves:algorithm,target:pack(solved),
    start:pack(invert(algorithm).reduce(pictureMove,solved))
  }))
  const state=unpack(args[0])
  if(op==='tiles')return pictureTiles(state).map(tile=>tile?4*tile.home+tile.direction:-1)
  if(op==='validate')return pictureError(state)||''
  if(op==='turn')return pack(pictureMove(state,args[1]))
  if(op==='solve'){
    const target=unpack(args[1])
    for(const s of [state,target]){const error=pictureError(s);if(error)throw Error(error)}
    return pictureCorrection(state,target,state.colors===target.colors?[]:computeSolution(state.colors,target.colors))
  }
  throw Error('未知图案三阶操作')
}
