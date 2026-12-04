import * as THREE from 'three';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { kf, bell, smooth, damp, GOLD } from './kit';
import type { Exhibit, Label } from './stage';
import { Keychain } from './models/keychain';
import { CactusKeychain } from './models/cactus';
import { Fidget, FidgetPack } from './models/fidget';
import { PlainLitho, LightBox, LithoFrame, samplePhoto, type Litho } from './models/litho';
import { CatBookmark, PH } from './models/bookmark';
import { Coaster } from './models/coaster';
import { StlPiece } from './models/stl';
import { Printer } from './models/printer';
import { Sound } from '../ui/sound';

const pose = () => new THREE.Group();
type L = Label['key'];

// ─────────────────────────── HERO ───────────────────────────
export function heroExhibit(font: Font, photo: HTMLCanvasElement): Exhibit {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const kc = new Keychain(font, { text: 'GOLDEN', base: 0x18181a, inlay: 0x18181a, letters: GOLD });
  const bm = new CatBookmark(GOLD);
  const fr = new LithoFrame(photo); fr.setColor(1); fr.setLight(.9);
  const co = new Coaster(font, 'hex', 0x18181a, GOLD);
  kc.group.scale.setScalar(.75); bm.group.scale.setScalar(.5); fr.group.scale.setScalar(.58); co.group.scale.setScalar(.55);
  p0.add(kc.group, bm.group, fr.group, co.group);
  const mouse = { x: 0, y: 0 };
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });
  let mx = 0, my = 0;
  return {
    root, camZ: 13, mobileScale: .75,
    update(p, dt, t) {
      mx = damp(mx, mouse.x, 3, dt); my = damp(my, mouse.y, 3, dt);
      p0.rotation.y = mx * .6; p0.rotation.x = my * .3;
      const spread = 1 + p * 1.6;
      kc.group.position.set(.3 * spread, 2 * spread + Math.sin(t * 1.1) * .15, .6);
      kc.group.rotation.set(-.25 + Math.sin(t * .7) * .1, -.5 + Math.sin(t * .5) * .25, .12);
      bm.group.position.set(2.9 * spread, -.6 * spread + Math.sin(t * .9 + 1) * .18, -1);
      bm.group.rotation.set(.1, -.7 + Math.sin(t * .6) * .2, -.3);
      fr.group.position.set(-1.7 * spread, -1.4 * spread + Math.sin(t * .8 + 2) * .14, -.4);
      fr.group.rotation.set(-.05, .55 + Math.sin(t * .45) * .15, .04);
      co.group.position.set(.9 * spread, -2.4 * spread + Math.sin(t * 1 + 3) * .12, .8);
      co.group.rotation.set(-1 + Math.sin(t * .6) * .1, .2, t * .25);
    }
  };
}

// ─────────────────────────── KEYCHAIN (Spikey the cactus, from the print file) ───────────────────────────
export function keychainExhibit(): Exhibit {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const kc = new CactusKeychain('happy');
  p0.add(kc.group); kc.group.scale.setScalar(.72); kc.group.position.set(.3, -.9, 0);
  let e = 0, wasOpen = false;
  const Lb = (key: L, obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => smooth(.5, .9, e) });
  return {
    root, camZ: 11.5, mobileScale: .7,
    labels: [Lb('label.base', kc.anchors.base, -1), Lb('label.inlay', kc.anchors.body, -1), Lb('label.letters', kc.anchors.face), Lb('label.ring', kc.anchors.ring), Lb('label.split', kc.anchors.split)],
    update(p, _dt, t) {
      e = bell(p, .2, .42, .74, .9);
      kc.explode(e);
      p0.rotation.y = kf(p, [[0, -.3], [.2, -.55], [.45, -.9], [.72, -.5], [.9, .1], [1, Math.PI * 2 - .3]]) + Math.sin(t * .6) * .04;
      p0.rotation.x = kf(p, [[0, .05], [.45, .3], [.8, .15], [1, .05]]);
      p0.position.y = Math.sin(t * 1.2) * .06;
      p0.rotation.z = Math.sin(t * .9) * .03;                 // a gentle dangle
      if (e > .6) wasOpen = true;
      if (wasOpen && e < .02) { wasOpen = false; Sound.snap(); }
    }
  };
}

