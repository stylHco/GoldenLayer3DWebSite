import * as THREE from 'three';
import { pla, roundedRect, extrude, Part, GOLD } from '../kit';

export const PANEL_W = 4, PANEL_H = 3;

// ── photo helpers ──────────────────────────────────────────────────
/** a default “photo”: a sunrise over Cypriot mountains and the sea */
export function samplePhoto() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 300); sky.addColorStop(0, '#2a2a2a'); sky.addColorStop(.7, '#bdbdbd'); sky.addColorStop(1, '#f4f4f4');
  g.fillStyle = sky; g.fillRect(0, 0, 640, 480);
  const sun = g.createRadialGradient(420, 250, 10, 420, 250, 120); sun.addColorStop(0, '#fff'); sun.addColorStop(.35, '#fafafa'); sun.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = sun; g.beginPath(); g.arc(420, 250, 120, 0, Math.PI * 2); g.fill();
  const ridge = (y: number, amp: number, col: string, seed: number) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, 480);
    for (let x = 0; x <= 640; x += 8) g.lineTo(x, y - Math.abs(Math.sin(x * .011 + seed)) * amp - Math.sin(x * .031 + seed * 2) * amp * .25);
    g.lineTo(640, 480); g.fill();
  };
  ridge(300, 90, '#7a7a7a', 1); ridge(330, 70, '#555', 3); ridge(360, 40, '#333', 5);
  const sea = g.createLinearGradient(0, 360, 0, 480); sea.addColorStop(0, '#9a9a9a'); sea.addColorStop(1, '#1e1e1e');
  g.fillStyle = sea; g.fillRect(0, 370, 640, 110);
  g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 3;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(420 - 70 + i * 6, 385 + i * 10); g.lineTo(420 + 70 - i * 6, 385 + i * 10); g.stroke(); }
  g.strokeStyle = '#222'; g.lineWidth = 3;
  for (const [x, y] of [[150, 120], [185, 100], [215, 135]]) { g.beginPath(); g.moveTo(x - 14, y); g.quadraticCurveTo(x - 6, y - 9, x, y); g.quadraticCurveTo(x + 6, y - 9, x + 14, y); g.stroke(); }
  g.fillStyle = '#111'; g.font = 'italic 40px Georgia, serif'; g.textAlign = 'center'; g.fillText('our place', 320, 80);
  return c;
}

/** crop any image to 4:3 (cover) and return a canvas */
export async function photoFromFile(file: File) {
  const bmp = await createImageBitmap(file);
  const c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const g = c.getContext('2d')!;
  const s = Math.max(640 / bmp.width, 480 / bmp.height);
  const w = bmp.width * s, h = bmp.height * s;
  g.drawImage(bmp, (640 - w) / 2, (480 - h) / 2, w, h);
  bmp.close();
  return c;
}

// ── the lithophane shader ──────────────────────────────────────────
// Thickness = darkness of the photo. Light off: matte white relief lit from the
// front. Light on: warm light transmitted through, brighter where it's thin.
const vert = /* glsl */`
uniform sampler2D uMap; uniform float uMin; uniform float uMax;
varying float vThick; varying vec3 vPos; varying vec2 vUv;
void main() {
  vUv = uv;
  float lum = dot(texture2D(uMap, uv).rgb, vec3(.299, .587, .114));
  float th = mix(uMax, uMin, lum);
  float edge = min(min(uv.x, 1. - uv.x), min(uv.y, 1. - uv.y));
  th = mix(uMax, th, smoothstep(.0, .035, edge));
  vThick = th;
  vec4 mv = modelViewMatrix * vec4(position + vec3(0., 0., th), 1.);
  vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const frag = /* glsl */`
