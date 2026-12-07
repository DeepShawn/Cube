let idleWorker;
export function solveInPyraminxWorker(a,b,{signal}={}) {
  const abortError=()=>new DOMException('已取消计算。','AbortError');
  if(signal?.aborted) return Promise.reject(abortError());
  const worker=idleWorker || (import.meta.env.DEV
    ? new Worker(new URL('./pyraminx-worker.js',import.meta.url),{type:'module'})
    : new Worker(new URL('./pyraminx-worker.js',import.meta.url)));
  idleWorker=null;
  return new Promise((resolve,reject)=>{
    function finish() {
      signal?.removeEventListener('abort',abort);
      worker.onmessage=null; worker.onerror=null; worker.onmessageerror=null;
    }
    function fail(error) { finish();worker.terminate();reject(error); }
    function abort() { fail(abortError()); }
    worker.onerror=()=>fail(Error('无法载入金字塔求解器。'));
    worker.onmessageerror=()=>fail(Error('求解结果读取失败。'));
    signal?.addEventListener('abort',abort,{once:true});
    worker.onmessage=({data})=>{
      finish();if(idleWorker) worker.terminate(); else idleWorker=worker;
      if(data.error) reject(Error(data.error)); else resolve(data.moves);
    };
    try { worker.postMessage({a,b}); } catch(error) { fail(error); }
  });
}
