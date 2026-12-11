import React, {useCallback} from 'react';
import PuzzleScene from './motion/PuzzleScene.jsx';
import {builtinScenes,mirrorMesh} from './motion/builtins.js';
import {useDimensions,useMirrorMode} from './mirror/mode.jsx';
import {FACE_COLORS} from './ui.jsx';
import {SOLVED} from './cube.js';
import './cube-view.css';

const silver = Object.fromEntries([..."URFDLB"].map(f=>[f,'#bbcbd5']));
const protectedCenter = index => index%9===4;

export function CubeView({state=SOLVED,onMove,onPick,transition,focus=-1}) {
  const mirror=useMirrorMode(), dimensions=useDimensions();
  const mesh = useCallback(state=>mirrorMesh(state,dimensions),[dimensions]);
  const marks = mirror ? state => [...state].map(color=>String(dimensions[color])) : undefined;
  return <div className="cube-viewport">
    <PuzzleScene scene={builtinScenes['333']} meshFor={mirror?mesh:undefined}
      state={state} transition={transition} focus={focus} onTurn={onMove} swipe onPick={onPick}
      protectedPick={protectedCenter} marks={marks} palette={mirror?silver:FACE_COLORS} title={mirror?'镜面三阶':'三阶魔方'}/>
  </div>;
}