// ─────────────────────────── CUSTOM KEYCHAIN ───────────────────────────
export function customExhibit(font: Font) {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const kc = new Keychain(font, { text: 'ANNA', base: 0xf3a6c0, inlay: 0xf3a6c0, letters: 0xf1eee6 });
  kc.mats.inlay.visible = false;
  p0.add(kc.group); kc.fit(6, .8);
  let pop = 0;
  const ex: Exhibit & { setText(s: string): void; setColors(b?: number, l?: number): void } = {
    root, camZ: 12, mobileScale: .58,
    update(p, dt, t) {
      pop = damp(pop, 0, 6, dt);
      p0.scale.setScalar(1 + pop * .12);
      p0.rotation.y = -.35 + Math.sin(t * .5) * .3 + p * .5;
      p0.rotation.x = .25 + Math.sin(t * .4) * .06;
    },
    setText(s) { kc.setText(s || ' '); kc.mats.inlay.visible = false; kc.fit(6, .8); pop = 1; },
    setColors(b, l) { kc.setColors({ base: b, letters: l, inlay: b }); pop = .6; }
  };
  return ex;
}

// ─────────────────────────── LITHOPHANE ───────────────────────────
export type LithoDesign = 'plain' | 'box' | 'frame';
export function lithoExhibit(photo: HTMLCanvasElement) {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const plain = new PlainLitho(photo), box = new LightBox(photo), frame = new LithoFrame(photo);
  const designs: Record<LithoDesign, Litho & { group: THREE.Group }> = { plain, box, frame };
  const order: LithoDesign[] = ['plain', 'box', 'frame'];
  plain.group.scale.setScalar(.9); box.group.scale.setScalar(.66); frame.group.scale.setScalar(.72);
  order.forEach(k => p0.add(designs[k].group));
  const w: Record<LithoDesign, number> = { plain: 1, box: 0, frame: 0 };
  let variant: LithoDesign = 'plain';
  let light = 0, lightTarget = 0, override: boolean | null = null, flicker = 0;
  let colour = 0, colourTarget = 0, rockA = 0, rockV = 0;
  let eBox = 0, eFrame = 0;
  const listeners: ((on: boolean) => void)[] = [];
  const Lx = (d: LithoDesign, ef: () => number) => (key: L, obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => smooth(.45, .9, ef()) * w[d] });
  const Lb = Lx('box', () => eBox), Lf = Lx('frame', () => eFrame);

  const ex = {
    root, camZ: 12.5,
    labels: [Lb('label.lbShell', box.anchors.shell), Lb('label.lbSlide', box.anchors.panel, -1), Lb('label.led', box.anchors.led), Lb('label.back', box.anchors.back, -1),
      Lf('label.frame', frame.anchors.frame, -1), Lf('label.board', frame.anchors.board), Lf('label.guide', frame.anchors.guide), Lf('label.print', frame.anchors.panel), Lf('label.stand', frame.anchors.stand, -1)],
    get lightOn() { return lightTarget > .5; },
    get colour() { return colourTarget > .5; },
    onLight(fn: (on: boolean) => void) { listeners.push(fn); },
    setVariant(v: LithoDesign) { variant = v; },
    get variant() { return variant; },
    toggleLight() { override = !(lightTarget > .5); },
    setColour(on: boolean) { colourTarget = on ? 1 : 0; },
    nudge() { rockV -= 1.6; },
    setPhoto(c: HTMLCanvasElement) { order.forEach(k => designs[k].panel.setPhoto(c)); },
    resetOverride() { override = null; },
    update(p: number, dt: number, t: number) {
      // ── light: scroll switches it on in step 3, the button overrides
      const want = override === null ? (p > .22 ? 1 : 0) : override ? 1 : 0;
      if (want !== lightTarget) { lightTarget = want; flicker = want ? .45 : 0; listeners.forEach(f => f(want === 1)); }
      flicker = Math.max(0, flicker - dt);
      light = damp(light, lightTarget, lightTarget ? 5 : 9, dt);
      colour = damp(colour, colourTarget, 4, dt);
      const fl = flicker > 0 ? (Math.sin(t * 90) > .2 ? 1 : .25) : 1;
      order.forEach(k => { designs[k].setLight(light * fl); designs[k].setColor(colour); });
      document.body.classList.toggle('lights-on', lightTarget > .5);

      // ── which design is on stage: the others wait in the back, to the right
      order.forEach(k => {
        w[k] = damp(w[k], k === variant ? 1 : 0, 5, dt);
        const g = designs[k].group, o = 1 - w[k];
        g.visible = w[k] > .08;
        g.position.set(o * 3, o * 1.5, -o * 14); g.rotation.y = o * 1.4;
      });

      // ── exploded views: Light Box in step 6, Frame in step 7
      eBox = bell(p, .64, .7, .76, .8); eFrame = bell(p, .8, .85, .92, .97);
      box.explode(eBox); frame.explode(eFrame);
      rockV += (-14 * rockA - 2.2 * rockV) * dt; rockA += rockV * dt;
      frame.rock.rotation.x = Math.min(0, rockA) * .5; plain.rock.rotation.x = Math.min(0, rockA) * .4;

      p0.rotation.y = kf(p, [[0, -.35], [.1, -.2], [.18, 1.15], [.25, .25], [.36, -.15], [.43, .3], [.55, -.3], [.64, -.25], [.72, -.6], [.8, -.25], [.86, .45], [.95, -.25], [1, -.25]]) + Math.sin(t * .5) * .03;
      p0.rotation.x = kf(p, [[0, .05], [.18, .15], [.7, .2], [.86, .2], [1, .05]]);
      p0.position.y = .45 + Math.sin(t * .9) * .05;
    }
  };
  return ex;
}
export type LithoExhibit = ReturnType<typeof lithoExhibit>;

