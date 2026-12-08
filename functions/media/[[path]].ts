import type { Env } from '../_lib/auth';

// GET /media/<file> → an uploaded photo/video/model from R2 (public, cached for a year — every upload gets a new name).
// Supports Range requests so videos can be scrubbed on phones.
export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  const path = ([] as string[]).concat(params.path ?? []).join('/');
  if (!env.MEDIA || !path || path.includes('..') || !/^[\w\-./]+$/.test(path)) return new Response('Not found', { status: 404 });
  const key = `media/${path}`;
  const range = request.headers.has('range');
  const obj = await env.MEDIA.get(key, range ? { range: request.headers } : undefined);
  if (!obj) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.set('accept-ranges', 'bytes');
  headers.set('x-content-type-options', 'nosniff');
  if (!headers.has('cache-control')) headers.set('cache-control', 'public, max-age=31536000, immutable');
  if (!('body' in obj)) return new Response(null, { status: 304, headers });
  const r = obj.range as { offset?: number; length?: number } | undefined;
  if (range && r && r.offset !== undefined) {
    const length = r.length ?? obj.size - r.offset;
    headers.set('content-range', `bytes ${r.offset}-${r.offset + length - 1}/${obj.size}`);
    headers.set('content-length', String(length));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set('content-length', String(obj.size));
  return new Response(obj.body, { headers });
};
