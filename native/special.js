import {clockSolved,clockMove,clockScramble,solveClock,validateClock,editClockDial,clockWheel,flipPins,CLOCK_GROUPS} from '../src/special/clock-rules.js'
import {squareSolved,squareMove,squareScramble,solveSquare,validateSquare,PIECES,inverseSquare} from '../src/special/square-rules.js'
import {SPECIAL_LESSONS,inverseClock} from '../src/special/rules.js'
const encode=n=>n.map(x=>String.fromCharCode(65+x)).join('')
const decode=s=>s.split('').map(c=>c.charCodeAt(0)-65)
const unpack=s=>{const n=decode(s);return {rings:[n.slice(0,12),n.slice(12,24)],middle:n[24]}}
const pack=s=>encode([...s.rings[0],...s.rings[1],s.middle])
export const mechanismState = (id,state) => id==='clock' ? decode(state) : id==='sq1' ? unpack(state) : state
export function special(id,op,args){
  const clock=id==='clock'
  const solved=clock?encode(clockSolved()):pack(squareSolved())
  const move=(s,m)=>clock?encode(clockMove(decode(s),m)):pack(squareMove(unpack(s),m))
  if(op==='definition'){
    const sides=['蓝','红','绿','橙']
    const labels=clock?Array.from({length:12},(_,i)=>(i||12)+' 点'):PIECES.split('').map((piece,i)=>{
      const j=i%4,k=i%8>=4?(3-j+4)%4:j, matches=i<8?[i<4?(k+3)%4:(k+1)%4,k]:[k]
      return piece+' · '+(i%8<4?'白':'黄')+matches.map(n=>sides[n]).join('')+(i<8?'角':'棱')
    })
    const moves=clock?[...CLOCK_GROUPS.flatMap(g=>[g+'1+',g+'1-']),'y2']:['(1,0)','(-1,0)','(0,1)','(0,-1)','(3,0)','(0,3)','/']
    return {faces:labels,labels,size:0,solved,moves}
  }
  if(op==='turn')return move(args[0],args[1])
  if(op==='scramble')return clock?clockScramble():squareScramble()
  if(op==='validate')return (clock?validateClock(decode(args[0])):validateSquare(unpack(args[0])))||''
  if(op==='solve')return clock?solveClock(decode(args[0]),decode(args[1])):solveSquare(unpack(args[0]),unpack(args[1]))
  if(op==='edit'){
    const i=Number(args[1]),v=Number(args[2]);
    if(clock)return encode(editClockDial(decode(args[0]),i,v))
    const s=unpack(args[0]);if(i===24)s.middle^=1;else s.rings[Math.floor(i/12)][i%12]=v;return pack(s)
  }
  if(op==='wheel')return clockWheel(args[0]?args[0].split(','):[],args[1],Number(args[2]))
  if(op==='pins')return flipPins(args[0]?args[0].split(','):[])
  if(op==='lessons')return SPECIAL_LESSONS[id].map(l=>{
    const reverse=clock?inverseClock(l.moves):inverseSquare(l.moves);
    return {title:l.title,text:l.goal+'\n\n'+l.body,moves:l.moves,start:reverse.reduce(move,solved),target:solved}
  })
}