// ─────────────────────────── COASTERS ───────────────────────────
export function coasterExhibit(font: Font) {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const hex = new Coaster(font, 'hex', 0x18181a, GOLD), wave = new Coaster(font, 'wave', 0xf1eee6, 0x6fb7e6), custom = new Coaster(font, 'custom', 0x8fd6b4, 0xf1eee6, 'A&M');
  const all = [hex, wave, custom];
  const trays = all.map(c => { const g = new THREE.Group(); g.add(c.group); p0.add(g); return g; });
  // a glass that lands on the monogram coaster at the end
  const glass = new THREE.Group();
  const gm = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transmission: 1, thickness: .3, ior: 1.45, transparent: true, opacity: .55, side: THREE.DoubleSide });
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1, 3.2, 48, 1, true), gm); cup.position.y = 1.6;
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, .25, 48), gm); floor.position.y = .12;
  const drink = new THREE.Mesh(new THREE.CylinderGeometry(1.06, .95, 2.1, 48), new THREE.MeshPhysicalMaterial({ color: 0xd98a3a, roughness: .1, transmission: .5, transparent: true, opacity: .75 })); drink.position.y = 1.3;
  glass.add(cup, floor, drink); glass.rotation.x = Math.PI / 2; custom.group.add(glass);
  let e = 0, landed = false;
  const Lc = (key: L, obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => smooth(.5, .9, e) });
  return {
    root, camZ: 12.5, mobileScale: .7,
    labels: [Lc('label.cBase', hex.anchors.base), Lc('label.cInlay', hex.anchors.inlay), Lc('label.cRim', hex.anchors.rim, -1), Lc('label.cFeet', hex.anchors.feet, -1)],
    setText(s: string) { custom.setText(s); },
    update(p: number, dt: number, t: number) {
      // 0–.2 fanned out · .2–.55 the honeycomb comes apart · .55–1 the monogram coaster + a glass
      const focus = p < .18 ? -1 : p < .55 ? 0 : 2;
      e = bell(p, .2, .32, .45, .55); hex.explode(e);
      trays.forEach((g, i) => {
        const fan = focus === -1, me = focus === i;
        const rank = [0, 1, 2].filter(k => k !== focus).indexOf(i);
        const tx = fan ? (i - 1) * 3.3 : me ? 0 : 5.5 + rank * 3.5;
        const ty = fan ? Math.sin(t * 1.1 + i) * .12 + (i === 1 ? .5 : 0) : me ? 0 : 4;
        const tz = fan ? (i === 1 ? .5 : 0) : me ? 0 : -14;
        g.position.set(damp(g.position.x, tx, 4, dt), damp(g.position.y, ty, 4, dt), damp(g.position.z, tz, 4, dt));
        const sc = damp(g.scale.x, fan ? .78 : me ? (i === 0 ? .75 : .9) : .55, 4, dt); g.scale.setScalar(sc);
        g.rotation.x = -1.05 + (fan ? Math.sin(t * .8 + i) * .06 : 0);
        g.rotation.z = fan ? (i - 1) * -.25 : 0;
      });
      const drop = smooth(.72, .92, p);
      glass.visible = p > .66;
      glass.position.z = .38 + (1 - drop) * 7;
      if (drop > .99 && !landed) { landed = true; Sound.snap(); }
      if (drop < .5) landed = false;
      p0.rotation.y = kf(p, [[0, 0], [.2, -.3], [.4, -.6], [.55, -.2], [.8, .35], [1, .2]]) + Math.sin(t * .5) * .04;
      p0.rotation.x = kf(p, [[0, 0], [.3, .25], [.6, .05], [1, -.05]]);
      p0.position.y = .2 + Math.sin(t * 1.1) * .05;
    }
  };
}

