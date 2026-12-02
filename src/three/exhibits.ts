import * as THREE from 'three';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { kf, bell, smooth, damp, clamp, GOLD } from './kit';
import type { Exhibit, Label } from './stage';
import { Keychain } from './models/keychain';
import { WallBox, LithoFrame, samplePhoto } from './models/litho';
import { Bookmark } from './models/bookmark';
import { Printer } from './models/printer';
import { Sound } from '../ui/sound';

const pose = () => new THREE.Group();

// ─────────────────────────── HERO ───────────────────────────
export function heroExhibit(font: Font, photo: HTMLCanvasElement): Exhibit {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const kc = new Keychain(font, { text: 'GOLDEN', base: 0x18181a, inlay: 0x18181a, letters: GOLD });
  const bm = new Bookmark(font, 'LAYER');
  const fr = new LithoFrame(photo); fr.setLight(.85);
  kc.group.scale.setScalar(.8); bm.group.scale.setScalar(.55); fr.group.scale.setScalar(.6);
  p0.add(kc.group, bm.group, fr.group);
  const mouse = { x: 0, y: 0 };
  addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - .5; mouse.y = e.clientY / innerHeight - .5; });
  let mx = 0, my = 0;
  return {
    root, camZ: 13, mobileScale: .75,
    update(p, dt, t) {
      mx = damp(mx, mouse.x, 3, dt); my = damp(my, mouse.y, 3, dt);
      p0.rotation.y = mx * .6; p0.rotation.x = my * .3;
      const spread = 1 + p * 1.6;
      kc.group.position.set(.2 * spread, 1.8 * spread + Math.sin(t * 1.1) * .15, .6);
      kc.group.rotation.set(-.25 + Math.sin(t * .7) * .1, -.5 + Math.sin(t * .5) * .25, .12);
      bm.group.position.set(2.6 * spread, -1 * spread + Math.sin(t * .9 + 1) * .18, -1);
      bm.group.rotation.set(.1, -.7 + Math.sin(t * .6) * .2, -.35);
      fr.group.position.set(-1.6 * spread, -1.6 * spread + Math.sin(t * .8 + 2) * .14, -.4);
      fr.group.rotation.set(-.05, .55 + Math.sin(t * .45) * .15, .04);
    }
  };
}

