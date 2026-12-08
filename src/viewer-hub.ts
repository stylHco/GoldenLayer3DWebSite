// Hands the lazily-loaded 360° viewer (three.js) to whichever page needs it,
// without pulling three.js into the main bundle.
import type { Showroom } from './three/showroom';

export interface ViewerHelpers { photoFromFile: (f: File) => Promise<HTMLCanvasElement> }
type Listener = (v: Showroom, h: ViewerHelpers) => void;

let ready: [Showroom, ViewerHelpers] | null = null;
const listeners: Listener[] = [];

/** scenes.ts calls this once the viewer exists */
export function provideViewer(v: Showroom, h: ViewerHelpers) {
  ready = [v, h];
  listeners.forEach(fn => fn(v, h));
}

/** runs now if the viewer is already there, otherwise when it arrives */
export function onViewer(fn: Listener) {
  if (ready) fn(...ready); else listeners.push(fn);
}