uniform float uLight; uniform vec3 uWarm; uniform float uMin; uniform float uMax; uniform float uFront;
varying float vThick; varying vec3 vPos; varying vec2 vUv;
void main() {
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  vec3 L = normalize(vec3(.35, .55, 1.));
  float diff = clamp(dot(n, L), 0., 1.);
  float rim = pow(1. - clamp(dot(n, normalize(-vPos)), 0., 1.), 3.);
  vec3 white = vec3(.92, .9, .86);
  vec3 unlit = white * (.28 + .72 * diff) * uFront + rim * .08;
  float k = (vThick - uMin) / (uMax - uMin);
  float tr = exp(-3.4 * k);
  vec3 lit = uWarm * (.02 + 1.55 * tr) + unlit * .06;
  gl_FragColor = vec4(mix(unlit, lit, uLight), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class LithoPanel {
  mesh: THREE.Mesh; back: THREE.Mesh; group = new THREE.Group();
  tex: THREE.CanvasTexture;
  uniforms: Record<string, THREE.IUniform>;
  backMat: THREE.MeshStandardMaterial;
  constructor(photo: HTMLCanvasElement, segs = 200) {
    this.tex = new THREE.CanvasTexture(photo);
    this.tex.colorSpace = THREE.NoColorSpace;
    this.uniforms = { uMap: { value: this.tex }, uMin: { value: .08 }, uMax: { value: .3 }, uLight: { value: 0 }, uWarm: { value: new THREE.Color(1.25, .82, .48) }, uFront: { value: 1 } };
    const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H, segs, Math.round(segs * .75)), mat);
    this.backMat = new THREE.MeshStandardMaterial({ color: 0xe9e5dc, roughness: .8, emissive: new THREE.Color(1, .72, .4), emissiveIntensity: 0, side: THREE.BackSide });
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(PANEL_W, PANEL_H), this.backMat);
    this.group.add(this.mesh, this.back);
  }
  setPhoto(c: HTMLCanvasElement) { this.tex.image = c; this.tex.needsUpdate = true; }
  setLight(v: number) { this.uniforms.uLight.value = v; this.uniforms.uFront.value = 1 - v * .7; this.backMat.emissiveIntensity = v * .9; }
}

function frameShape(w: number, h: number, iw: number, ih: number, r = .25) {
  const s = roundedRect(w, h, r);
  const hole = roundedRect(iw, ih, .08);
  s.holes.push(new THREE.Path(hole.getPoints(24).reverse()));
  return s;
}

// ── Design A: Wall Box (hangs on a nail, LED inside) ───────────────
export class WallBox {
  group = new THREE.Group();
  swing = new THREE.Group();          // pivot at the nail
  panel: LithoPanel;
  parts: Record<'front' | 'panel' | 'led' | 'back' | 'hanger', Part>;
  anchors: Record<'front' | 'panel' | 'led' | 'back' | 'hanger', THREE.Object3D>;
  led: THREE.MeshStandardMaterial; lamp: THREE.PointLight;
  constructor(photo: HTMLCanvasElement) {
    const W = 4.7, H = 3.7, NAIL = 2.9;
    const body = pla(0x1c1b1d), gold = pla(GOLD, 'silk'), goldCap = pla(GOLD, 'silk', false);
    const box = new THREE.Group(); box.position.y = -NAIL;
    const shell = new THREE.Mesh(extrude(frameShape(W, H, W - .4, H - .4), 1.15, .03), body); shell.position.z = -1.3;
    const front = new THREE.Mesh(extrude(frameShape(W + .08, H + .08, PANEL_W - .1, PANEL_H - .1), .14, .04), [goldCap, gold]); front.position.z = 0;
    this.panel = new LithoPanel(photo); this.panel.group.position.z = -.36;
    this.led = new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: new THREE.Color(1, .74, .42), emissiveIntensity: 0, roughness: .6 });
    const ledBoard = new THREE.Group();
    ledBoard.add(new THREE.Mesh(new THREE.BoxGeometry(3.7, 2.7, .05), new THREE.MeshStandardMaterial({ color: 0x15301f, roughness: .7 })));
    for (let i = 0; i < 12; i++) { const d = new THREE.Mesh(new THREE.BoxGeometry(.22, .14, .06), this.led); d.position.set(-1.5 + (i % 4), -.9 + Math.floor(i / 4) * .9, .04); ledBoard.add(d); }
    ledBoard.position.z = -1.05;
    const back = new THREE.Mesh(extrude(roundedRect(W, H, .25), .1, .02), body); back.position.z = -1.45;
    const hanger = new THREE.Group();
    const hook = new THREE.Mesh(new THREE.TorusGeometry(.22, .06, 12, 40, Math.PI), gold); hook.position.set(0, H / 2 - .05, -1.42);
    const cordMat = new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: .9 });
    const nail = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, .5, 12), pla(0xc9ccd2, 'metal')); nail.rotation.x = Math.PI / 2; nail.position.set(0, NAIL, -1.45);
    const cordL = cylinderBetween(new THREE.Vector3(-1.6, H / 2 - .1, -1.4), new THREE.Vector3(0, NAIL - .08, -1.4), .025, cordMat);
    const cordR = cylinderBetween(new THREE.Vector3(1.6, H / 2 - .1, -1.4), new THREE.Vector3(0, NAIL - .08, -1.4), .025, cordMat);
    hanger.add(hook, cordL, cordR);
    this.lamp = new THREE.PointLight(0xffb867, 0, 7, 1.6); this.lamp.position.set(0, 0, -.7);
    box.add(shell, front, this.panel.group, ledBoard, back, hanger, this.lamp);
    this.swing.add(box); this.swing.position.y = NAIL; this.swing.add(nail); nail.position.y = 0; nail.position.z = -1.45;
    this.group.add(this.swing); this.group.position.y = -NAIL + .1;

    this.parts = {
      front: new Part(front, new THREE.Vector3(0, 0, 2.2)),
      panel: new Part(this.panel.group, new THREE.Vector3(0, 0, 1.2)),
      led: new Part(ledBoard, new THREE.Vector3(0, 0, -.6)),
      back: new Part(back, new THREE.Vector3(0, 0, -2)),
      hanger: new Part(hanger, new THREE.Vector3(0, .6, -2.4))
    };
    this.anchors = { front: anchor(front, W / 2, H / 2 - .4, .1), panel: anchor(this.panel.group, PANEL_W / 2, -PANEL_H / 2 + .4, .2), led: anchor(ledBoard, 1.85, 1, 0), back: anchor(back, W / 2, -H / 2 + .3, 0), hanger: anchor(hook, .25, .1, 0) };
  }
  explode(e: number) { Object.values(this.parts).forEach(p => p.set(e)); }
  setLight(v: number) { this.panel.setLight(v); this.led.emissiveIntensity = v * 3; this.lamp.intensity = v * 9; }
}

