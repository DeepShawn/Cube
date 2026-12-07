import { validate } from './cube.js';

let idleWorker = null;
const abortError = () => new DOMException('已取消计算。', 'AbortError');

function createSolverWorker() {
  // The dev server serves ESM imports. Vite compiles the production worker
  // to a classic IIFE; cubejs's legacy build relies on classic-script this.
  if (import.meta.env.DEV) {
    return new Worker(new URL('./solve-worker.js', import.meta.url), { type: 'module' });
  }
  return new Worker(new URL('./solve-worker.js', import.meta.url));
}

export async function solveBetween(a, b, { signal } = {}) {
  if (signal?.aborted) throw abortError();
  const startError = validate(a);
  if (startError) throw new Error('起点：' + startError);
  const targetError = validate(b);
  if (targetError) throw new Error('目标：' + targetError);
  if (a === b) return [];
  const worker = idleWorker ?? createSolverWorker();
  idleWorker = null;

  return new Promise((resolve, reject) => {
    function cleanUp() {
      worker.onmessage = null;
      worker.onerror = null;
      worker.onmessageerror = null;
      signal?.removeEventListener('abort', abort);
    }
    function fail(error) {
      cleanUp();
      worker.terminate();
      reject(error);
    }
    function abort() {
      fail(abortError());
    }
    signal?.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }) => {
      cleanUp();
      // Keep the initialized search tables for the next request.
      if (idleWorker) worker.terminate();
      else idleWorker = worker;
      if (data.error) reject(new Error(data.error));
      else resolve(data.moves);
    };
    worker.onerror = () => fail(new Error('求解模块加载失败，请刷新页面重试。'));
    worker.onmessageerror = () => fail(new Error('无法读取求解结果，请重新计算。'));
    try {
      worker.postMessage({ a, b });
    } catch (error) {
      fail(error);
    }
  });
}
