import * as THREE from 'three';
import { pla, roundedRect, extrude, Part } from '../kit';
import { printModel } from '../glb';

export const PANEL_W = 4, PANEL_H = 3;

// ── photo helpers ──────────────────────────────────────────────────
/** a default, colourful “photo”: sunset over Cypriot hills and the sea */
export function samplePhoto() {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 330);
  sky.addColorStop(0, '#1d2b6b'); sky.addColorStop(.45, '#c2548a'); sky.addColorStop(.8, '#ff9a4a'); sky.addColorStop(1, '#ffe08a');
  g.fillStyle = sky; g.fillRect(0, 0, 640, 480);
  const sun = g.createRadialGradient(420, 260, 8, 420, 260, 130); sun.addColorStop(0, '#fffbe6'); sun.addColorStop(.3, '#ffe9a6'); sun.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = sun; g.beginPath(); g.arc(420, 260, 130, 0, Math.PI * 2); g.fill();
  const ridge = (y: number, amp: number, col: string, seed: number) => {
    g.fillStyle = col; g.beginPath(); g.moveTo(0, 480);
    for (let x = 0; x <= 640; x += 8) g.lineTo(x, y - Math.abs(Math.sin(x * .011 + seed)) * amp - Math.sin(x * .031 + seed * 2) * amp * .25);
    g.lineTo(640, 480); g.fill();
  };
  ridge(300, 90, '#8a4a7a', 1); ridge(330, 70, '#5a2f5e', 3); ridge(360, 40, '#2f6a4a', 5);
  const sea = g.createLinearGradient(0, 360, 0, 480); sea.addColorStop(0, '#3aa0c8'); sea.addColorStop(1, '#0d2b4a');
  g.fillStyle = sea; g.fillRect(0, 370, 640, 110);
  g.strokeStyle = 'rgba(255,230,170,.75)'; g.lineWidth = 3;
  for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(420 - 70 + i * 6, 385 + i * 10); g.lineTo(420 + 70 - i * 6, 385 + i * 10); g.stroke(); }
  g.strokeStyle = '#1a1020'; g.lineWidth = 3;
  for (const [x, y] of [[150, 120], [185, 100], [215, 135]]) { g.beginPath(); g.moveTo(x - 14, y); g.quadraticCurveTo(x - 6, y - 9, x, y); g.quadraticCurveTo(x + 6, y - 9, x + 14, y); g.stroke(); }
  g.fillStyle = '#fff4dc'; g.font = 'italic 40px Georgia, serif'; g.textAlign = 'center'; g.fillText('our place', 320, 80);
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
// Thickness = darkness of the photo. Light off: a pale relief lit from the front.
// Light on: light transmitted through, brighter where it's thin.
// uColor 0 = classic grayscale (warm white), 1 = colour (CMYK-style print on a white backlight).
const vert = /* glsl */`
uniform sampler2D uMap; uniform float uMin; uniform float uMax; uniform vec4 uCrop;
varying float vThick; varying vec3 vPos; varying vec2 vUv;
void main() {
  vUv = uCrop.xy + uv * uCrop.zw;
  float lum = dot(texture2D(uMap, vUv).rgb, vec3(.299, .587, .114));
  float th = mix(uMax, uMin, lum);
  float edge = min(min(uv.x, 1. - uv.x), min(uv.y, 1. - uv.y));
  th = mix(uMax, th, smoothstep(.0, .035, edge));
  vThick = th;
  vec4 mv = modelViewMatrix * vec4(position + vec3(0., 0., th), 1.);
  vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const frag = /* glsl */`
