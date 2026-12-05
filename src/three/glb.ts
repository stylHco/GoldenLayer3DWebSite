import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { pla } from './kit';

/**
 * The studio's real print files, converted by scripts/convert-models.mjs into /public/models/*.glb
 * (millimetres, Z-up like the slicer, one mesh per filament colour).
 */
const cache = new Map<string, Promise<THREE.Group>>();
const loader = new GLTFLoader();

export function loadModel(name: string) {
  let p = cache.get(name);
  if (!p) { p = loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`).then(g => g.scene); cache.set(name, p); }
  return p;
}
/** start downloading early (e.g. while the loader animation runs) */
export const preloadModels = (...names: string[]) => names.forEach(n => loadModel(n).catch(() => { /* shown later */ }));

export interface Layer { mesh: THREE.Mesh; colour: string; extruder: number; box: THREE.Box3 }
export interface PrintModel {
  /** Y-up, centred on X/Y, in scene units (`scale` units per mm) */
  group: THREE.Group;
  layers: Layer[];
  /** bounding box in the group's own (unscaled-mm) space after re-orientation */
  box: THREE.Box3;
}

/**
 * Clone a model, turn it Y-up, give it PLA materials and centre it.
 * `turn` = extra rotation around Y (radians) so the side you want faces the camera (+Z).
 */
export async function printModel(name: string, opts: {
  scale: number;
  /** flat prints shown face-on (keychains): keep the print bed as the XY plane instead of standing the model up */
  face?: boolean;
  /** extra turn around Y; flip = +180° (prints made face-down) */
  turn?: number; flip?: boolean;
  finish?: (c: string) => THREE.Material; only?: number[];
}): Promise<PrintModel> {
  const src = await loadModel(name);
  const inner = new THREE.Group();                    // in mm, re-oriented
  const layers: Layer[] = [];
  src.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const extras = (m.material as THREE.Material).userData ?? {};
    const colour: string = extras.colour ?? (m.material as THREE.Material).name ?? '#999999';
    const extruder: number = extras.extruder ?? 1;
    if (opts.only && !opts.only.includes(extruder)) return;
    const geo = m.geometry.clone();
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, opts.finish ? opts.finish(colour) : pla(colour, 'matte', false));
    inner.add(mesh);
    layers.push({ mesh, colour, extruder, box: new THREE.Box3() });
  });
  // slicer Z-up → scene Y-up, optional flip (face-down prints) and turn
  inner.rotation.set(opts.face ? 0 : -Math.PI / 2, 0, 0);
  const orient = new THREE.Group(); orient.add(inner);
  orient.rotation.y = (opts.turn ?? 0) + (opts.flip ? Math.PI : 0);
  orient.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(orient);
  const c = box.getCenter(new THREE.Vector3());
  orient.position.set(-c.x, -c.y, -c.z);
  orient.updateMatrixWorld(true);
  layers.forEach(l => l.box.setFromObject(l.mesh));
  box.translate(c.negate());
  const group = new THREE.Group(); group.add(orient); group.scale.setScalar(opts.scale);
  return { group, layers, box };
}
