import assert from 'node:assert/strict'
import test from 'node:test'
import { SOLVED, validate } from '../src/cube.js'
import { buildFrames, LESSONS } from '../src/lessons.js'

const sideStarts = [9, 18, 36, 45]
const bottomCross = [28, 30, 32, 34, ...sideStarts.map(start => start + 7)]
const bottomLayer = [27, 28, 29, 30, 31, 32, 33, 34, 35,
  ...sideStarts.flatMap(start => [start + 6, start + 7, start + 8])]
const firstTwoLayers = [...bottomLayer, ...sideStarts.flatMap(start => [start + 3, start + 5])]
const topCross = [1, 3, 5, 7]
const matchedEdges = [...topCross, ...sideStarts.map(start => start + 1)]
const topCorners = [[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11]]
const matched = (state, indices) => indices.every(i => state[i] === SOLVED[i])
function correctCorner(state, indices) {
  return indices.map(i => state[i]).sort().join('') === indices.map(i => SOLVED[i]).sort().join('')
}
const milestones = [
  state => matched(state, bottomCross),
  state => matched(state, bottomLayer),
  state => matched(state, firstTwoLayers),
  state => matched(state, topCross),
  state => matched(state, matchedEdges),
  state => topCorners.every(indices => correctCorner(state, indices)),
  state => state === SOLVED,
]

test('七段教程从合法局面首尾相接，每段建立新目标并保留先前目标', () => {
  for (const [i, lesson] of LESSONS.entries()) {
    const frames = buildFrames(lesson)
    for (const frame of frames) assert.equal(validate(frame), null)
    assert.equal(frames.length, lesson.moves.length + 1)
    assert.equal(frames.at(-1), lesson.target)
    assert.equal(milestones[i](frames[0]), false, lesson.title + '应有未解案例')
    for (const previous of milestones.slice(0, i + 1)) assert.ok(previous(lesson.target), lesson.title)
    if (i > 0) assert.equal(lesson.start, LESSONS[i - 1].target)
  }
})

test('图示与教程持方、横线、前左换棱和最后两次换角说明一致', () => {
  const daisy = LESSONS[0].start
  for (const i of topCross) assert.equal(daisy[i], 'D')
  for (const front of sideStarts) assert.equal(daisy[front + 1], SOLVED[front])
  assert.equal(LESSONS[2].start[7], 'R')
  assert.equal(LESSONS[2].start[19], 'F')
  const line = LESSONS[3].start
  assert.deepEqual(topCross.filter(i => line[i] === 'U'), [3, 5])
  const swap = LESSONS[4].start
  assert.equal(swap[19], 'L')
  assert.equal(swap[37], 'F')
  const cornerCycle = LESSONS[5].start
  assert.deepEqual(topCorners.map(indices => correctCorner(cornerCycle, indices)), [true, false, false, false])
  const last = buildFrames(LESSONS[6])
  assert.notEqual(last[0][8], 'U')
  assert.equal(last[8][8], 'U')
  assert.notEqual(last[9][8], 'U')
  assert.equal(last[25][8], 'U')
  assert.equal(last[26], SOLVED)
})

test('每个练习分支都合法、能到达声明目标，花瓣准备可直接接主线', () => {
  for (const lesson of LESSONS) {
    for (const drill of lesson.drills) {
      const frames = buildFrames(drill)
      assert.ok(frames.every(state => !validate(state)), drill.title)
      assert.equal(frames.at(-1), drill.target, drill.title)
    }
  }
  for (const drill of LESSONS[0].drills.slice(1)) {
    assert.equal(topCross.filter(i => drill.start[i] === 'D').length, 3)
    assert.equal(drill.target, LESSONS[0].start)
  }
  assert.equal(LESSONS[1].drills[1].start[8], 'D', '另一准备位为黄面朝上')
  assert.equal(LESSONS[2].drills[1].start[7], 'L', '左插目标属于左侧')
  const fromDot = buildFrames(LESSONS[3].drills[2])
  assert.deepEqual(topCross.filter(i => fromDot[0][i] === 'U'), [])
  assert.deepEqual(topCross.filter(i => fromDot[7][i] === 'U'), [1, 3])
  assert.deepEqual(topCross.filter(i => fromDot[13][i] === 'U'), [3, 5])
  const opposite = LESSONS[4].drills[1].start
  assert.deepEqual(sideStarts.filter(i => opposite[i + 1] === SOLVED[i + 1]), [9, 36])
  assert.equal(topCorners.filter(slot => correctCorner(LESSONS[5].drills[1].start, slot)).length, 0)
})