// ─────────────────────────── KEYCHAIN ───────────────────────────
export function keychainExhibit(font: Font): Exhibit {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const kc = new Keychain(font, { text: 'GOLDEN', base: GOLD, inlay: 0x18181a, letters: GOLD });
  p0.add(kc.group); kc.group.position.x = .4; kc.group.scale.setScalar(.72);
  let e = 0, wasOpen = false;
  const L = (key: Label['key'], obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => smooth(.5, .9, e) });
  return {
    root, camZ: 11, mobileScale: .6,
    labels: [L('label.base', kc.anchors.base), L('label.inlay', kc.anchors.inlay), L('label.letters', kc.anchors.letters), L('label.ring', kc.anchors.ring, -1), L('label.split', kc.anchors.split, -1)],
    update(p, _dt, t) {
      e = bell(p, .2, .42, .74, .9);
      kc.explode(e);
      p0.rotation.y = kf(p, [[0, -.25], [.2, -.55], [.45, -.85], [.72, -.5], [.9, .1], [1, Math.PI * 2 - .25]]) + Math.sin(t * .6) * .04;
      p0.rotation.x = kf(p, [[0, .1], [.45, .45], [.8, .25], [1, .05]]);
      p0.position.y = Math.sin(t * 1.2) * .06;
      // a tiny click when it snaps back together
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
  p0.add(kc.group); kc.group.position.x = .3;
  let pop = 0;
  const ex: Exhibit & { setText(s: string): void; setColors(b?: number, l?: number): void } = {
    root, camZ: 12, interactive: true, mobileScale: .75,
    update(p, dt, t) {
      pop = damp(pop, 0, 6, dt);
      const s = Math.min(.8, 3.6 / kc.width) * (1 + pop * .12);
      kc.group.scale.setScalar(s);
      p0.rotation.y = -.35 + Math.sin(t * .5) * .3 + p * .5;
      p0.rotation.x = .25 + Math.sin(t * .4) * .06;
    },
    setText(s) { kc.setText(s || ' '); kc.mats.inlay.visible = false; pop = 1; },
    setColors(b, l) { kc.setColors({ base: b, letters: l, inlay: b }); pop = .6; }
  };
  return ex;
}

// ─────────────────────────── LITHOPHANE ───────────────────────────
export function lithoExhibit(photo: HTMLCanvasElement) {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const box = new WallBox(photo), frame = new LithoFrame(photo);
  p0.add(box.group, frame.group);
  box.group.scale.setScalar(.78); frame.group.scale.setScalar(.85);
  let variant: 'box' | 'frame' = 'box', mix = 0;      // 0 = box, 1 = frame
  let light = 0, lightTarget = 0, override: boolean | null = null, flicker = 0, lastP = 0;
  let swingA = 0, swingV = 0, rockA = 0, rockV = 0;
  let eBox = 0, eFrame = 0, scrollLight = 0;
  const listeners: ((on: boolean) => void)[] = [];
  const Lb = (key: Label['key'], obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => smooth(.45, .9, eBox) * (1 - mix) });
  const Lf = (key: Label['key'], obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => smooth(.45, .9, eFrame) * mix });

  const ex = {
    root, camZ: 12.5, interactive: true,
    labels: [Lb('label.front', box.anchors.front), Lb('label.panel', box.anchors.panel, -1), Lb('label.led', box.anchors.led), Lb('label.back', box.anchors.back, -1), Lb('label.hanger', box.anchors.hanger),
      Lf('label.front', frame.anchors.front), Lf('label.panel', frame.anchors.panel, -1), Lf('label.stand', frame.anchors.stand)],
    get lightOn() { return lightTarget > .5; },
    onLight(fn: (on: boolean) => void) { listeners.push(fn); },
    setVariant(v: 'box' | 'frame') { variant = v; },
    get variant() { return variant; },
    toggleLight() { override = !(lightTarget > .5); },
    nudge() { if (variant === 'box') swingV += 2.6 * (Math.random() > .5 ? 1 : -1); else rockV -= 1.6; },
    setPhoto(c: HTMLCanvasElement) { box.panel.setPhoto(c); frame.panel.setPhoto(c); },
    resetOverride() { override = null; },
    update(p: number, dt: number, t: number) {
      // ── light: scroll switches it on in step 3, the button overrides
      scrollLight = p > .38 ? 1 : 0;
      const want = override === null ? scrollLight : override ? 1 : 0;
      if (want !== lightTarget) {
        lightTarget = want; flicker = want ? .45 : 0;
        listeners.forEach(f => f(want === 1));
      }
      flicker = Math.max(0, flicker - dt);
      light = damp(light, lightTarget, lightTarget ? 5 : 9, dt);
      const fl = flicker > 0 ? (Math.sin(t * 90) > .2 ? 1 : .25) : 1;     // fluorescent-style flicker on switch-on
      box.setLight(light * fl); frame.setLight(light * fl);
      document.body.classList.toggle('lights-on', lightTarget > .5);

      // ── which design is on stage
      mix = damp(mix, variant === 'frame' ? 1 : 0, 5, dt);
      box.group.visible = mix < .9; frame.group.visible = mix > .1;
      // swap through depth (and a little to the right) so nothing crosses the text column
      box.group.position.set(mix * 3, mix * 1.5, -mix * 14); frame.group.position.set((1 - mix) * 3, (1 - mix) * 1.5, -(1 - mix) * 14);
      box.group.rotation.y = mix * 1.4; frame.group.rotation.y = (1 - mix) * 1.4;

      // ── exploded views (step 4 = box, step 5 = frame)
      eBox = bell(p, .53, .6, .64, .69); eFrame = bell(p, .7, .76, .8, .85);
      box.explode(eBox); frame.explode(eFrame);

      // ── pendulum physics: scrolling itself pushes the swing
      const dp = p - lastP; lastP = p;
      if (p > .5 && p < .7) swingV += dp * 55;
      swingV += (-9 * Math.sin(swingA) - .9 * swingV) * dt; swingA += swingV * dt;
      swingA = clamp(swingA, -.9, .9);
      box.swing.rotation.z = swingA;
      rockV += (-14 * rockA - 2.2 * rockV) * dt; rockA += rockV * dt;
      frame.rock.rotation.x = Math.min(0, rockA) * .5;

      // ── turntable choreography
      p0.rotation.y = kf(p, [[0, -.35], [.17, -.2], [.27, 1.15], [.34, .25], [.5, -.15], [.6, -.75], [.68, -.2], [.76, .7], [.84, -.25], [.9, -.25], [1, Math.PI * 2 - .25]]) + Math.sin(t * .5) * .03;
      p0.rotation.x = kf(p, [[0, .05], [.27, .15], [.6, .2], [.76, .2], [1, .05]]);
      p0.position.y = 1.15 + Math.sin(t * .9) * .05;
    }
  };
  return ex;
}
export type LithoExhibit = ReturnType<typeof lithoExhibit>;

