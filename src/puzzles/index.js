import { pocket } from './pocket.js';
import { pyraminx } from './pyraminx.js';
import { solveInPyraminxWorker } from './pyraminx-client.js';
import { pocketLessons,pyramidLessons } from './lessons.js';

const catalog = {
  '222': {...pocket, lessons:pocketLessons},
  pyram: {...pyraminx, lessons:pyramidLessons, solve:solveInPyraminxWorker},
};
export function getPuzzle(id) {
  const puzzle=catalog[id];
  if(!puzzle) throw Error('未知魔方：'+id);
  return puzzle;
}
