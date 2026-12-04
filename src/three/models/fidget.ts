import * as THREE from 'three';
import { pla, Part } from '../kit';
import { printModel } from '../glb';

const MM = 1 / 10;                      // scene units per millimetre: the 50 × 30 mm cookie is 5 × 3 units
const MAG_R = 9.8, MAG_H = 2.6, MAG_X = 12.3, RECESS = .1;
export const COOKIE = 0xd9a560;

/**
 * Snap-cookie fidget, from the studio's STLs: two biscuit halves (the top one carries the GL logo),
 * each with two Ø20 × 3 mm magnets hidden under a snap-fit cover. The halves meet cover-to-cover;
 * twist one and it clicks back every half turn.
 */
export class Fidget {
  group = new THREE.Group();
  top = new THREE.Group();              // upper half: everything that twists together
  bottom = new THREE.Group();
  parts: Record<'shellTop' | 'magTop' | 'coverTop' | 'coverBottom' | 'magBottom' | 'shellBottom', Part>;
  anchors: Record<'shell' | 'magnet' | 'cover' | 'pattern', THREE.Object3D>;
  ready: Promise<void>;
  mats: { cookie: THREE.MeshPhysicalMaterial; cover: THREE.MeshPhysicalMaterial; magnet: THREE.MeshPhysicalMaterial };
  /** height of the assembled fidget in units */
  readonly height = (4.1 + 3.8) * MM;

  constructor(colour = COOKIE, coverColour = 0xf1eee6) {
    this.mats = { cookie: pla(colour), cover: pla(coverColour, 'matte', false), magnet: pla(0xc7cbd1, 'metal') };
    const sTop = new THREE.Group(), sBot = new THREE.Group(), cTop = new THREE.Group(), cBot = new THREE.Group(), mTop = new THREE.Group(), mBot = new THREE.Group();
    const magGeo = new THREE.CylinderGeometry(MAG_R * MM, MAG_R * MM, MAG_H * MM, 40);
    for (const [grp, y] of [[mTop, (RECESS + MAG_H / 2) * MM], [mBot, -(RECESS + MAG_H / 2) * MM]] as const) {
      for (const x of [-MAG_X, MAG_X]) {
        const m = new THREE.Mesh(magGeo, this.mats.magnet); m.position.set(x * MM, y, 0); grp.add(m);
        // a red / blue pole mark, so you can see which way round they go
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(MAG_R * MM * .55, MAG_R * MM * .55, .004, 32), new THREE.MeshStandardMaterial({ color: (y > 0) === (x > 0) ? 0xd8453b : 0x3b6fd8, roughness: .4 }));
        pole.position.set(x * MM, y + (y > 0 ? -1 : 1) * (MAG_H / 2 * MM + .002), 0); grp.add(pole);
      }
    }
    this.top.add(sTop, mTop, cTop); this.bottom.add(sBot, mBot, cBot);
    this.group.add(this.top, this.bottom);
    this.parts = {
      shellTop: new Part(sTop, new THREE.Vector3(0, 2.6, 0)),
      magTop: new Part(mTop, new THREE.Vector3(0, 1.7, 0)),
      coverTop: new Part(cTop, new THREE.Vector3(0, .9, 0)),
      coverBottom: new Part(cBot, new THREE.Vector3(0, -.9, 0)),
      magBottom: new Part(mBot, new THREE.Vector3(0, -1.7, 0)),
      shellBottom: new Part(sBot, new THREE.Vector3(0, -2.6, 0))
    };
    this.anchors = { shell: anchor(sTop, 2.5, .3, 0), magnet: anchor(mTop, (MAG_X + MAG_R) * MM, (RECESS + MAG_H / 2) * MM, 0), cover: anchor(cBot, -2.35, -.05, 0), pattern: anchor(sBot, -2.5, -.25, 0) };

    const load = async (name: string, host: THREE.Group, mat: THREE.Material, place: (b: THREE.Box3) => number, flip = false) => {
      const m = await printModel(name, { scale: MM, finish: () => mat });
      if (flip) m.group.rotation.x = Math.PI;
      m.group.position.y = place(m.box) * MM;
      host.add(m.group);
    };
    this.ready = Promise.all([
      load('fidget-top', sTop, this.mats.cookie, b => -b.min.y),                // logo up, magnet pockets down, sitting on y = 0
      load('fidget-bottom', sBot, this.mats.cookie, b => b.min.y, true),         // flipped: pattern down, pockets up, under y = 0
      load('fidget-cover', cTop, this.mats.cover, b => -b.min.y),                // pegs up into the top half
      load('fidget-cover', cBot, this.mats.cover, b => b.min.y, true)            // flipped, pegs down into the bottom half
    ]).then(() => undefined);
  }

  explode(e: number) { Object.values(this.parts).forEach(p => p.set(e)); }
  /** twist the top half (radians) */
  twist(a: number) { this.top.rotation.y = a; }
  setColour(c: number) { this.mats.cookie.color.set(c); }
}

/** n cookies = n / 2 snapped fidgets, shown as a little connected stack (for the 2 / 4 / 6 packs) */
export class FidgetPack {
  group = new THREE.Group();
  fidgets: Fidget[] = [];
  constructor(n: number) {
    const count = Math.max(1, Math.round(n / 2));
    const colours = [COOKIE, 0xb9784a, 0xe8c48a];
    for (let i = 0; i < count; i++) {
      const f = new Fidget(colours[i % colours.length]);
      f.group.position.y = (i - (count - 1) / 2) * (f.height + .02);
      f.group.rotation.y = i * .35 - (count - 1) * .17;
      f.twist(i % 2 ? .25 : 0);
      this.fidgets.push(f); this.group.add(f.group);
    }
  }
}

function anchor(parent: THREE.Object3D, x: number, y: number, z: number) { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; }
