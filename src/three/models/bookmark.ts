import * as THREE from 'three';
import { pla, extrude, Part, GOLD } from '../kit';

/** Half-width of the clip and length of the U below the head */
const BW = 1, L = 4.4, T = .12;
/** page size of the book */
export const PW = 4.2, PH = 5.6;

/**
 * Cat clip bookmark: a flat cat head on a U-shaped frame. The inner tongue is
 * cut free on three sides, so it flexes out and clips over a page.
 * Pieces: frame (head + U) · flex tongue · face details. Plus a book to clip onto.
 */
export class CatBookmark {
  group = new THREE.Group();
  mark = new THREE.Group();
  tongue = new THREE.Group();            // pivot at the top of the tongue
  face = new THREE.Group();
  book = new THREE.Group();
  page: THREE.Mesh;
  parts: Record<'frame' | 'tongue' | 'face', Part>;
  anchors: Record<'head' | 'tongue' | 'slot', THREE.Object3D>;
  mat: THREE.MeshPhysicalMaterial; cap: THREE.MeshPhysicalMaterial;

  constructor(color = 0xb9ab98) {
    this.mat = pla(color, color === GOLD ? 'silk' : 'matte');
    this.cap = pla(color, color === GOLD ? 'silk' : 'matte', false);
    const ink = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: .7 });

    // ── outline: U frame + cat head with ears and cheek tufts
    const s = new THREE.Shape();
    s.moveTo(-BW, 0); s.lineTo(-BW, -L); s.absarc(0, -L, BW, Math.PI, Math.PI * 2, false); s.lineTo(BW, 0);
    s.lineTo(1.38, 0); s.quadraticCurveTo(1.52, 0, 1.52, .16);
    s.lineTo(1.52, .42); s.lineTo(1.7, .5); s.lineTo(1.54, .6); s.lineTo(1.68, .72); s.lineTo(1.5, .8);   // cheek tufts
    s.lineTo(1.5, 1.25); s.lineTo(1.48, 2.05); s.lineTo(.78, 1.58);                                          // right ear
    s.quadraticCurveTo(0, 1.8, -.78, 1.58);
    s.lineTo(-1.48, 2.05); s.lineTo(-1.5, 1.25);                                                              // left ear
    s.lineTo(-1.5, .8); s.lineTo(-1.68, .72); s.lineTo(-1.54, .6); s.lineTo(-1.7, .5); s.lineTo(-1.52, .42);
    s.lineTo(-1.52, .16); s.quadraticCurveTo(-1.52, 0, -1.38, 0); s.lineTo(-BW, 0);
    // eyes are cut through, like the real print
    for (const x of [-.52, .52]) { const e = new THREE.Path(); e.absellipse(x, .82, .25, .21, 0, Math.PI * 2, true, 0); s.holes.push(e); }
    // the U opening the tongue sits in (slot = .1 wide)
    const OW = .66, top = -.22;
    const hole = new THREE.Path();
    hole.moveTo(-OW, top); hole.lineTo(OW, top); hole.lineTo(OW, -L); hole.absarc(0, -L, OW, 0, -Math.PI, true); hole.lineTo(-OW, top);
    s.holes.push(hole);
    const frame = new THREE.Mesh(extrude(s, T, .025), [this.cap, this.mat]);
    this.mark.add(frame);

    // ── tongue (separate so it can flex)
    const IW = .55;
    // tongue coordinates are relative to its hinge (y = top); its arc shares the U's centre
    const cy = -L - top;
    const tongueShape = new THREE.Shape();
    tongueShape.moveTo(-IW, 0); tongueShape.lineTo(-IW, cy);
    tongueShape.absarc(0, cy, IW, Math.PI, Math.PI * 2, false); tongueShape.lineTo(IW, 0); tongueShape.lineTo(-IW, 0);
    const tongueMesh = new THREE.Mesh(extrude(tongueShape, T * .92, .02), [this.cap, this.mat]);
    this.tongue.add(tongueMesh); this.tongue.position.set(0, top, .004);
    this.mark.add(this.tongue);

    // ── face: smile + nose + inner ears (engraved dark lines)
    const line = (pts: [number, number][], r = .028) => {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, T + .03)));
      return new THREE.Mesh(new THREE.TubeGeometry(c, 32, r, 6), ink);
    };
    this.face.add(line([[-.42, .5], [-.3, .34], [-.12, .32], [0, .45]]), line([[0, .45], [.12, .32], [.3, .34], [.42, .5]]));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(.08, .1, 3), ink); nose.rotation.z = Math.PI; nose.position.set(0, .54, T + .04); nose.scale.z = .3;
    this.face.add(nose, line([[1.05, 1.55], [1.32, 1.86], [1.28, 1.4]], .022), line([[-1.05, 1.55], [-1.32, 1.86], [-1.28, 1.4]], .022));
    this.mark.add(this.face);

    this.parts = {
      frame: new Part(frame, new THREE.Vector3(0, 0, -.6)),
      tongue: new Part(this.tongue, new THREE.Vector3(0, 0, .8), new THREE.Euler(-.55, 0, 0)),
      face: new Part(this.face, new THREE.Vector3(0, 0, 1.3))
    };
    this.anchors = { head: anchor(frame, 1.5, 1.3, .1), tongue: anchor(tongueMesh, IW, -2.2, .1), slot: anchor(frame, -OW - .05, -L, .1) };

    // ── a book seen from the front: one loose page (the one we clip onto), the rest of the pages, the cover
    const paper = new THREE.MeshStandardMaterial({ color: 0xf6f0e2, roughness: .85, side: THREE.DoubleSide });
    const page = new THREE.Mesh(new THREE.BoxGeometry(PW, PH, .02), paper);                     // z = 0
    const block = new THREE.Mesh(new THREE.BoxGeometry(PW - .05, PH - .1, .55), new THREE.MeshStandardMaterial({ color: 0xeee6d2, roughness: .9 }));
    block.position.set(-.02, -.04, -.5);
    const cover = pla(0x7a2632);
    const back = new THREE.Mesh(new THREE.BoxGeometry(PW + .25, PH + .25, .1), cover); back.position.set(.08, -.04, -.83);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(.12, PH + .25, .95), cover); spine.position.set(-PW / 2 - .08, -.04, -.4);
    // a few printed "lines" on the page
    const print = new THREE.MeshBasicMaterial({ color: 0xbdb3a0 });
    for (let i = 0; i < 14; i++) {
      const w = PW - .9 - (i % 4 === 3 ? 1.4 : (i * 37 % 5) * .08);
      const l = new THREE.Mesh(new THREE.PlaneGeometry(w, .045), print); l.position.set(-PW / 2 + .45 + w / 2, PH / 2 - .9 - i * .32, .012); this.book.add(l);
    }
    this.page = page;
    this.book.add(page, block, back, spine);
    this.book.visible = false;

    this.group.add(this.mark, this.book);
  }

  setColor(c: number) {
    for (const m of [this.mat, this.cap]) { m.color.set(c); m.metalness = c === GOLD ? .45 : 0; m.roughness = c === GOLD ? .32 : .55; }
  }
  /** flex: 0 = flat, 1 = tongue bent backwards. tuck: 0 = in line with the frame, 1 = sitting behind a page */
  flex(v: number, tuck = 0) { this.tongue.rotation.x = v * .5; this.tongue.position.z = .004 - tuck * .19; }
  explode(e: number) { this.parts.frame.set(e); this.parts.face.set(e); this.parts.tongue.set(e); }
}

function anchor(parent: THREE.Object3D, x: number, y: number, z: number) { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; }
