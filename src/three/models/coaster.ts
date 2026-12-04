import * as THREE from 'three';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { pla, extrude, textGeo, Part, GOLD } from '../kit';

export type CoasterKind = 'hex' | 'wave' | 'custom';
const R = 2.1, BASE = .26;

/**
 * Coaster in four pieces: base disc · two-colour inlay (honeycomb, waves or a monogram) ·
 * raised rim · anti-slip feet. The raised pattern sits flush, so a glass stands flat.
 */
export class Coaster {
  group = new THREE.Group();
  parts!: Record<'base' | 'inlay' | 'rim' | 'feet', Part>;
  anchors!: Record<'base' | 'inlay' | 'rim' | 'feet', THREE.Object3D>;
  mats: { base: THREE.MeshPhysicalMaterial; baseCap: THREE.MeshPhysicalMaterial; inlay: THREE.MeshPhysicalMaterial };
  private inlay = new THREE.Group();
  private text = 'A&M';

  constructor(private font: Font, public kind: CoasterKind, base = 0x18181a, inlay = GOLD, text?: string) {
    this.mats = { base: pla(base), baseCap: pla(base, 'matte', false), inlay: pla(inlay, inlay === GOLD ? 'silk' : 'matte', false) };
    if (text) this.text = text;
    const shape = this.outline(R);
    const baseMesh = new THREE.Mesh(extrude(shape, BASE, .04), [this.mats.baseCap, this.mats.base]);
    const rimShape = this.outline(R); rimShape.holes.push(new THREE.Path(this.outline(R - .2).getPoints(48).reverse()));
    const rim = new THREE.Mesh(extrude(rimShape, .1, .02), [this.mats.baseCap, this.mats.base]); rim.position.z = BASE;
    const feet = new THREE.Group();
    const felt = new THREE.MeshStandardMaterial({ color: 0x2c2a27, roughness: 1 });
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2 + Math.PI / 4;
      const f = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .06, 24), felt);
      f.rotation.x = Math.PI / 2; f.position.set(Math.cos(a) * 1.35, Math.sin(a) * 1.35, -.07); feet.add(f);
    }
    this.inlay.position.z = BASE;
    this.buildInlay();
    this.group.add(baseMesh, rim, this.inlay, feet);
    this.parts = {
      base: new Part(baseMesh, new THREE.Vector3(0, 0, 0)),
      inlay: new Part(this.inlay, new THREE.Vector3(0, 0, 1.1)),
      rim: new Part(rim, new THREE.Vector3(0, 0, 2)),
      feet: new Part(feet, new THREE.Vector3(0, 0, -.9))
    };
    this.anchors = { base: anchor(baseMesh, R, -.4, .1), inlay: anchor(this.inlay, R - .5, .7, .1), rim: anchor(rim, -R, .6, .1), feet: anchor(feet, -1, -1, 0) };
  }

  private outline(r: number) {
    const s = new THREE.Shape();
    if (this.kind === 'hex') {
      for (let i = 0; i <= 6; i++) {
        const a = i / 6 * Math.PI * 2 + Math.PI / 6, x = Math.cos(a) * r, y = Math.sin(a) * r;
        i ? s.lineTo(x, y) : s.moveTo(x, y);
      }
    } else s.absarc(0, 0, r, 0, Math.PI * 2, false);
    return s;
  }

  private buildInlay() {
    this.inlay.children.slice().forEach(c => { this.inlay.remove(c); (c as THREE.Mesh).geometry?.dispose(); });
    const m = this.mats.inlay;
    if (this.kind === 'hex') {
      // honeycomb cells, clipped to the hexagon
      const cell = .3, gap = .07, geo = extrude(hexShape(cell - gap / 2), .07, .012);
      for (let q = -6; q <= 6; q++) for (let r = -6; r <= 6; r++) {
        const x = cell * Math.sqrt(3) * (q + r / 2), y = cell * 1.5 * r;
        if (Math.hypot(x, y) > R - .5) continue;
        if ((q * 7 + r * 13) % 5 === 0) continue;               // a few empty cells look hand-made
        const h = new THREE.Mesh(geo, m); h.position.set(x, y, 0); this.inlay.add(h);
      }
    } else if (this.kind === 'wave') {
      // concentric wavy rings
      for (let k = 0; k < 4; k++) {
        const r0 = .35 + k * .42, s = new THREE.Shape(), hole = new THREE.Path();
        const wav = (r: number, a: number) => r + Math.sin(a * 6 + k * .8) * .06;
        for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, r = wav(r0 + .17, a); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
        for (let i = 96; i >= 0; i--) { const a = i / 96 * Math.PI * 2, r = wav(r0, a); i === 96 ? hole.moveTo(Math.cos(a) * r, Math.sin(a) * r) : hole.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
        s.holes.push(hole);
        this.inlay.add(new THREE.Mesh(extrude(s, .07, .012), m));
      }
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(.16, .16, .07, 24), m); dot.rotation.x = Math.PI / 2; dot.position.z = .035; this.inlay.add(dot);
    } else {
      // monogram + a thin inner ring
      const ring = new THREE.Shape(); ring.absarc(0, 0, R - .42, 0, Math.PI * 2, false);
      const rh = new THREE.Path(); rh.absarc(0, 0, R - .52, 0, Math.PI * 2, true); ring.holes.push(rh);
      this.inlay.add(new THREE.Mesh(extrude(ring, .07, .012), m));
      const g = textGeo(this.font, this.text.trim().toUpperCase().slice(0, 6) || ' ', .9, .09);
      const w = g.boundingBox!.max.x - g.boundingBox!.min.x;
      const t = new THREE.Mesh(g, m); t.scale.setScalar(Math.min(1, 2.5 / Math.max(w, .01)));
      this.inlay.add(t);
    }
  }

  setText(s: string) { if (this.kind !== 'custom') return; this.text = s || ' '; this.buildInlay(); }
  setColors(base?: number, inlay?: number) {
    if (base !== undefined) { this.mats.base.color.set(base); this.mats.baseCap.color.set(base); }
    if (inlay !== undefined) { this.mats.inlay.color.set(inlay); this.mats.inlay.metalness = inlay === GOLD ? .45 : 0; this.mats.inlay.roughness = inlay === GOLD ? .32 : .55; }
  }
  explode(e: number) { Object.values(this.parts).forEach(p => p.set(e)); }
}

function hexShape(r: number) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2 + Math.PI / 6; i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  return s;
}
function anchor(parent: THREE.Object3D, x: number, y: number, z: number) { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; }
