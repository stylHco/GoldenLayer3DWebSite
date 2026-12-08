// Loaded only when "Open 3D view" is tapped in the STL inbox (keeps three.js out of the admin bundle).
import { Showroom } from '../three/showroom';
import { loadFont } from '../three/kit';
import { samplePhoto } from '../three/exhibits';

export async function makeViewer(canvas: HTMLCanvasElement, file: File) {
  const v = new Showroom(canvas, await loadFont(), samplePhoto());
  return v.loadStl(file);
}
