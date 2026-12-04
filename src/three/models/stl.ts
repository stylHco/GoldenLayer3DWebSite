import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { pla, GOLD } from '../kit';

export interface StlInfo { name: string; x: number; y: number; z: number; volume: number; triangles: number }

/** A twisted hexagonal vase: the classic "first print" — used until the visitor drops an STL. */
export function sampleVase() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push(new THREE.Vector2(.9 + Math.sin(t * Math.PI * 1.1 + .3) * .55 - t * .15, t * 4)); }
  const g = new THREE.LatheGeometry(pts, 6);
  const p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const a = (v.y / 4) * Math.PI * .6, c = Math.cos(a), s = Math.sin(a);
    p.setXYZ(i, v.x * c - v.z * s, v.y, v.x * s + v.z * c);
  }
  // close the bottom
  const bottom = new THREE.CircleGeometry(pts[0].x, 6); bottom.rotateX(Math.PI / 2);
  g.computeVertexNormals();
  return { body: g, bottom };
}

/** Holds whatever is on show (vase or the visitor's STL), centred and scaled to ~4 units tall. */
export class StlPiece {
  group = new THREE.Group();
  holder = new THREE.Group();
  mat = pla(GOLD, 'silk');
  ghostMat = new THREE.MeshBasicMaterial({ color: GOLD, wireframe: true, transparent: true, opacity: .18 });
  solid: THREE.Mesh; ghost: THREE.Mesh;
  height = 4;
  info: StlInfo | null = null;

  constructor() {
    const { body, bottom } = sampleVase();
    this.mat.side = THREE.DoubleSide;
    this.solid = new THREE.Mesh(body, this.mat);
    this.solid.add(new THREE.Mesh(bottom, this.mat));
    this.ghost = new THREE.Mesh(body, this.ghostMat);
    this.holder.add(this.solid, this.ghost);
    this.holder.position.y = -2;
    this.group.add(this.holder);
  }

  /** parse an STL in the browser (never uploaded) and put it on show */
  async load(file: File): Promise<StlInfo> {
    const geo = new STLLoader().parse(await file.arrayBuffer());
    geo.computeBoundingBox();
    const bb = geo.boundingBox!, size = new THREE.Vector3(); bb.getSize(size);
    const volume = Math.abs(signedVolume(geo)) / 1000;               // mm³ → cm³
    const info: StlInfo = { name: file.name, x: size.x, y: size.y, z: size.z, volume, triangles: geo.attributes.position.count / 3 };
    // STL files are Z-up; the scene is Y-up
    geo.rotateX(-Math.PI / 2);
    geo.computeBoundingBox();
    const b = geo.boundingBox!, c = new THREE.Vector3(); b.getCenter(c);
    geo.translate(-c.x, -b.min.y, -c.z);
    const s = new THREE.Vector3(); b.getSize(s);
    const k = 4.2 / Math.max(s.x, s.y, s.z, 1e-6);
    geo.scale(k, k, k);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    this.solid.children.forEach(ch => this.solid.remove(ch));
    this.solid.geometry = geo; this.ghost.geometry = geo;
    this.height = s.y * k;
    this.holder.position.y = -this.height / 2;
    this.info = info;
    return info;
  }

  /** p 0..1 = how much has been "printed" (clipping plane rises) */
  setClip(plane: THREE.Plane | null) { this.mat.clippingPlanes = plane ? [plane] : null; this.mat.needsUpdate = true; }
}

function signedVolume(g: THREE.BufferGeometry) {
  const p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let v = 0;
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2);
    v += a.dot(b.cross(c)) / 6;
  }
  return v;
}