uniform sampler2D uMap;
uniform float uLight; uniform vec3 uWarm; uniform float uMin; uniform float uMax; uniform float uFront; uniform float uColor;
varying float vThick; varying vec3 vPos; varying vec2 vUv;
void main() {
  vec3 n = normalize(cross(dFdx(vPos), dFdy(vPos)));
  vec3 L = normalize(vec3(.35, .55, 1.));
  float diff = clamp(dot(n, L), 0., 1.);
  float rim = pow(1. - clamp(dot(n, normalize(-vPos)), 0., 1.), 3.);
  vec3 photo = pow(texture2D(uMap, vUv).rgb, vec3(2.2));
  vec3 white = vec3(.92, .9, .86);
  // a colour lithophane is faintly tinted even with the light off
  vec3 surface = mix(white, mix(white, photo * 1.4 + .08, .38), uColor);
  vec3 unlit = surface * (.28 + .72 * diff) * uFront + rim * .08;
  float k = (vThick - uMin) / (uMax - uMin);
  float tr = exp(-3.4 * k);
  vec3 grayLit = uWarm * (.02 + 1.55 * tr);
  vec3 colLit = photo * (.25 + 1.25 * tr) * 1.35 + vec3(.01);
  vec3 lit = mix(grayLit, colLit, uColor) + unlit * .06;
  gl_FragColor = vec4(mix(unlit, lit, uLight), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class LithoPanel {
  mesh: THREE.Mesh; back: THREE.Mesh; group = new THREE.Group();
  tex: THREE.CanvasTexture;
  uniforms: Record<string, THREE.IUniform>;
  backMat: THREE.MeshStandardMaterial;
  constructor(photo: HTMLCanvasElement, segs = 200, edges = false, public w = PANEL_W, public h = PANEL_H) {
    this.tex = new THREE.CanvasTexture(photo);
    this.tex.colorSpace = THREE.NoColorSpace;
    this.uniforms = { uMap: { value: this.tex }, uMin: { value: .08 }, uMax: { value: .3 }, uLight: { value: 0 }, uWarm: { value: new THREE.Color(1.25, .82, .48) }, uFront: { value: 1 }, uColor: { value: 0 }, uCrop: { value: new THREE.Vector4(0, 0, 1, 1) } };
    // the photo is 4:3 — portrait panels show its centre ("cover" crop)
    const a = w / h, pa = 4 / 3;
    if (a < pa) { const k = a / pa; this.uniforms.uCrop.value.set((1 - k) / 2, 0, k, 1); } else { const k = pa / a; this.uniforms.uCrop.value.set(0, (1 - k) / 2, 1, k); }
    const mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: this.uniforms });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, Math.round(segs * Math.min(1, w / h)), Math.round(segs * Math.min(1, h / w) * .9)), mat);
    this.backMat = new THREE.MeshStandardMaterial({ color: 0xe9e5dc, roughness: .8, emissive: new THREE.Color(1, .72, .4), emissiveIntensity: 0, side: THREE.BackSide });
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.backMat);
    this.group.add(this.mesh, this.back);
    if (edges) {
      // solid side walls, so the bare panel looks right from every angle
      const em = new THREE.MeshStandardMaterial({ color: 0xece8df, roughness: .75 }), d = .3;
      for (const [bw, bh, x, y] of [[w, .02, 0, h / 2], [w, .02, 0, -h / 2], [.02, h, w / 2, 0], [.02, h, -w / 2, 0]]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, d), em); b.position.set(x, y, d / 2); this.group.add(b);
      }
    }
  }
  setPhoto(c: HTMLCanvasElement) { this.tex.image = c; this.tex.needsUpdate = true; }
  setLight(v: number) { this.uniforms.uLight.value = v; this.uniforms.uFront.value = 1 - v * .7; this.backMat.emissiveIntensity = v * .9; }
  setColor(v: number) {
    this.uniforms.uColor.value = v;
    this.backMat.emissive.setRGB(1, .72 + .26 * v, .4 + .55 * v);
  }
}

function frameShape(w: number, h: number, iw: number, ih: number, r = .25, oy = 0) {
  const s = roundedRect(w, h, r);
  const hole = roundedRect(iw, ih, .08, 0, oy);
  s.holes.push(new THREE.Path(hole.getPoints(24).reverse()));
  return s;
}

/** Common surface of every lithophane design */
export interface Litho {
  group: THREE.Group; panel: LithoPanel;
  parts: Record<string, Part>; anchors: Record<string, THREE.Object3D>;
  explode(e: number): void; setLight(v: number): void; setColor(v: number): void;
}

