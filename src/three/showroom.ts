import * as THREE from 'three';
import { Spinner } from './spin';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import gsap from 'gsap';
import { GOLD, damp } from './kit';
import { Keychain } from './models/keychain';
import { PlainLitho, LightBox, LithoFrame, type Litho } from './models/litho';
import { Coaster } from './models/coaster';
import { CatBookmark } from './models/bookmark';
import { StlPiece, type StlInfo } from './models/stl';
import { CactusKeychain, type CactusDesign } from './models/cactus';
import { FidgetPack } from './models/fidget';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** What the showroom can do with the piece on show */
interface Piece {
  obj: THREE.Object3D;
  setText?(s: string): void;
  litho?: Litho;
  stl?: StlPiece;
}

/**
 * The shop's own little 3D viewer: one product at a time, free 360° orbit
 * (drag any direction, it keeps spinning with inertia), slow auto-turn when idle.
 */
export class Showroom {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, .1, 100);
  spin: Spinner;
  private holder = new THREE.Group();
  private piece: Piece | null = null;
  private cache = new Map<string, Piece>();
  private key = '';
  private visible = false;
  private light = 1; private lightTarget = 1; private colour = 0; private colourTarget = 0;
  private clock = new THREE.Clock();
  onInteract?: () => void;

  constructor(private canvas: HTMLCanvasElement, private font: Font, private photo: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    this.scene.environmentIntensity = .7;
    const key = new THREE.DirectionalLight(0xfff1d6, 2.2); key.position.set(4, 6, 8);
    const rim = new THREE.DirectionalLight(0xd7ad67, 2.2); rim.position.set(-6, 3, -5);
    const under = new THREE.DirectionalLight(0xffffff, .6); under.position.set(0, -6, 2);
    this.scene.add(key, rim, under, new THREE.AmbientLight(0xffffff, .25), this.holder);
    this.camera.position.set(0, 1.2, 10.5);

    this.camera.lookAt(0, 0, 0);
    // free 360° in every direction (over the top, underneath), inertia, slow turntable when idle
    this.spin = new Spinner(canvas, .012);
    this.spin.onStart = () => this.onInteract?.();
    this.spin.idle = 99;

    new ResizeObserver(() => this.resize()).observe(canvas);
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }, { rootMargin: '100px' }).observe(canvas);
    this.resize();
    this.renderer.setAnimationLoop(() => this.frame());
  }

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.position.setLength(w / h < .9 ? 10.5 / Math.max(.45, w / h) * .85 : 10.5);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateProjectionMatrix();
  }

  private build(model: string): Piece {
    const g = new THREE.Group();
    const wrap = (o: THREE.Object3D, s: number, rx = 0) => { o.scale.multiplyScalar(s); o.rotation.x += rx; g.add(o); };
    switch (model) {
      case 'kc-cactus-happy': case 'kc-cactus-angry': case 'kc-cactus-gun': {
        const k = new CactusKeychain(model.slice(10) as CactusDesign); wrap(k.group, .62); k.group.position.y = -.9; return { obj: g };
      }
      case 'fidget-2': case 'fidget-4': case 'fidget-6': {
        const pk = new FidgetPack(Number(model.slice(7))); wrap(pk.group, .42, .5); pk.group.position.y = -.2; return { obj: g };
      }
      case 'kc-tag': { const k = new Keychain(this.font, { text: 'CYPRUS', base: GOLD, inlay: 0x18181a, letters: GOLD }); g.add(k.group); k.fit(5.6); return { obj: g }; }
      case 'kc-heart': { const k = new Keychain(this.font, { text: 'LOVE', base: 0xc8283a, inlay: 0xf1eee6, letters: 0xc8283a, shape: 'heart' }); g.add(k.group); k.fit(5.2); return { obj: g }; }
      case 'kc-custom': {
        const k = new Keychain(this.font, { text: 'ANNA', base: 0xf3a6c0, inlay: 0xf3a6c0, letters: 0xf1eee6 }); k.mats.inlay.visible = false;
        g.add(k.group);
        const fit = () => { k.fit(5.6, .8); };
        fit();
        return { obj: g, setText: s => { k.setText(s || ' '); k.mats.inlay.visible = false; fit(); } };
      }
      case 'litho-plain': { const l = new PlainLitho(this.photo); wrap(l.group, .95); return { obj: g, litho: l }; }
      case 'litho-box': { const l = new LightBox(this.photo); wrap(l.group, .8); l.group.position.y = -.15; return { obj: g, litho: l }; }
      case 'litho-frame': { const l = new LithoFrame(this.photo); wrap(l.group, .85); l.group.position.y = -.1; return { obj: g, litho: l }; }
      case 'coaster-hex': case 'coaster-wave': case 'coaster-custom': {
        const kind = model.slice(8) as 'hex' | 'wave' | 'custom';
        const c = new Coaster(this.font, kind, kind === 'custom' ? 0x8fd6b4 : kind === 'wave' ? 0xf1eee6 : 0x18181a, kind === 'custom' ? 0xf1eee6 : kind === 'wave' ? 0x6fb7e6 : GOLD, 'A&M');
        wrap(c.group, 1.05, -1.1);
        return { obj: g, setText: kind === 'custom' ? s => c.setText(s) : undefined };
      }
      case 'bm-cat': { const b = new CatBookmark(0xb9ab98); b.book.visible = false; wrap(b.group, .62); b.group.position.y = .9; return { obj: g }; }
      case 'stl': { const s = new StlPiece(); wrap(s.group, .9); return { obj: g, stl: s }; }
      default: {
        // an uploaded model (/media/….glb): centred and sized to fit the view
        if (model.includes('/')) {
          new GLTFLoader().loadAsync(model).then(gltf => {
            const o = gltf.scene, box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3());
            o.position.sub(box.getCenter(new THREE.Vector3()));
            const holder = new THREE.Group(); holder.add(o);
            holder.scale.setScalar(4.2 / Math.max(size.x, size.y, size.z, 1e-6));
            g.add(holder);
          }).catch(() => { /* broken file: the view stays empty */ });
          return { obj: g };
        }
        const k = new Keychain(this.font, { text: '?', base: GOLD, inlay: 0x18181a, letters: GOLD }); wrap(k.group, .7); return { obj: g };
      }
    }
  }

  private pack = 2;
  /** fidget packs: how many cookies to show (2 / 4 / 6) */
  setPack(n: number) { this.pack = n; if (this.key.startsWith('fidget')) this.show('fidget'); }
  /** show a product's model (cached after the first time) */
  show(model: string) {
    if (model === 'fidget') model = `fidget-${this.pack}`;
    if (model === this.key) return;
    this.key = model;
    let next = this.cache.get(model);
    if (!next) { next = this.build(model); this.cache.set(model, next); }
    const prev = this.piece;
    if (prev) gsap.to(prev.obj.scale, { x: .01, y: .01, z: .01, duration: .3, ease: 'power2.in', onComplete: () => { if (this.piece !== prev) this.holder.remove(prev.obj); } });
    this.piece = next;
    this.holder.add(next.obj);
    gsap.fromTo(next.obj.scale, { x: .01, y: .01, z: .01 }, { x: 1, y: 1, z: 1, duration: 1, delay: prev ? .2 : 0, ease: 'elastic.out(1, .6)' });
    gsap.fromTo(next.obj.rotation, { y: -1.6 }, { y: 0, duration: 1.2, delay: prev ? .2 : 0, ease: 'expo.out' });
    this.spin.reset();
  }

  get isLitho() { return !!this.piece?.litho; }
  get hasText() { return !!this.piece?.setText; }
  setText(s: string) { this.piece?.setText?.(s); }
  setPhoto(c: HTMLCanvasElement) { this.photo = c; this.cache.forEach(p => p.litho?.panel.setPhoto(c)); }
  setColour(on: boolean) { this.colourTarget = on ? 1 : 0; }
  setLight(on: boolean) { this.lightTarget = on ? 1 : 0; }
  get lightOn() { return this.lightTarget > .5; }
  async loadStl(f: File): Promise<StlInfo> {
    this.show('stl');
    return this.piece!.stl!.load(f);
  }

  private frame() {
    const dt = Math.min(this.clock.getDelta(), .05);
    if (!this.visible || !this.piece) return;
    this.light = damp(this.light, this.lightTarget, 5, dt);
    this.colour = damp(this.colour, this.colourTarget, 5, dt);
    if (this.piece.litho) { this.piece.litho.setLight(this.light); this.piece.litho.setColor(this.colour); }
    this.spin.update(dt);
    if (this.spin.idle > 3 && !this.spin.spinning) this.spin.rotate(dt * .55, 0);    // gentle turntable when nobody is touching it
    this.holder.quaternion.copy(this.spin.q);
    this.renderer.render(this.scene, this.camera);
  }
}