// ─────────────────────────── BOOKMARK (cat clip) ───────────────────────────
// 0–.2   it turns towards you
// .2–.55 side view: the tongue springs back and forth (that's the "clever cut")
// .55–.9 a book rises, the bookmark lifts, opens its tongue and slides onto the page — frame in front, tongue behind
// .9–1   it settles; a quarter turn shows the page sitting between frame and tongue
export function bookmarkExhibit() {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const bm = new CatBookmark(0xb9ab98);
  p0.add(bm.group);
  const CLIP_Y = 1.6;                                    // bookmark height when clipped: the hinge sits on the page's top edge
  bm.book.position.set(0, CLIP_Y - .22 - PH / 2, -.03);
  let show = 0, clicked = false;
  const Lb = (key: L, obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => show });
  return {
    root, camZ: 16, mobileScale: .6,
    labels: [Lb('label.catHead', bm.anchors.head), Lb('label.catClip', bm.anchors.tongue, -1), Lb('label.catSlot', bm.anchors.slot, -1)],
    setColor(c: number) { bm.setColor(c); },
    update(p: number, _dt: number, t: number) {
      show = bell(p, .22, .3, .48, .55);
      // the springy tongue
      const spring = bell(p, .22, .3, .48, .55) * (.55 + Math.sin(t * 5.5) * .45);
      const open = bell(p, .58, .66, .82, .9);           // opens while it slides on
      const tuck = smooth(.82, .9, p);
      bm.flex(Math.max(spring, open), tuck);
      // book rises from below, bookmark lifts above the page, then slides down onto it
      const bookIn = smooth(.55, .68, p);
      bm.book.visible = bookIn > .01;
      bm.book.position.y = CLIP_Y - .22 - PH / 2 - (1 - bookIn) * 9;
      bm.mark.position.y = kf(p, [[0, 0], [.55, 0], [.66, CLIP_Y + 3.2], [.88, CLIP_Y]]);
      bm.mark.position.z = .03;
      if (tuck > .98 && !clicked) { clicked = true; Sound.snap(); }
      if (tuck < .5) clicked = false;
      // camera choreography: front → side (to see the flex) → front (to slide on) → three-quarter (to see the clip)
      p0.rotation.y = kf(p, [[0, .35], [.18, -.2], [.3, -1.15], [.5, -1.05], [.6, -.15], [.86, -.1], [1, -.75]]) + Math.sin(t * .5) * .03;
      p0.rotation.x = kf(p, [[0, .05], [.3, .12], [.6, .05], [1, .14]]);
      p0.position.y = kf(p, [[0, 1.3], [.55, 1.3], [.7, -.6], [1, -.9]]);
      p0.scale.setScalar(kf(p, [[0, 1], [.55, 1], [.72, .82]]));
    }
  };
}

// ─────────────────────────── FIDGET (snap cookies) ───────────────────────────
// 0–.2 the fidget turns, twisting idly · .2–.5 it comes apart: shells, magnets, covers ·
// .5–.75 twist & snap, every half turn the magnets pull it back · .75–1 a pack of six stacks up
export function fidgetExhibit() {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const tilt = new THREE.Group(); p0.add(tilt);
  const f = new Fidget(); f.group.scale.setScalar(.8); tilt.add(f.group);
  const pack = new FidgetPack(6); pack.group.scale.setScalar(.7); p0.add(pack.group);
  let e = 0, twist = 0, lastSnap = 0, packIn = 0;
  const phone = matchMedia('(max-width: 960px)').matches;   // keep the tall exploded stack above the text
  const Lf = (key: L, obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => smooth(.5, .9, e) * (1 - packIn) });
  return {
    root, camZ: 12, mobileScale: .58,
    labels: [Lf('label.fShell', f.anchors.shell), Lf('label.fMagnet', f.anchors.magnet), Lf('label.fCover', f.anchors.cover, -1), Lf('label.fPattern', f.anchors.pattern, -1)],
    update(p: number, dt: number, t: number) {
      e = bell(p, .2, .32, .44, .52);
      f.explode(e);
      // twist & snap: the top half spins, then the magnets pull it to the nearest half turn with a little overshoot
      const active = smooth(.5, .56, p) * (1 - smooth(.74, .8, p)) + (p < .2 ? .35 : 0);
      const cycle = (t * .8) % 1, step = Math.floor(t * .8);
      const target = step * Math.PI + Math.PI * Math.min(1, cycle / .55);
      const snapBack = cycle > .55 ? Math.sin((cycle - .55) / .45 * Math.PI * 3) * Math.exp(-(cycle - .55) * 9) * .25 : 0;
      twist = active > .01 ? target * active + snapBack * active : twist * (1 - Math.min(1, dt * 4));
      f.twist(twist);
      if (active > .3 && cycle > .55 && step !== lastSnap) { lastSnap = step; Sound.snap(); }
      // the pack of six arrives at the end
      packIn = smooth(.78, .9, p);
      pack.group.visible = packIn > .01; f.group.visible = packIn < .99;
      f.group.position.y = packIn * 4; f.group.scale.setScalar(.8 * (1 - packIn * .6));
      pack.group.position.y = (1 - packIn) * -6;
      pack.group.rotation.y = t * .3;
      tilt.rotation.x = kf(p, [[0, .55], [.2, .35], [.32, .12], [.5, .2], [.6, .45], [1, .3]]);
      p0.rotation.y = kf(p, [[0, -.4], [.2, -.2], [.4, .4], [.6, -.3], [1, -.2]]) + Math.sin(t * .5) * .05;
      p0.position.y = (phone ? 2 : .3) + Math.sin(t * 1.1) * .06;
    }
  };
}

