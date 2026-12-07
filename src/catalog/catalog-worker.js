import {computeSolution} from '../solve-worker.js';
import {solveCatalog} from './engine.js';
self.onmessage=({data:{model,a,b,options}})=>{
  try {self.postMessage({moves:solveCatalog(model,a,b,{...options,solveSkeleton:computeSolution,allowContinuous:true})});}
  catch(e){self.postMessage({error:e.message});}
};
