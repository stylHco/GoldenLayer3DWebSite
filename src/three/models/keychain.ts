import * as THREE from 'three';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { pla, roundedRect, circlePath, extrude, textGeo, Part, GOLD } from '../kit';

export interface KeychainOpts { text: string; base: number; inlay: number; letters: number; shape?: 'tag' | 'heart' }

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

  /** centre the whole keychain (tag + hardware) on the group origin and scale it to a target width */
  fit(target: number, maxScale = 1) {
    this.group.position.set(0, 0, 0); this.group.scale.setScalar(1); this.explode(0);
    this.group.updateMatrixWorld(true);
    const parent = this.group.parent; if (parent) parent.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.group.matrixWorld).invert();
    const box = new THREE.Box3().setFromObject(this.group).applyMatrix4(inv);
    const size = new THREE.Vector3(), c = new THREE.Vector3(); box.getSize(size); box.getCenter(c);
    const k = Math.min(maxScale, target / Math.max(size.x, size.y * 1.4, .01));
    this.group.scale.setScalar(k); this.group.position.set(-c.x * k, -c.y * k, 0);
    return k;
  }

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
    const heart = opts.shape === 'heart';
    const letterGeo = textGeo(font, text, heart ? .42 : .62, .16);
    const tw = letterGeo.boundingBox!.max.x - letterGeo.boundingBox!.min.x;
    const w = heart ? 3.2 : Math.max(3.4, tw + 2.2), h = heart ? 3 : 1.8;
    this.width = w;
    const holeX = heart ? -1.02 : -w / 2 + .58, holeY = heart ? .62 : 0, cx = heart ? .1 : .32;

    const baseShape = heart ? heartShape(1.55, 0, 0) : roundedRect(w, h, .72); baseShape.holes.push(circlePath(.24, holeX, holeY));
    const base = new THREE.Mesh(extrude(baseShape, .3), [mats.baseCap, mats.base]);
    const inlay = new THREE.Mesh(extrude(heart ? heartShape(1.02, .12, -.12) : roundedRect(w - 1.45, 1.26, .48, cx, 0), .06, .02), mats.inlay);
    inlay.position.z = .34;
    const letters = new THREE.Mesh(letterGeo, mats.letters);
    letters.position.set(heart ? .12 : cx, heart ? -.05 : 0, .42);
    if (heart) letters.scale.setScalar(Math.min(1, 1.5 / Math.max(tw, .01)));

    // ── hardware, like the real one: jump ring → short curb chain → jump ring → flat split ring
    const { hw, ring, split, linkMid } = buildHardware(mats.metal);
    hw.position.set(holeX, holeY, .15); hw.rotation.z = .45;          // hangs down-left from the hole

    // remove the old meshes (text/size changed) and add the new ones
    Object.values(this.meshes).forEach(m => { this.group.remove(m); m.traverse(c => (c as THREE.Mesh).geometry?.dispose()); });
    this.meshes = { base, inlay, letters, hw };
    this.group.add(base, inlay, letters, hw);

    this.parts = {
      base: new Part(base, new THREE.Vector3(0, -.2, -.6)),
      inlay: new Part(inlay, new THREE.Vector3(0, .1, 1.3)),
      letters: new Part(letters, new THREE.Vector3(0, .3, 2.6)),
      ring: new Part(ring, new THREE.Vector3(-.7, .5, .9), new THREE.Euler(.3, 0, -.2)),
      split: new Part(split, new THREE.Vector3(-1.6, 1.1, .3), new THREE.Euler(.5, .5, .3))
    };
    // label anchors sit on the edge of each part
    this.anchors.base.position.set(w / 2 - .2, -h / 2, .15); base.add(this.anchors.base);
    this.anchors.inlay.position.set(heart ? .9 : (w - 1.45) / 2 + cx - .1, heart ? .4 : .5, .06); inlay.add(this.anchors.inlay);
    this.anchors.letters.position.set(tw / 2, .3, .16); letters.add(this.anchors.letters);
    this.anchors.ring.position.set(0, .2, 0); linkMid.add(this.anchors.ring);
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

/** heart outline centred near (cx, cy); s ≈ half-width */
function heartShape(s: number, cx: number, cy: number) {
  const h = new THREE.Shape(), x = (v: number) => cx + v * s, y = (v: number) => cy + v * s;
  h.moveTo(x(0), y(-1));
  h.bezierCurveTo(x(-.35), y(-.62), x(-1.05), y(-.25), x(-1), y(.35));
  h.bezierCurveTo(x(-.95), y(.85), x(-.3), y(1.05), x(0), y(.55));
  h.bezierCurveTo(x(.3), y(1.05), x(.95), y(.85), x(1), y(.35));
  h.bezierCurveTo(x(1.05), y(-.25), x(.35), y(-.62), x(0), y(-1));
  return h;
}

/**
 * Key-ring hardware from the studio's photo: jump ring through the hole → 5-link curb chain →
 * jump ring → flat split ring. Built around the hole at the origin, running along −X.
 */
export function buildHardware(metal: THREE.Material) {
  const hw = new THREE.Group();
  const ring = new THREE.Group();                                      // jump rings + chain
  const jr1 = new THREE.Mesh(new THREE.TorusGeometry(.24, .045, 12, 40), metal);
  jr1.rotation.x = Math.PI / 2; jr1.position.x = -.2; ring.add(jr1);   // threads through the hole
  const linkGeo = new THREE.TorusGeometry(.13, .036, 10, 28);
  let linkMid: THREE.Object3D = jr1;
  for (let i = 0; i < 5; i++) {
    const l = new THREE.Mesh(linkGeo, metal);
    l.scale.x = 1.5; l.position.x = -.54 - i * .27;
    if (i % 2) l.rotation.x = Math.PI / 2;                             // each link turns 90° to the next
    l.rotation.z = (i % 2 ? -1 : 1) * .06;
    ring.add(l); if (i === 2) linkMid = l;
  }
  const jr2 = new THREE.Mesh(new THREE.TorusGeometry(.2, .04, 12, 36), metal);
  jr2.rotation.x = Math.PI / 2; jr2.position.x = -1.935; ring.add(jr2);
  // flat split ring: two turns of a flat steel band with a small gap
  const split = new THREE.Group();
  const band = (from: number) => {
    const sh = new THREE.Shape(), ro = .88, ri = .72, a0 = from, a1 = from + Math.PI * 2 - .22;
    sh.absarc(0, 0, ro, a0, a1, false); sh.lineTo(Math.cos(a1) * ri, Math.sin(a1) * ri);
    sh.absarc(0, 0, ri, a1, a0, true); sh.closePath();
    return new THREE.Mesh(extrude(sh, .03, .008), metal);
  };
  const t1 = band(1.2), t2 = band(1.55); t1.position.z = -.035; t2.position.z = .012;
  split.add(t1, t2); split.position.x = -1.935 - .8;
  hw.add(ring, split);
  return { hw, ring, split, linkMid };
}