// ─────────────────────────── BOOKMARK ───────────────────────────
export function bookmarkExhibit(font: Font) {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const bm = new Bookmark(font, 'READ ON');
  p0.add(bm.group);
  let e = 0;
  const L = (key: Label['key'], obj: THREE.Object3D, side: 1 | -1 = 1): Label => ({ key, obj, side, show: () => smooth(.5, .9, e) });
  return {
    root, camZ: 17,
    labels: [L('label.body', bm.anchors.body, -1), L('label.layers', bm.anchors.layers), L('label.spine', bm.anchors.spine), L('label.tassel', bm.anchors.tassel)],
    setText(s: string) { bm.setText(s); },
    update(p: number, _dt: number, t: number) {
      e = bell(p, .2, .4, .62, .74);
      bm.explode(e);
      // final act: the book appears and the bookmark slides between the pages
      const into = smooth(.74, .95, p), bookIn = smooth(.68, .82, p);
      bm.book.visible = bookIn > .01;
      bm.book.scale.setScalar(.6 + bookIn * .4);
      bm.book.position.y = -1.6 - (1 - bookIn) * 3;
      bm.bookCover.rotation.y = -(1 - into) * .9 * bookIn;
      bm.mark.position.y = kf(p, [[0, 0], [.74, 1.6], [.95, -.5]]);
      bm.mark.position.z = -into * .16;
      bm.mark.rotation.z = kf(p, [[0, -.08], [.4, .12], [.74, 0]]);
      p0.rotation.y = kf(p, [[0, .5], [.2, -.5], [.4, -.75], [.62, -.4], [.8, .55], [1, .45]]) + Math.sin(t * .5) * .04;
      p0.rotation.x = kf(p, [[0, .05], [.4, .25], [1, .12]]);
      p0.position.y = kf(p, [[0, .2], [.74, -.2], [1, .9]]);
      p0.scale.setScalar(kf(p, [[0, 1], [.7, 1], [.9, .82]]));
    }
  };
}

// ─────────────────────────── PRINTER ───────────────────────────
export function printerExhibit(font: Font, photo: HTMLCanvasElement): Exhibit {
  const root = new THREE.Group(), p0 = pose(); root.add(p0);
  const pr = new Printer(); p0.add(pr.group);
  // three jobs: keychain (flat), lithophane frame (standing), bookmark (flat)
  const k = new Keychain(font, { text: 'GL', base: GOLD, inlay: 0x18181a, letters: GOLD });
  const job1 = new THREE.Group(); job1.add(k.group); k.group.rotation.x = -Math.PI / 2; k.group.position.y = .06; job1.scale.setScalar(.75);
  k.parts.ring.obj.visible = false; k.parts.split.obj.visible = false;   // metal parts aren't printed
  const f = new LithoFrame(photo); f.setLight(0);
  const job2 = new THREE.Group(); job2.add(f.group); f.group.scale.setScalar(.62); f.group.position.y = 1.8; f.parts.stand.obj.visible = false;
  const b = new Bookmark(font, 'GOLDEN'); b.book.visible = false;
  const job3 = new THREE.Group(); job3.add(b.mark); b.mark.rotation.set(-Math.PI / 2, 0, Math.PI / 2); b.mark.position.y = .1; job3.scale.setScalar(.6);
  const jobs = [{ obj: job1, h: .45 }, { obj: job2, h: 2.3 }, { obj: job3, h: .26 }];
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
      job.obj.scale.setScalar((seg === 1 ? 1 : seg === 0 ? .75 : .6) * (1 - smooth(.9, 1, s)));
      if (s > .82 && lastDone !== seg) { lastDone = seg; Sound.beep(); }
      if (s < .5 && lastDone === seg) lastDone = -1;
      p0.rotation.y = -.5 + Math.sin(t * .25) * .12 + p * .6;
      p0.rotation.x = .18;
    }
  };
}

export { samplePhoto };