// ── Plain: just the panel, no frame (held up to a window or lamp) ─────
export class PlainLitho implements Litho {
  group = new THREE.Group();
  rock = new THREE.Group();
  panel: LithoPanel;
  parts: Record<'panel', Part>;
  anchors: Record<'panel' | 'edge', THREE.Object3D>;
  glowMat: THREE.MeshBasicMaterial; lamp: THREE.PointLight;
  constructor(photo: HTMLCanvasElement) {
    this.panel = new LithoPanel(photo, 200, true);
    this.panel.group.position.y = PANEL_H / 2;
    this.glowMat = new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffd9a0 });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(8, 8), this.glowMat); glow.position.set(0, PANEL_H / 2, -2);
    this.lamp = new THREE.PointLight(0xffe2b0, 0, 8, 1.5); this.lamp.position.set(0, PANEL_H / 2, -1.4);
    this.rock.add(this.panel.group, glow, this.lamp);
    this.rock.position.y = -PANEL_H / 2;
    this.group.add(this.rock);
    this.parts = { panel: new Part(this.panel.group, new THREE.Vector3(0, 0, 0)) };
    this.anchors = { panel: anchor(this.panel.group, PANEL_W / 2, PANEL_H / 2 - .4, .2), edge: anchor(this.panel.group, -PANEL_W / 2, -PANEL_H / 2 + .3, .15) };
  }
  explode() { /* one piece — nothing to take apart */ }
  setLight(v: number) { this.panel.setLight(v); this.glowMat.opacity = v * .8; this.lamp.intensity = v * 5; }
  setColor(v: number) { this.panel.setColor(v); this.glowMat.color.setRGB(1, .85 + v * .15, .63 + v * .37); }
}

const MM = .03;               // scene units per millimetre for the real print files
/** a white LED board: PCB + a grid of small LEDs */
function ledBoard(w: number, h: number, cols: number, rows: number, led: THREE.Material) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, .04), new THREE.MeshStandardMaterial({ color: 0xf0f0ee, roughness: .6 })));
  const geo = new THREE.BoxGeometry(.08, .05, .035);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const d = new THREE.Mesh(geo, led); d.position.set(-w / 2 + w * (c + .5) / cols, -h / 2 + h * (r + .5) / rows, .035); g.add(d);
  }
  return g;
}

// ── Frame 1: Light Box — the studio's black box (from its print file) with an LED board inside;
//    the lithophane (102 × 152 mm) slides in through the slot at the top and becomes the front ──
export class LightBox implements Litho {
  group = new THREE.Group();
  shell = new THREE.Group();
  panel: LithoPanel;
  parts: Record<'shell' | 'panel' | 'led', Part>;
  anchors: Record<'shell' | 'panel' | 'led' | 'back', THREE.Object3D>;
  led: THREE.MeshStandardMaterial; lamp: THREE.PointLight;
  ready: Promise<void>;
  constructor(photo: HTMLCanvasElement) {
    const W = 115 * MM, H = 165 * MM, D = 34.6 * MM;
    this.panel = new LithoPanel(photo, 180, false, 102 * MM, 152 * MM);
    this.panel.group.position.set(0, -.04, D / 2 - .12);
    this.led = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, emissive: new THREE.Color(1, .95, .85), emissiveIntensity: 0, roughness: .5 });
    const board = ledBoard(W - .35, H - .4, 9, 14, this.led); board.position.z = -D / 2 + .2;
    this.lamp = new THREE.PointLight(0xfff2dc, 0, 7, 1.6); this.lamp.position.set(0, 0, 0);
    this.group.add(this.shell, board, this.panel.group, this.lamp);
    this.parts = {
      shell: new Part(this.shell, new THREE.Vector3(0, 0, -.3)),
      panel: new Part(this.panel.group, new THREE.Vector3(0, H + .25, .25)),     // slides out through the top slot
      led: new Part(board, new THREE.Vector3(0, 0, -1.6))
    };
    this.anchors = { shell: anchor(this.shell, W / 2, H / 2 - .5, D / 2), panel: anchor(this.panel.group, this.panel.w / 2, this.panel.h / 2 - .4, .2), led: anchor(board, W / 2 - .2, -1.2, 0), back: anchor(this.shell, -W / 2, -H / 2 + .6, -D / 2) };
    this.ready = printModel('litho-box', { scale: MM, turn: Math.PI, finish: () => pla(0x161618) }).then(m => { this.shell.add(m.group); });
  }
  explode(e: number) { Object.values(this.parts).forEach(p => p.set(e)); }
  setLight(v: number) { this.panel.setLight(v); this.led.emissiveIntensity = v * 2.6; this.lamp.intensity = v * 8; }
  setColor(v: number) { this.panel.setColor(v); }
}

