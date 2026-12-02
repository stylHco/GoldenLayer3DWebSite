import * as THREE from 'three';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { pla, roundedRect, circlePath, extrude, textGeo, Part, GOLD } from '../kit';

export interface KeychainOpts { text: string; base: number; inlay: number; letters: number }

/**
 * Name keychain in five parts: base plate · colour inlay · raised letters ·
 * ring · split ring. The tag grows with the text. Parts expose explode offsets.
 */
export class Keychain {
  group = new THREE.Group();
  parts: Record<'base' | 'inlay' | 'letters' | 'ring' | 'split', Part>;
  anchors: Record<'base' | 'inlay' | 'letters' | 'ring' | 'split', THREE.Object3D>;
  mats: { base: THREE.MeshPhysicalMaterial; baseCap: THREE.MeshPhysicalMaterial; inlay: THREE.MeshPhysicalMaterial; letters: THREE.MeshPhysicalMaterial; metal: THREE.MeshPhysicalMaterial };
  private meshes: Record<string, THREE.Mesh | THREE.Group> = {};
  width = 4;

  constructor(private font: Font, public opts: KeychainOpts) {
    this.mats = {
      base: pla(opts.base, opts.base === GOLD ? 'silk' : 'matte'),
      baseCap: pla(opts.base, opts.base === GOLD ? 'silk' : 'matte', false),
      inlay: pla(opts.inlay, 'matte', false),
      letters: pla(opts.letters, opts.letters === GOLD ? 'silk' : 'matte'),
      metal: pla(0xc9ccd2, 'metal')
    };
    this.anchors = { base: new THREE.Object3D(), inlay: new THREE.Object3D(), letters: new THREE.Object3D(), ring: new THREE.Object3D(), split: new THREE.Object3D() };
    this.parts = {} as never;
    this.build();
  }

  private build() {
    const { font, opts, mats } = this;
    const text = opts.text.trim().toUpperCase().slice(0, 12) || ' ';
    const letterGeo = textGeo(font, text, .62, .16);
    const tw = letterGeo.boundingBox!.max.x - letterGeo.boundingBox!.min.x;
    const w = Math.max(3.4, tw + 2.2), h = 1.8;
    this.width = w;
    const holeX = -w / 2 + .58, cx = .32;

    const baseShape = roundedRect(w, h, .72); baseShape.holes.push(circlePath(.27, holeX, 0));
    const base = new THREE.Mesh(extrude(baseShape, .3), [mats.baseCap, mats.base]);
    const inlay = new THREE.Mesh(extrude(roundedRect(w - 1.45, 1.26, .48, cx, 0), .06, .02), mats.inlay);
    inlay.position.z = .34;
    const letters = new THREE.Mesh(letterGeo, mats.letters);
    letters.position.set(cx, 0, .42);

    const ring = new THREE.Mesh(new THREE.TorusGeometry(.44, .055, 16, 64), mats.metal);
    ring.rotation.y = Math.PI / 2; ring.position.set(holeX - .2, 0, .15);
    const split = new THREE.Group();
    for (const dz of [-.05, .05]) {
      const t = new THREE.Mesh(new THREE.TorusGeometry(.9, .05, 14, 90, Math.PI * 1.97), mats.metal);
      t.position.z = dz; t.rotation.z = dz * 4; split.add(t);
    }
    split.position.set(holeX - .2 - .42 - .85, 0, .15);

    // remove the old meshes (text/size changed) and add the new ones
    Object.values(this.meshes).forEach(m => { this.group.remove(m); m.traverse(c => (c as THREE.Mesh).geometry?.dispose()); });
    this.meshes = { base, inlay, letters, ring, split };
    this.group.add(base, inlay, letters, ring, split);

    this.parts = {
      base: new Part(base, new THREE.Vector3(0, -.2, -.6)),
      inlay: new Part(inlay, new THREE.Vector3(0, .1, 1.3)),
      letters: new Part(letters, new THREE.Vector3(0, .3, 2.6)),
      ring: new Part(ring, new THREE.Vector3(-1.1, .7, .6), new THREE.Euler(.4, 0, .5)),
      split: new Part(split, new THREE.Vector3(-2.2, 1.3, .2), new THREE.Euler(.6, .4, .3))
    };
    // label anchors sit on the edge of each part
    this.anchors.base.position.set(w / 2 - .2, -h / 2, .15); base.add(this.anchors.base);
    this.anchors.inlay.position.set((w - 1.45) / 2 + cx - .1, .5, .06); inlay.add(this.anchors.inlay);
    this.anchors.letters.position.set(tw / 2, .3, .16); letters.add(this.anchors.letters);
    this.anchors.ring.position.set(0, .44, 0); ring.add(this.anchors.ring);
    this.anchors.split.position.set(0, .9, 0); split.add(this.anchors.split);
  }

  explode(e: number) { Object.values(this.parts).forEach(p => p.set(e)); }

  setText(text: string) { this.opts.text = text; this.build(); }
  setColors(c: Partial<KeychainOpts>) {
    Object.assign(this.opts, c);
    if (c.base !== undefined) { this.mats.base.color.set(c.base); this.mats.baseCap.color.set(c.base); }
    if (c.letters !== undefined) this.mats.letters.color.set(c.letters);
    if (c.inlay !== undefined) this.mats.inlay.color.set(c.inlay);
    for (const k of ['base', 'baseCap', 'letters'] as const) {
      const isGold = (k === 'letters' ? this.opts.letters : this.opts.base) === GOLD;
      this.mats[k].metalness = isGold ? .45 : 0; this.mats[k].roughness = isGold ? .32 : .55;
    }
  }
}
