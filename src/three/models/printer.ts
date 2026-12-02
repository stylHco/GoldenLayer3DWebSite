import * as THREE from 'three';
import { pla, roundedRect, extrude, GOLD } from '../kit';

/**
 * A bed-slinger 3D printer. Anything given to print() is clipped by a
 * horizontal plane that rises with the nozzle, so it really "grows" layer by layer.
 */
export class Printer {
  group = new THREE.Group();
  bed = new THREE.Group();
  gantry = new THREE.Group();
  head = new THREE.Group();
  clip = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  nozzleLight = new THREE.PointLight(0xff8a3a, 0, 2.5, 2);
  hot: THREE.MeshBasicMaterial;
  spool: THREE.Group;
  readonly bedTop = .78;

  constructor() {
    const frame = pla(0x1c1c1f, 'matte', false), panel = pla(0x2a2a2e, 'matte', false), metal = pla(0xbfc3c9, 'metal'), gold = pla(GOLD, 'silk', false);
    const base = new THREE.Mesh(extrude(roundedRect(6.4, 4.8, .5), .55, .08), frame); base.rotation.x = -Math.PI / 2; base.position.set(0, 0, 2.4);
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.2, .5), new THREE.MeshBasicMaterial({ color: 0x0c1a12 })); screen.position.set(2.2, .3, 2.56);
    const screenGlow = new THREE.Mesh(new THREE.PlaneGeometry(.9, .06), new THREE.MeshBasicMaterial({ color: 0x5cf29a })); screenGlow.position.set(2.2, .3, 2.57);
    // the moving bed
    const plate = new THREE.Mesh(extrude(roundedRect(4.4, 4.4, .25), .08, .02), gold); plate.rotation.x = -Math.PI / 2; plate.position.set(0, .66, 2.2);
    const carriage = new THREE.Mesh(new THREE.BoxGeometry(4, .12, 4), panel); carriage.position.y = .6;
    this.bed.add(carriage, plate);
    // the column + spool
    const column = new THREE.Mesh(new THREE.BoxGeometry(.55, 6.4, .7), frame); column.position.set(-3.05, 3.4, -.6);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 6.2, 8), metal); rail.position.set(-2.72, 3.4, -.6);
    this.spool = new THREE.Group();
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .55, 40, 1, true), gold); reel.rotation.x = Math.PI / 2;
    const flange = new THREE.Mesh(new THREE.TorusGeometry(1, .06, 8, 40), frame);
    const flange2 = flange.clone(); flange.position.z = .3; flange2.position.z = -.3;
    this.spool.add(reel, flange, flange2); this.spool.position.set(-3.05, 7.1, -.6); this.spool.rotation.y = Math.PI / 2;
    // gantry arm + toolhead
    const arm = new THREE.Mesh(new THREE.BoxGeometry(5.8, .32, .4), frame); arm.position.set(.05, 0, -.6);
    const armRail = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 5.6, 8), metal); armRail.rotation.z = Math.PI / 2; armRail.position.set(.05, -.16, -.38);
    const hb = new THREE.Mesh(extrude(roundedRect(.95, 1.15, .18), .9, .05), panel); hb.position.set(0, .1, -.55);
    const fan = new THREE.Mesh(new THREE.CircleGeometry(.3, 24), new THREE.MeshStandardMaterial({ color: 0x111111 })); fan.position.set(0, .2, .41);
    const logo = new THREE.Mesh(new THREE.CircleGeometry(.08, 16), new THREE.MeshBasicMaterial({ color: GOLD })); logo.position.set(.3, .55, .42);
    const nozzle = new THREE.Mesh(new THREE.ConeGeometry(.1, .28, 16), pla(0xd9a441, 'metal')); nozzle.rotation.x = Math.PI; nozzle.position.set(0, -.6, -.1);
    this.hot = new THREE.MeshBasicMaterial({ color: 0xff7a2a, transparent: true, opacity: 0 });
    const tip = new THREE.Mesh(new THREE.SphereGeometry(.06, 12, 8), this.hot); tip.position.set(0, -.75, -.1);
    this.nozzleLight.position.set(0, -.85, -.1);
    this.head.add(hb, fan, logo, nozzle, tip, this.nozzleLight);
    this.head.position.z = .05;
    this.gantry.add(arm, armRail, this.head);
    this.group.add(base, screen, screenGlow, this.bed, column, rail, this.spool, this.gantry);
    this.group.position.y = -3.2;
  }

  /** prepare an object for printing: clone its materials with the clipping plane */
  printable(obj: THREE.Object3D) {
    obj.traverse(c => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).map(mat => {
        // shader materials (the lithophane) are swapped for plain white PLA while printing
        const k = (mat as THREE.ShaderMaterial).isShaderMaterial ? pla(0xf1eee6, 'matte', false) : mat.clone();
        k.clippingPlanes = [this.clip]; k.clipShadows = true; return k;
      });
      m.material = Array.isArray(m.material) ? mats : mats[0];
    });
    return obj;
  }

  /** h = printed height (0..H), working = is the nozzle moving */
  pose(h: number, working: boolean, time: number) {
    const world = this.group.position.y + this.bedTop + h;
    this.clip.constant = world;
    this.gantry.position.y = this.bedTop + h + .86;
    this.head.position.x = working ? Math.sin(time * 13) * 1.2 + Math.sin(time * 5.3) * .4 : this.head.position.x * .9 + 1.8 * .1;
    this.bed.position.z = working ? Math.sin(time * 8.7) * .5 : this.bed.position.z * .9;
    this.hot.opacity = working ? .9 : .2;
    this.nozzleLight.intensity = working ? 3 + Math.sin(time * 40) * .6 : 0;
    this.spool.rotation.z += working ? .02 : 0;
  }
}