// ── Frame 2: Frame kit — the studio's black frame with its kickstand (from the print file),
//    backlight board, light-guide plate and the 108 × 144 mm lithophane ──
export class LithoFrame implements Litho {
  group = new THREE.Group();
  rock = new THREE.Group();          // pivot at the bottom edge
  frame = new THREE.Group();
  panel: LithoPanel;
  parts: Record<'frame' | 'board' | 'guide' | 'panel', Part>;
  anchors: Record<'frame' | 'board' | 'guide' | 'panel' | 'stand', THREE.Object3D>;
  glowMat: THREE.MeshBasicMaterial; lamp: THREE.PointLight; led: THREE.MeshStandardMaterial; guideMat: THREE.MeshPhysicalMaterial;
  ready: Promise<void>;
  constructor(photo: HTMLCanvasElement) {
    const W = 126 * MM, H = 162 * MM;
    const inner = new THREE.Group(); inner.position.y = H / 2;
    const front = .12;                               // where the front of the frame body sits (set after load)
    this.led = new THREE.MeshStandardMaterial({ color: 0xdedad2, emissive: new THREE.Color(1, .97, .9), emissiveIntensity: 0, roughness: .5 });
    const board = ledBoard(108 * MM, 144 * MM, 11, 14, this.led); board.position.z = front - .34;
    this.guideMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .35, transmission: .6, thickness: .2, transparent: true, opacity: .85, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0 });
    const guide = new THREE.Mesh(new THREE.BoxGeometry(108 * MM, 150 * MM, 1.4 * MM), this.guideMat); guide.position.z = front - .2;
    this.panel = new LithoPanel(photo, 200, false, 104 * MM, 140 * MM); this.panel.group.position.z = front - .14;
    this.glowMat = new THREE.MeshBasicMaterial({ map: radialTexture(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xffe6c0 });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), this.glowMat); glow.position.z = -2.2;
    this.lamp = new THREE.PointLight(0xfff0d8, 0, 8, 1.5); this.lamp.position.set(0, 0, -1.4);
    inner.add(this.frame, board, guide, this.panel.group, glow, this.lamp);
    this.rock.add(inner); this.rock.position.y = -H / 2;
    this.group.add(this.rock);
    // exploded like the Bambu diagram: layers fan out forward and to the side
    this.parts = {
      frame: new Part(this.frame, new THREE.Vector3(-1.1, 0, -.5)),
      board: new Part(board, new THREE.Vector3(-.3, 0, .9)),
      guide: new Part(guide, new THREE.Vector3(.4, 0, 1.8)),
      panel: new Part(this.panel.group, new THREE.Vector3(1.1, 0, 2.7))
    };
    this.anchors = { frame: anchor(this.frame, -W / 2, H / 2 - .5, .1), board: anchor(board, 54 * MM, 72 * MM - .2, 0), guide: anchor(guide, 54 * MM, 0, .05), panel: anchor(this.panel.group, this.panel.w / 2 - .1, -this.panel.h / 2 + .3, .2), stand: anchor(this.frame, 0, -H / 2 + .8, -.6) };
    this.ready = printModel('litho-frame', { scale: MM, only: [2], turn: -Math.PI / 2, finish: () => pla(0x161618) }).then(m => {
      // put the frame's front face just in front of the lithophane stack
      const zFront = m.box.max.z * MM;
      m.group.position.z = front - zFront + .02;
      this.frame.add(m.group);
    });
  }
  explode(e: number) { Object.values(this.parts).forEach(p => p.set(e)); }
  setLight(v: number) { this.panel.setLight(v); this.glowMat.opacity = v * .6; this.lamp.intensity = v * 6; this.led.emissiveIntensity = v * 2.4; this.guideMat.emissiveIntensity = v * .35; }
  setColor(v: number) { this.panel.setColor(v); }
}

function anchor(parent: THREE.Object3D, x: number, y: number, z: number) { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; }
function radialTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