// ─────────────────────────── CUSTOM STL ───────────────────────────
export function stlExhibit() {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const piece = new StlPiece(); p0.add(piece.group);
  const local = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), world = new THREE.Plane();
  piece.setClip(world);
  let pop = 0;
  return {
    root, camZ: 13, mobileScale: .8,
    piece,
    async load(f: File) { const info = await piece.load(f); pop = 1; return info; },
    update(p: number, dt: number, t: number) {
      // scrolling "prints" it: a clipping plane rises through the model, the wireframe is what's still to come
      const printed = smooth(.02, .55, p) * 1.02;
      local.constant = printed * piece.height;
      piece.holder.updateMatrixWorld();
      world.copy(local).applyMatrix4(piece.holder.matrixWorld);
      piece.ghostMat.opacity = .22 * (1 - smooth(.5, .6, p));
      pop = damp(pop, 0, 5, dt);
      p0.scale.setScalar(1 + pop * .15);
      p0.rotation.y = t * .35 + p * 2;
      p0.rotation.x = .2;
    }
  };
}

// ─────────────────────────── PRINTER ───────────────────────────
export function printerExhibit(font: Font, photo: HTMLCanvasElement): Exhibit {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const pr = new Printer(); p0.add(pr.group);
  // three jobs: keychain (flat), coaster (flat), plain lithophane (standing)
  const k = new Keychain(font, { text: 'GL', base: GOLD, inlay: 0x18181a, letters: GOLD });
  const job1 = new THREE.Group(); job1.add(k.group); k.group.rotation.x = -Math.PI / 2; k.group.position.y = .06; job1.scale.setScalar(.75);
  k.parts.ring.obj.visible = false; k.parts.split.obj.visible = false;   // metal parts aren't printed
  const c = new Coaster(font, 'wave', 0x18181a, GOLD);
  const job2 = new THREE.Group(); job2.add(c.group); c.group.rotation.x = -Math.PI / 2; c.group.position.y = .02; c.parts.feet.obj.visible = false; job2.scale.setScalar(.75);
  const f = new PlainLitho(photo); f.setLight(0);
  const job3 = new THREE.Group(); job3.add(f.group); f.group.scale.setScalar(.62); f.group.position.y = .95;
  const jobs = [{ obj: job1, h: .45, s: .75 }, { obj: job2, h: .3, s: .75 }, { obj: job3, h: 1.9, s: 1 }];
  jobs.forEach(j => { pr.printable(j.obj); j.obj.position.set(0, pr.bedTop, 2.2); pr.bed.add(j.obj); });
  let lastDone = -1;
  return {
    root, camZ: 25,
    update(p, _dt, t) {
      const seg = Math.min(2, Math.floor(p * 3)), s = p * 3 - seg;
      jobs.forEach((j, i) => { j.obj.visible = i === seg; });
      const job = jobs[seg];
      const printing = smooth(0, .75, s), popped = smooth(.82, 1, s);
      pr.pose(printing * job.h + .02, s > .02 && s < .75, t);
      job.obj.position.y = pr.bedTop + popped * 2.2;
      job.obj.rotation.y = popped * Math.PI * 1.5;
      job.obj.scale.setScalar(job.s * (1 - smooth(.9, 1, s)));
      if (s > .82 && lastDone !== seg) { lastDone = seg; Sound.beep(); }
      if (s < .5 && lastDone === seg) lastDone = -1;
      p0.rotation.y = -.5 + Math.sin(t * .25) * .12 + p * .6;
      p0.rotation.x = .18;
    }
  };
}

export { samplePhoto };
