import * as THREE from 'three';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';

// ── tiny animation maths ───────────────────────────────────────────
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (cur: number, target: number, lambda: number, dt: number) => lerp(cur, target, 1 - Math.exp(-lambda * dt));
/** keyframes: [[p, value], …] eased between with smoothstep */
export function kf(p: number, frames: [number, number][]) {
  if (p <= frames[0][0]) return frames[0][1];
  for (let i = 1; i < frames.length; i++) {
    const [p1, v1] = frames[i];
    if (p <= p1) { const [p0, v0] = frames[i - 1]; return lerp(v0, v1, smooth(p0, p1, p)); }
  }
  return frames[frames.length - 1][1];
}
/** 0 → 1 → 0 bell between a..b..c..d */
export const bell = (p: number, a: number, b: number, c: number, d: number) => smooth(a, b, p) * (1 - smooth(c, d, p));

// ── PLA materials (with visible layer lines on the sides) ──────────
let layerTex: THREE.Texture | null = null;
function layerLines() {
  if (layerTex) return layerTex;
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d')!;
  for (let y = 0; y < 64; y++) { const v = 128 + Math.sin((y / 64) * Math.PI * 2 * 8) * 70; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 4, 1); }
  layerTex = new THREE.CanvasTexture(c);
  layerTex.wrapS = layerTex.wrapT = THREE.RepeatWrapping;
  layerTex.repeat.set(1, 6);
  return layerTex;
}

export type Finish = 'matte' | 'silk' | 'metal';
export function pla(color: THREE.ColorRepresentation, finish: Finish = 'matte', layered = true) {
  const m = new THREE.MeshPhysicalMaterial({
    color,
    roughness: finish === 'silk' ? .32 : finish === 'metal' ? .22 : .55,
    metalness: finish === 'silk' ? .45 : finish === 'metal' ? .95 : 0,
    clearcoat: finish === 'matte' ? 0 : .5, clearcoatRoughness: .4
    // no sheen: on the transparent 3D canvases it lets the background show through light colours
  });
  if (layered && finish !== 'metal') { m.bumpMap = layerLines(); m.bumpScale = .6; }
  return m;
}
export const GOLD = 0xd7ad67;

// ── shapes ─────────────────────────────────────────────────────────
export function roundedRect(w: number, h: number, r: number, cx = 0, cy = 0) {
  const s = new THREE.Shape();
  const x = cx - w / 2, y = cy - h / 2;
  r = Math.min(r, w / 2, h / 2);
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function circlePath(r: number, cx = 0, cy = 0) {
  const p = new THREE.Path(); p.absarc(cx, cy, r, 0, Math.PI * 2, true); return p;
}
export function extrude(shape: THREE.Shape | THREE.Shape[], depth: number, bevel = .04) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 24 });
  g.computeVertexNormals();
  return g;
}

// ── fonts (Latin + Greek + Cyrillic, loaded lazily) ───────────────
let fontPromise: Promise<Font> | null = null;
export function loadFont() {
  fontPromise ??= import('../assets/font-bold.typeface.json').then(m => new Font((m as { default: unknown }).default as never));
  return fontPromise;
}
export function textGeo(font: Font, text: string, size: number, depth: number) {
  const g = new TextGeometry(text || ' ', { font, size, depth, curveSegments: 6, bevelEnabled: true, bevelThickness: depth * .15, bevelSize: size * .018, bevelSegments: 2 });
  g.computeBoundingBox();
  const b = g.boundingBox!;
  g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, 0);
  g.computeBoundingBox();
  return g;
}

/** A part that moves between its assembled position and an exploded offset */
export class Part {
  home: THREE.Vector3; homeRot: THREE.Euler;
  constructor(public obj: THREE.Object3D, public offset: THREE.Vector3, public rotOffset = new THREE.Euler()) {
    this.home = obj.position.clone(); this.homeRot = obj.rotation.clone();
  }
  set(e: number) {
    this.obj.position.copy(this.home).addScaledVector(this.offset, e);
    this.obj.rotation.set(this.homeRot.x + this.rotOffset.x * e, this.homeRot.y + this.rotOffset.y * e, this.homeRot.z + this.rotOffset.z * e);
  }
}

export function disposeTree(o: THREE.Object3D) {
  o.traverse(c => { const m = c as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); });
}
