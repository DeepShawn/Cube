import { solvePyraminx } from './pyraminx-search.js';
self.onmessage = ({data}) => {
  try { self.postMessage({moves:solvePyraminx(data.a,data.b)}); }
  catch(error) { self.postMessage({error:error.message}); }
};
