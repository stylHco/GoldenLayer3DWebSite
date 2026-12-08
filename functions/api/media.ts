import { type Env, json, isAdmin } from '../_lib/auth';
import { safeName } from '../_lib/store';

// Photos, videos and 3D models for products/categories, stored in R2 under media/…
// POST   /api/media   (admin) body = the file, headers: content-type, x-file-name → { src: "/media/…" }
// DELETE /api/media?src=/media/…  (admin)

const TYPES: Record<string, { kind: 'image' | 'video' | 'model'; max: number }> = {
  'image/jpeg': { kind: 'image', max: 15e6 }, 'image/png': { kind: 'image', max: 15e6 }, 'image/webp': { kind: 'image', max: 15e6 },
  'image/avif': { kind: 'image', max: 15e6 }, 'image/gif': { kind: 'image', max: 15e6 },
  'video/mp4': { kind: 'video', max: 95e6 }, 'video/webm': { kind: 'video', max: 95e6 }, 'video/quicktime': { kind: 'video', max: 95e6 },
  'model/gltf-binary': { kind: 'model', max: 40e6 }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  if (!env.MEDIA) return json({ error: 'File storage (R2 bucket "MEDIA") is not set up yet — see README.' }, 503);
  const name = safeName(decodeURIComponent(request.headers.get('x-file-name') || 'upload'));
  let type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (name.toLowerCase().endsWith('.glb')) type = 'model/gltf-binary';   // browsers send .glb as octet-stream
  const rule = TYPES[type];
  if (!rule) return json({ error: 'Use JPG, PNG, WebP, AVIF, GIF, MP4, WebM, MOV or GLB' }, 415);
  const size = Number(request.headers.get('content-length'));
  if (!size || size > rule.max) return json({ error: `Too big — max ${Math.round(rule.max / 1e6)} MB for this type` }, 413);
  if (!request.body) return json({ error: 'Empty file' }, 400);
  const rand = crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  const key = `media/${Date.now().toString(36)}-${rand}-${name}`;
  await env.MEDIA.put(key, request.body, { httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' } });
  return json({ ok: true, src: `/${key}`, type: rule.kind });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  if (!env.MEDIA) return json({ error: 'File storage is not set up' }, 503);
  const src = new URL(request.url).searchParams.get('src') || '';
  if (!/^\/media\/[\w\-.]+$/.test(src) || src.includes('..')) return json({ error: 'Bad src' }, 400);
  await env.MEDIA.delete(src.slice(1));
  return json({ ok: true });
};
