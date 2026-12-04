// Converts the studio's Bambu Studio 3MF / STL files into small GLB files for the website.
//   node scripts/convert-models.mjs "<folder with the 3MF/STL files>"
// Each output GLB has one mesh per filament colour (material name = hex colour, extras.extruder),
// welded + simplified with meshoptimizer so it loads fast on phones. Units stay in millimetres, Z-up.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { Document, NodeIO } from '@gltf-transform/core';
import { weld, simplify, dedup, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const SRC = process.argv[2];
if (!SRC) { console.error('usage: node scripts/convert-models.mjs <folder>'); process.exit(1); }
const OUT = path.resolve('public/models');
fs.mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready;

/** what to convert: file → output name, which top-level objects / parts to keep, target triangle budget */
const JOBS = [
  { file: 'keychains/cactusSpikey_HappyNoBG.3mf', out: 'kc-cactus-happy', tris: 60000 },
  { file: 'keychains/cactusSpikey_AngryNoBg.3mf', out: 'kc-cactus-angry', tris: 60000 },
  { file: 'keychains/cactusSpikey_gun.3mf', out: 'kc-cactus-gun', tris: 70000 },
  // light box: only the black box (object_2) — the lithophane itself is drawn live by the site's shader
  { file: 'lithophane box/lithophane-frame(28).3mf', out: 'litho-box', skip: /object_1\.model/, tris: 40000 },
  // frame: black frame + light-guide plate (object_2, object_3); skip the lithophane + print scaffolding
  { file: 'lithophane frame/lithophane-frame(33).3mf', out: 'litho-frame', skip: /object_1\.model/, tris: 40000 },
  { stl: ['Fidget Toy/rect_cookie_classic_actual_GL_logo_STLs/rect_cookie_classic_top_actual_GL_logo.stl'], out: 'fidget-top', tris: 40000 },
  { stl: ['Fidget Toy/rect_cookie_classic_actual_GL_logo_STLs/rect_cookie_classic_bottom.stl'], out: 'fidget-bottom', tris: 30000 },
  { stl: ['Fidget Toy/rect_cookie_classic_actual_GL_logo_STLs/rect_cookie_snap_cover_print_2x.stl'], out: 'fidget-cover', tris: 8000 }
];

// ── 3MF ─────────────────────────────────────────────────────────────
function unzip3mf(file) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), '3mf-'));
  execFileSync('unzip', ['-q', '-o', file, '-d', dir]);
  return dir;
}
const num = s => Number(s);
function parseTransform(t) {
  if (!t) return [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
  return t.trim().split(/\s+/).map(num);
}
function mul(a, b) { // apply a then b (3MF row-vector 3x4 matrices)
  const r = new Array(12);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
    r[i * 3 + j] = (i < 3 ? 0 : b[9 + j]);
    for (let k = 0; k < 3; k++) r[i * 3 + j] += a[i * 3 + k] * b[k * 3 + j];
  }
  return r;
}
function readObjects(dir, rel, store, skip) {
  const key = '/' + rel.replace(/\\/g, '/');
  if (skip && skip.test(key)) return;
  const xml = fs.readFileSync(path.join(dir, rel), 'utf8');
  const objRe = /<object\s+id="(\d+)"[^>]*>([\s\S]*?)<\/object>/g;
  let m;
  while ((m = objRe.exec(xml))) {
    const [, id, body] = m;
    const o = { comps: [] };
    if (body.includes('<mesh>')) {
      const v = []; const vr = /<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"/g; let a;
      while ((a = vr.exec(body))) v.push(num(a[1]), num(a[2]), num(a[3]));
      const t = []; const tr = /<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g;
      while ((a = tr.exec(body))) t.push(+a[1], +a[2], +a[3]);
      o.mesh = { v: Float32Array.from(v), t: Uint32Array.from(t) };
    }
    const cr = /<component\s+([^>]*)\/>/g; let c;
    while ((c = cr.exec(body))) {
      const at = Object.fromEntries([...c[1].matchAll(/([\w:]+)="([^"]*)"/g)].map(x => [x[1], x[2]]));
      o.comps.push({ path: at['p:path'] || key, id: at.objectid, transform: parseTransform(at.transform) });
    }
    store.set(`${key}#${id}`, o);
  }
}
function settings(dir) {
  // per top-level object: default extruder + per-part (= component object id) extruder and name
  const f = path.join(dir, 'Metadata/model_settings.config');
  const res = new Map();
  if (!fs.existsSync(f)) return res;
  const xml = fs.readFileSync(f, 'utf8');
  for (const m of xml.matchAll(/<object id="(\d+)">([\s\S]*?)<\/object>/g)) {
    const body = m[2];
    const head = body.split('<part')[0];
    const def = +(head.match(/key="extruder" value="(\d+)"/)?.[1] ?? 1);
    const parts = new Map();
    for (const p of body.matchAll(/<part id="(\d+)"[^>]*>([\s\S]*?)<\/part>/g)) {
      parts.set(p[1], { extruder: +(p[2].match(/key="extruder" value="(\d+)"/)?.[1] ?? def), name: p[2].match(/key="name" value="([^"]*)"/)?.[1] });
    }
    res.set(m[1], { def, parts, name: head.match(/key="name" value="([^"]*)"/)?.[1] });
  }
  return res;
}
function colours(dir) {
  const f = path.join(dir, 'Metadata/project_settings.config');
  try { return JSON.parse(fs.readFileSync(f, 'utf8')).filament_colour ?? []; } catch { return []; }
}
function load3mf(file, skip) {
  const dir = unzip3mf(file);
  const store = new Map();
  readObjects(dir, '3D/3dmodel.model', store, null);
  const objDir = path.join(dir, '3D/Objects');
  if (fs.existsSync(objDir)) for (const f of fs.readdirSync(objDir)) readObjects(dir, '3D/Objects/' + f, store, skip);
  const set = settings(dir), cols = colours(dir);
  const groups = new Map();                                // extruder → triangle soup
  const rootXml = fs.readFileSync(path.join(dir, '3D/3dmodel.model'), 'utf8');
  const items = [...rootXml.matchAll(/<item\s+([^>]*)\/>/g)].map(x => Object.fromEntries([...x[1].matchAll(/([\w:]+)="([^"]*)"/g)].map(y => [y[1], y[2]])));
  const report = [];
  for (const it of items) {
    const top = store.get(`/3D/3dmodel.model#${it.objectid}`); if (!top) continue;
    const s = set.get(it.objectid);
    const itemT = parseTransform(it.transform);
    const walk = (o, T, extruder, label) => {
      if (o.mesh) {
        const soup = groups.get(extruder) ?? []; groups.set(extruder, soup);
        const { v, t } = o.mesh; const out = new Float32Array(t.length * 3);
        for (let i = 0; i < t.length; i++) {
          const x = v[t[i] * 3], y = v[t[i] * 3 + 1], z = v[t[i] * 3 + 2];
          out[i * 3] = x * T[0] + y * T[3] + z * T[6] + T[9];
          out[i * 3 + 1] = x * T[1] + y * T[4] + z * T[7] + T[10];
          out[i * 3 + 2] = x * T[2] + y * T[5] + z * T[8] + T[11];
        }
        soup.push(out);
        report.push(`${label} ext${extruder} tris=${t.length / 3}`);
      }
      for (const c of o.comps) {
        const child = store.get(`${c.path}#${c.id}`); if (!child) continue;     // skipped file
        const ps = s?.parts.get(c.id);
        walk(child, mul(c.transform, T), ps?.extruder ?? extruder, ps?.name ?? label);
      }
    };
    walk(top, itemT, s?.def ?? 1, s?.name ?? it.objectid);
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return { groups, cols, report };
}

// ── STL (binary) ────────────────────────────────────────────────────
function loadStl(files) {
  const groups = new Map([[1, []]]);
  for (const f of files) {
    const b = fs.readFileSync(f); const n = b.readUInt32LE(80); const out = new Float32Array(n * 9);
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) out[i * 9 + k] = b.readFloatLE(84 + i * 50 + 12 + k * 4);
    groups.get(1).push(out);
  }
  return { groups, cols: ['#D7AD67'], report: files.map(f => path.basename(f)) };
}

// ── write GLB ───────────────────────────────────────────────────────
async function write(job, { groups, cols, report }) {
  const doc = new Document(); const buf = doc.createBuffer(); const scene = doc.createScene();
  let total = 0;
  for (const [ext, soups] of [...groups].sort((a, b) => a[0] - b[0])) {
    const len = soups.reduce((n, s) => n + s.length, 0); if (!len) continue;
    const pos = new Float32Array(len); let o = 0; for (const s of soups) { pos.set(s, o); o += s.length; }
    total += len / 9;
    const idx = new Uint32Array(len / 3); for (let i = 0; i < idx.length; i++) idx[i] = i;
    const col = cols[ext - 1] ?? '#cccccc';
    const mat = doc.createMaterial(col).setExtras({ extruder: ext, colour: col });
    const prim = doc.createPrimitive().setMaterial(mat)
      .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(pos).setBuffer(buf))
      .setIndices(doc.createAccessor().setType('SCALAR').setArray(idx).setBuffer(buf));
    const mesh = doc.createMesh('ext' + ext).addPrimitive(prim);
    scene.addChild(doc.createNode('ext' + ext).setMesh(mesh).setExtras({ extruder: ext, colour: col }));
  }
  const ratio = Math.min(1, job.tris / Math.max(1, total));
  await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio, error: .002, lockBorder: false }), dedup(), prune());
  const file = path.join(OUT, job.out + '.glb');
  await new NodeIO().write(file, doc);
  let after = 0; doc.getRoot().listMeshes().forEach(m => m.listPrimitives().forEach(p => { after += p.getIndices().getCount() / 3; }));
  const bb = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  doc.getRoot().listAccessors().filter(a => a.getType() === 'VEC3').forEach(a => { const mn = a.getMin([]), mx = a.getMax([]); for (let k = 0; k < 3; k++) { bb[k] = Math.min(bb[k], mn[k]); bb[3 + k] = Math.max(bb[3 + k], mx[k]); } });
  console.log(`${job.out}: ${total.toFixed(0)} → ${after.toFixed(0)} tris, ${(fs.statSync(file).size / 1024).toFixed(0)} KB, bbox ${bb.map(v => v.toFixed(1)).join(' ')} colours ${[...groups.keys()].map(e => cols[e - 1]).join(',')}`);
  if (process.env.VERBOSE) console.log('  ' + report.join('\n  '));
}

for (const job of JOBS) {
  const data = job.stl ? loadStl(job.stl.map(f => path.join(SRC, f))) : load3mf(path.join(SRC, job.file), job.skip);
  await write(job, data);
}
