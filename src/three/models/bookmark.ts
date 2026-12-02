import * as THREE from 'three';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { pla, roundedRect, circlePath, extrude, textGeo, Part, GOLD } from '../kit';

const BW = 1.9, BH = 6.4;

/** Layered bookmark: body · three colour waves · name lettering · tassel. Plus a book. */
export class Bookmark {
  group = new THREE.Group();
  mark = new THREE.Group();
  book = new THREE.Group();
  bookCover: THREE.Group;
  parts!: Record<'body' | 'layers' | 'spine' | 'tassel', Part>;
  waves: Part[] = [];
  anchors: Record<'body' | 'layers' | 'spine' | 'tassel', THREE.Object3D>;
  private letters?: THREE.Mesh;
  private lettersMat = pla(GOLD, 'silk');

  constructor(private font: Font, text: string) {
    const bodyShape = roundedRect(BW, BH, .4); bodyShape.holes.push(circlePath(.16, 0, BH / 2 - .42));
    const ink = pla(0x18181a), inkCap = pla(0x18181a, 'matte', false);
    const body = new THREE.Mesh(extrude(bodyShape, .14, .03), [inkCap, ink]);
    this.mark.add(body);

    // three wavy colour layers, each one a filament change higher up
    const layerGroup = new THREE.Group();
    const cols = [0xf1eee6, 0xe8836b, GOLD];
    cols.forEach((col, i) => {
      const top = -BH / 2 + 1.1 + i * .85;
      const s = new THREE.Shape();
      const x0 = -BW / 2 + .12, x1 = BW / 2 - .12, y0 = -BH / 2 + .14;
      s.moveTo(x0 + .26, y0); s.lineTo(x1 - .26, y0); s.quadraticCurveTo(x1, y0, x1, y0 + .26);
      s.lineTo(x1, top);
      for (let k = 0; k <= 24; k++) { const x = x1 - (k / 24) * (x1 - x0); s.lineTo(x, top + Math.sin(k / 24 * Math.PI * 2 + i * 1.3) * .22); }
      s.lineTo(x0, y0 + .26); s.quadraticCurveTo(x0, y0, x0 + .26, y0);
      const m = new THREE.Mesh(extrude(s, .05, .01), pla(col, col === GOLD ? 'silk' : 'matte', false));
      m.position.z = .16 + i * .055;
      layerGroup.add(m);
      this.waves.push(new Part(m, new THREE.Vector3(0, 0, .55 + i * .5)));
    });
    this.mark.add(layerGroup);

    // tassel: cord through the hole + a little bundle of threads
    const tassel = new THREE.Group();
    const cordMat = new THREE.MeshStandardMaterial({ color: 0xd7ad67, roughness: .6, metalness: .2 });
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, BH / 2 - .42, .07), new THREE.Vector3(.25, BH / 2 + .5, .1), new THREE.Vector3(.9, BH / 2 + .55, .1), new THREE.Vector3(1.25, BH / 2 - .2, .1)]);
    tassel.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, .04, 8), cordMat));
    const head = new THREE.Mesh(new THREE.SphereGeometry(.13, 16, 12), cordMat); head.position.set(1.25, BH / 2 - .28, .1); tassel.add(head);
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, r = .05 + (i % 3) * .025;
      const thread = new THREE.Mesh(new THREE.CylinderGeometry(.018, .012, 1.3, 5), cordMat);
      thread.position.set(1.25 + Math.cos(a) * r, BH / 2 - .95, .1 + Math.sin(a) * r);
      thread.rotation.z = Math.cos(a) * .06; tassel.add(thread);
    }
    this.mark.add(tassel);

    this.parts = {
      body: new Part(body, new THREE.Vector3(0, 0, -.6)),
      layers: new Part(layerGroup, new THREE.Vector3(0, 0, 0)),
      spine: new Part(new THREE.Object3D(), new THREE.Vector3()),
      tassel: new Part(tassel, new THREE.Vector3(1.2, 1.1, .3), new THREE.Euler(0, 0, -.3))
    };
    this.anchors = {
      body: anchor(body, -BW / 2, -BH / 2 + .5, .1),
      layers: anchor(layerGroup.children[2], BW / 2 - .1, -BH / 2 + 2.6, .1),
      spine: new THREE.Object3D(),
      tassel: anchor(head, .15, 0, 0)
    };
    this.setText(text);

    // a book to slide into at the end
    const cover = pla(0x7a2632), pages = new THREE.MeshStandardMaterial({ color: 0xf3ecdc, roughness: .9 });
    const BKW = 4.6, BKH = 6.2;
    const back = new THREE.Mesh(new THREE.BoxGeometry(BKW, BKH, .12), cover); back.position.set(BKW / 2, 0, -.52);
    const block1 = new THREE.Mesh(new THREE.BoxGeometry(BKW - .2, BKH - .25, .38), pages); block1.position.set(BKW / 2, 0, -.26);
    const block2 = block1.clone(); block2.position.z = .26;
    this.bookCover = new THREE.Group();
    const front = new THREE.Mesh(new THREE.BoxGeometry(BKW, BKH, .12), cover); front.position.set(BKW / 2, 0, 0);
    const title = new THREE.Mesh(new THREE.PlaneGeometry(2.2, .05), new THREE.MeshStandardMaterial({ color: GOLD, metalness: .8, roughness: .3 })); title.position.set(BKW / 2, 1.6, .065);
    this.bookCover.add(front, title); this.bookCover.position.z = .52;
    const spine = new THREE.Mesh(new THREE.BoxGeometry(.14, BKH, 1.16), cover); spine.position.set(0, 0, 0);
    this.book.add(back, block1, block2, this.bookCover, spine);
    this.book.position.set(-BKW / 2 + .2, -1.6, 0);
    this.book.visible = false;

    this.group.add(this.mark, this.book);
  }

  setText(text: string) {
    if (this.letters) { this.mark.remove(this.letters); this.letters.geometry.dispose(); }
    const g = textGeo(this.font, text.trim().toUpperCase().slice(0, 14) || ' ', .36, .09);
    const tw = g.boundingBox!.max.x - g.boundingBox!.min.x;
    const s = Math.min(1, 3.4 / Math.max(tw, .01));
    this.letters = new THREE.Mesh(g, this.lettersMat);
    this.letters.rotation.z = Math.PI / 2; this.letters.scale.setScalar(s);
    this.letters.position.set(0, .9, .16);
    this.mark.add(this.letters);
    this.parts.spine = new Part(this.letters, new THREE.Vector3(0, 0, 2.2));
    this.anchors.spine.position.set(tw / 2, .2, .1); this.letters.add(this.anchors.spine);
  }

  explode(e: number) {
    this.parts.body.set(e); this.parts.tassel.set(e); this.parts.spine.set(e);
    this.waves.forEach(w => w.set(e));
  }
}

function anchor(parent: THREE.Object3D, x: number, y: number, z: number) { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; }
