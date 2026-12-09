"use client";
/**
 * buildTextPrint(): rasterise on the main thread (needs fonts), then hand the
 * heavy slicing to a Web Worker. Falls back to the main thread if workers are
 * unavailable. Concurrent requests for the same text are de-duplicated.
 */
import { rasterizeText, resolveParams, toolpathFromMask, type ToolpathOptions } from "./toolpath";
import { buildExtrusionArrays, type ExtrusionArrays } from "./extrusionArrays";

let worker: Worker | null = null;
let workerBroken = false;
let seq = 0;
const pending = new Map<number, { resolve: (a: ExtrusionArrays) => void; reject: (e: unknown) => void }>();
const cache = new Map<string, Promise<ExtrusionArrays>>();

function getWorker(): Worker | null {
  if (workerBroken || typeof Worker === "undefined") return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./toolpath.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; arrays?: ExtrusionArrays; error?: string }>) => {
      const p = pending.get(e.data.id);
      if (!p) return;
      pending.delete(e.data.id);
      if (e.data.arrays) p.resolve(e.data.arrays);
      else p.reject(new Error(e.data.error));
    };
    worker.onerror = () => {
      workerBroken = true;
      pending.forEach((p) => p.reject(new Error("worker failed")));
      pending.clear();
    };
    return worker;
  } catch {
    workerBroken = true;
    return null;
  }
}

function inline(opts: ToolpathOptions): ExtrusionArrays {
  return buildExtrusionArrays(toolpathFromMask(rasterizeText(opts), resolveParams(opts)));
}

export function buildTextPrint(opts: ToolpathOptions): Promise<ExtrusionArrays> {
  const key = JSON.stringify(opts);
  const hit = cache.get(key);
  if (hit) return hit;
  const job = (async () => {
    const w = getWorker();
    if (!w) return inline(opts);
    const mask = rasterizeText(opts);
    const params = resolveParams(opts);
    try {
      return await new Promise<ExtrusionArrays>((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        w.postMessage({ id, mask, params }, [mask.alpha.buffer]);
      });
    } catch {
      return inline(opts);
    }
  })();
  cache.set(key, job);
  // geometry buffers are transferred into a BufferGeometry, so keep a cache of
  // the *promise* only for in-flight dedupe, not for reuse after consumption
  job.finally(() => cache.delete(key));
  return job;
}
