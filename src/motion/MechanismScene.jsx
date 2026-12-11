import React, {useCallback, useState} from 'react';
import PuzzleScene from './PuzzleScene.jsx';
import {mechanismMesh, mechanismNames} from './mechanisms.js';
import {Select} from '../ui.jsx';

const noPins = [];
const home = {clock:{yaw:.38,pitch:.28,zoom:.94},sq1:{yaw:.52,pitch:.48,zoom:.94},gearshift:{yaw:.65,pitch:.47,zoom:.88}};
const views = {
  clock:{labels:['正面','背面'],normals:[[0,0,1],[0,0,-1]]},
  sq1:{labels:['上层','下层'],normals:[[0,1,0],[0,-1,0]]},
};
export default function MechanismScene({id,pins=noPins,onPick,...props}) {
  const [focus,setFocus]=useState('-1');
  const meshFor=useCallback((state,move,raised)=>mechanismMesh(id,state,move,raised??pins),[id,pins]);
  const view=views[id];
  return <>
    {onPick&&view&&<Select aria-label="录入视角" value={focus} onValueChange={setFocus}
      items={[{value:'-1',label:'立体全览'},...view.labels.map((label,i)=>({label,value:String(i)}))]}/>}
    <PuzzleScene meshFor={meshFor} title={mechanismNames[id]} onPick={onPick} home={home[id]}
      focus={Number(focus)} referenceNormals={view?.normals} {...props}/>
  </>;
}
