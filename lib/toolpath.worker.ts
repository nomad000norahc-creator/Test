/// <reference lib="webworker" />
/**
 * Toolpath worker: SDF + marching squares + gyroid + skins + bead geometry,
 * entirely off the main thread so scrolling and the loader never stutter.
 */
import { toolpathFromMask, type MaskParams, type TextMask } from "./toolpath";
import { buildExtrusionArrays, transferables } from "./extrusionArrays";

interface Req { id: number; mask: TextMask; params: MaskParams }

self.onmessage = (e: MessageEvent<Req>) => {
  const { id, mask, params } = e.data;
  try {
    const arrays = buildExtrusionArrays(toolpathFromMask(mask, params));
    (self as unknown as Worker).postMessage({ id, arrays }, transferables(arrays));
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
