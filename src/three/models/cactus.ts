import * as THREE from 'three';
import { pla, Part } from '../kit';
import { printModel } from '../glb';
import { buildHardware } from './keychain';

export type CactusDesign = 'happy' | 'angry' | 'gun';
const MM = 1 / 12;            // scene units per millimetre (a 58 mm keychain ≈ 4.8 units, like the name tags)

/**
 * The studio's "Spikey" cactus keychains, straight from the print files: a black base with
 * outlines, and green / red / white colour layers printed face-down in one go, plus the real
 * key-ring hardware (jump ring, chain, flat split ring) hanging from the tab.
 * Loads asynchronously — the group is empty for a moment, then the model pops in.
 */
export class CactusKeychain {
  group = new THREE.Group();
  ready: Promise<void>;
  parts: Partial<Record<'base' | 'body' | 'face' | 'ring' | 'split', Part>> = {};
  anchors: Record<'base' | 'body' | 'face' | 'ring' | 'split', THREE.Object3D>;
  hardware = new THREE.Group();
  metal = pla(0xc9ccd2, 'metal');
  /** size in units (after load) */
  size = new THREE.Vector3(4.2, 4.8, .2);

  constructor(public design: CactusDesign) {
    this.anchors = { base: new THREE.Object3D(), body: new THREE.Object3D(), face: new THREE.Object3D(), ring: new THREE.Object3D(), split: new THREE.Object3D() };
    this.ready = this.load();
  }

  private async load() {
    const m = await printModel(`kc-cactus-${this.design}`, {
      scale: MM, face: true, flip: true,
      finish: c => { const k = pla(c, 'matte', false); if (c === '#000000') { k.color.set(0x161618); k.polygonOffset = true; k.polygonOffsetFactor = 2; k.polygonOffsetUnits = 2; } return k; }
    });
    m.box.getSize(this.size).multiplyScalar(MM);
    this.group.add(m.group);
    const byExt = (e: number) => m.layers.filter(l => l.extruder === e).map(l => l.mesh);
    const [black, red, green, white] = [byExt(1), byExt(2), byExt(3), byExt(4)];
    // explode offsets are in millimetres along the print's Z (−Z = towards the viewer after the flip)
    const mk = (meshes: THREE.Mesh[], dz: number) => meshes.map(x => new Part(x, new THREE.Vector3(0, 0, dz)));
    const baseParts = mk(black, 14), bodyParts = mk(green, -16), faceParts = [...mk(white, -32), ...mk(red, -40)];
    const group = (ps: Part[]) => ({ set: (e: number) => ps.forEach(p => p.set(e)) }) as unknown as Part;
    this.parts.base = group(baseParts); this.parts.body = group(bodyParts); this.parts.face = group(faceParts);

    // label anchors (mesh-local millimetres)
    const put = (a: THREE.Object3D, mesh: THREE.Mesh | undefined, fx: number, fy: number) => {
      if (!mesh) return; mesh.geometry.computeBoundingBox(); const b = mesh.geometry.boundingBox!;
      a.position.set(b.min.x + (b.max.x - b.min.x) * fx, b.min.y + (b.max.y - b.min.y) * fy, (b.min.z + b.max.z) / 2); mesh.add(a);
    };
    put(this.anchors.base, black[0], 0, .3); put(this.anchors.body, green[0], .05, .55); put(this.anchors.face, white[0] ?? red[0], .5, .5);

    // find the hole: the tab is the highest part of the black base; its top arc is centred over the hole
    m.group.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(m.group.matrixWorld).invert();
    let maxY = -Infinity; const v = new THREE.Vector3(); const pts: THREE.Vector3[] = [];
    for (const mesh of black) {
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 3) { v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv); pts.push(v.clone()); if (v.y > maxY) maxY = v.y; }
    }
    const top = pts.filter(p => p.y > maxY - 1.2);
    const hx = top.reduce((a, p) => a + p.x, 0) / Math.max(1, top.length);
    const hole = new THREE.Vector3(hx * MM, (maxY - 4.4) * MM, 0);

    // hardware hangs upwards from the tab, slightly tilted
    const { hw, ring, split, linkMid } = buildHardware(this.metal);
    hw.position.copy(hole); hw.rotation.z = -Math.PI / 2 - .25;
    this.hardware.add(hw); this.group.add(this.hardware);
    this.parts.ring = new Part(ring, new THREE.Vector3(-.9, .2, 1.1), new THREE.Euler(.3, 0, -.2));
    this.parts.split = new Part(split, new THREE.Vector3(-1.9, -.4, .6), new THREE.Euler(.5, .5, .3));
    this.anchors.ring.position.set(0, .2, 0); linkMid.add(this.anchors.ring);
    this.anchors.split.position.set(0, .9, 0); split.add(this.anchors.split);
  }

  explode(e: number) { Object.values(this.parts).forEach(p => p?.set(e)); }
  /** hide the metal parts (they aren't printed) */
  set metalVisible(v: boolean) { this.hardware.visible = v; }
}
