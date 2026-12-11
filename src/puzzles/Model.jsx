import React from 'react';
import PuzzleScene from '../motion/PuzzleScene.jsx';
import {builtinScenes} from '../motion/builtins.js';
import { FACE_COLORS } from '../ui.jsx';

export function palette(id) {
  return id==='222' ? FACE_COLORS : {F:FACE_COLORS.F, R:FACE_COLORS.R, L:FACE_COLORS.B, D:FACE_COLORS.D};
}
export function colorNames(id) {
  return id==='222' ? {U:'白',R:'红',F:'绿',D:'黄',L:'橙',B:'蓝'} : {F:'绿',R:'红',L:'蓝',D:'黄'};
}
export function Model({puzzle, state, onTurn, transition, ...editor}) {
  return <PuzzleScene scene={builtinScenes[puzzle.id]} title={puzzle.title}
    state={state} palette={palette(puzzle.id)} onTurn={onTurn} transition={transition} {...editor}/>;
}
