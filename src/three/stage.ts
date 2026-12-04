import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { damp } from './kit';
import { Spinner } from './spin';
import { t, type Key } from '../i18n';

export interface Label { key: Key; obj: THREE.Object3D; show: () => number; side?: 1 | -1 }
export interface Exhibit {
  root: THREE.Object3D;
  labels?: Label[];
  /** p = smoothed chapter progress 0..1 */
  update(p: number, dt: number, time: number): void;
  camZ?: number;
  /** false = not draggable (all exhibits are draggable by default) */
  interactive?: boolean;
  /** extra scale on phones for wide objects */
  mobileScale?: number;
  onEnter?(): void;
}

/**
 * ONE WebGL renderer for the whole page. It sits fixed behind the text.
 * Each scroll chapter owns an Exhibit; the stage shows the active one,
 * feeds it a smoothed scroll progress and draws its callout labels.
 */
export class Stage {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(32, 1, .1, 200);
  exhibits = new Map<string, Exhibit>();
  holders = new Map<string, THREE.Group>();
  active = '';
  target = new Map<string, number>();
  current = new Map<string, number>();
  visible = false;
  spin: Spinner;
  set onFirstDrag(fn: (() => void) | undefined) { this.spin.onFirstDrag = fn; }
  private clock = new THREE.Clock();
  private labelEls = new Map<Label, HTMLElement>();
  private camZ = 12;
  private v = new THREE.Vector3();
  keyLight: THREE.DirectionalLight;

  constructor(private canvas: HTMLCanvasElement, private callouts: HTMLElement) {
    const mobile = matchMedia('(max-width: 960px)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, mobile ? 1.75 : 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.localClippingEnabled = true;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), .04).texture;
    this.scene.environmentIntensity = .7;

    this.keyLight = new THREE.DirectionalLight(0xfff1d6, 2.2); this.keyLight.position.set(4, 6, 8);
    const rim = new THREE.DirectionalLight(0xd7ad67, 2.5); rim.position.set(-6, 3, -5);
    this.scene.add(this.keyLight, rim, new THREE.AmbientLight(0xffffff, .25));
    this.camera.position.set(0, 0, this.camZ);

    addEventListener('resize', () => this.resize());
    this.resize();
    this.spin = new Spinner(canvas, .011);
    this.renderer.setAnimationLoop(() => this.frame());
  }

  add(name: string, ex: Exhibit) {
    const holder = new THREE.Group();
    holder.add(ex.root); holder.visible = false;
    if (matchMedia('(max-width: 960px)').matches) ex.root.scale.setScalar(ex.mobileScale ?? 1);
    this.scene.add(holder);
    this.exhibits.set(name, ex); this.holders.set(name, holder);
    this.target.set(name, 0); this.current.set(name, 0);
    ex.labels?.forEach(l => {
      const el = document.createElement('div'); el.className = 'callout'; el.innerHTML = `<span>${t(l.key)}</span>`;
      this.callouts.appendChild(el); this.labelEls.set(l, el);
    });
  }

  refreshLabels() { this.labelEls.forEach((el, l) => { el.querySelector('span')!.textContent = t(l.key); }); }

  setProgress(name: string, p: number) { this.target.set(name, p); }

  setActive(name: string) {
    if (name === this.active || !this.exhibits.has(name)) return;
    const prev = this.holders.get(this.active);
    if (prev) prev.visible = false;
    this.active = name;
    const h = this.holders.get(name)!, ex = this.exhibits.get(name)!;
    h.visible = true;
    this.spin.reset();
    // a springy entrance every time an exhibit takes the stage
    gsap.fromTo(h.scale, { x: .55, y: .55, z: .55 }, { x: 1, y: 1, z: 1, duration: 1.1, ease: 'elastic.out(1, .65)' });
    gsap.fromTo(h.rotation, { y: -1.2 }, { y: 0, duration: 1.2, ease: 'expo.out' });
    this.canvas.classList.toggle('interactive', ex.interactive !== false);
    ex.onEnter?.();
  }

  setVisible(v: boolean) {
    if (v === this.visible) return;
    this.visible = v;
    this.canvas.classList.toggle('on', v);
    this.callouts.style.opacity = v ? '1' : '0';
  }

  private resize() {
    const w = innerWidth, h = Math.max(innerHeight, document.documentElement.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const mobile = w <= 960;
    // shift the subject to the right half on desktop, to the upper part on phones
    if (mobile) this.camera.setViewOffset(w, h, 0, h * .1, w, h);
    else this.camera.setViewOffset(w, h, -w * .22, 0, w, h);
    this.camZ = mobile ? 19 : 12;
    this.camera.updateProjectionMatrix();
  }

  private frame() {
    const dt = Math.min(this.clock.getDelta(), .05), time = this.clock.elapsedTime;
    if (!this.visible || !this.active) return;
    const ex = this.exhibits.get(this.active)!, holder = this.holders.get(this.active)!;
    const name = this.active; void holder;
    const p = damp(this.current.get(name)!, this.target.get(name)!, 7, dt);
    this.current.set(name, p);

    // drag: free 360° in every direction with inertia; after 6 s untouched it glides back to the choreographed pose
    this.spin.update(dt);
    if (this.spin.idle > 6) this.spin.home(dt, 1.5);
    // ex.root's rotation belongs to the user's drag; exhibits animate their own children
    ex.root.quaternion.copy(this.spin.q);

    const camZ = ex.camZ ?? this.camZ;
    this.camera.position.z = damp(this.camera.position.z, this.camZ * (camZ / 12), 4, dt);
    ex.update(p, dt, time);
    this.renderer.render(this.scene, this.camera);
    this.drawLabels(ex);
  }

  private drawLabels(ex: Exhibit) {
    const w = innerWidth, h = innerHeight;
    this.labelEls.forEach((el, l) => {
      if (!ex.labels?.includes(l)) { if (el.style.opacity !== '0') el.style.opacity = '0'; return; }
      const o = l.show();
      el.style.opacity = String(o);
      if (o <= .01) return;
      l.obj.getWorldPosition(this.v).project(this.camera);
      const x = (this.v.x * .5 + .5) * w, y = (-this.v.y * .5 + .5) * h;
      // keep every label on screen: flip it to the other side of its dot if it would run off, then clamp
      const lw = el.offsetWidth, pad = 8;
      let side = l.side ?? 1;
      if (side > 0 && x + pad + lw > w - pad) side = -1;
      else if (side < 0 && x - pad - lw < pad) side = 1;
      const left = Math.min(Math.max(side > 0 ? x + pad : x - lw - pad, pad), w - lw - pad);
      el.style.transform = `translate(${left}px, ${y - 12}px) scale(${.85 + o * .15})`;
      el.style.flexDirection = side > 0 ? 'row' : 'row-reverse';
    });
  }
}
