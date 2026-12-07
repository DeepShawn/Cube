import {solveCatalog} from './engine.js';
self.onmessage=({data:{model,a,b,options}})=>{
  try {self.postMessage({moves:solveCatalog(model,a,b,options)});}
  catch(e){self.postMessage({error:e.message});}
};