// ── Design B: Frame with fold-out stand ────────────────────────────
export class LithoFrame {
  group = new THREE.Group();
  rock = new THREE.Group();          // pivot at the bottom edge
  panel: LithoPanel;
  parts: Record<'front' | 'panel' | 'stand', Part>;
  anchors: Record<'front' | 'panel' | 'stand', THREE.Object3D>;
  glowMat: THREE.MeshBasicMaterial; lamp: THREE.PointLight;
  constructor(photo: HTMLCanvasElement) {
    const W = 4.6, H = 3.6;
    const ivory = pla(0xf1eee6), ivoryCap = pla(0xf1eee6, 'matte', false);
    const inner = new THREE.Group(); inner.position.y = H / 2;
    const front = new THREE.Mesh(extrude(frameShape(W, H, PANEL_W - .1, PANEL_H - .1, .18), .32, .05), [ivoryCap, ivory]); front.position.z = -.1;
    this.panel = new LithoPanel(photo); this.panel.group.position.z = -.12;
    const stand = new THREE.Group();
    const leg = new THREE.Mesh(extrude(roundedRect(1, 3.1, .3), .12, .03), ivory); leg.position.set(0, -1.55, 0);
    stand.add(leg); stand.position.set(0, .9, -.25); stand.rotation.x = .42;
    // a soft round “window light” behind it
    const glowTex = radialTexture();
    this.glowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffc27a });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), this.glowMat); glow.position.z = -2.2;
    this.lamp = new THREE.PointLight(0xffb867, 0, 8, 1.5); this.lamp.position.set(0, 0, -1.6);
    inner.add(front, this.panel.group, stand, glow, this.lamp);
    this.rock.add(inner); this.rock.position.y = -H / 2;
    this.group.add(this.rock);
    this.parts = {
      front: new Part(front, new THREE.Vector3(0, 0, 1.8)),
      panel: new Part(this.panel.group, new THREE.Vector3(0, 0, .7)),
      stand: new Part(stand, new THREE.Vector3(0, -.3, -1.6), new THREE.Euler(-.3, 0, 0))
    };
    this.anchors = { front: anchor(front, W / 2, H / 2 - .3, .3), panel: anchor(this.panel.group, PANEL_W / 2 - .1, -PANEL_H / 2 + .3, .2), stand: anchor(leg, .5, -1, 0) };
  }
  explode(e: number) { Object.values(this.parts).forEach(p => p.set(e)); }
  setLight(v: number) { this.panel.setLight(v); this.glowMat.opacity = v * .85; this.lamp.intensity = v * 6; }
}

function anchor(parent: THREE.Object3D, x: number, y: number, z: number) { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; }
function cylinderBetween(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) {
  const len = a.distanceTo(b);
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), m);
  mesh.position.copy(a).lerp(b, .5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return mesh;
}
function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
