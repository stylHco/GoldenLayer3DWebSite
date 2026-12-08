import { type Env, json, isAdmin } from '../../../_lib/auth';
import { type StlRequest, recordKey, validId } from '../../../_lib/stl';

// GET /api/stl/:id/file (admin) → the customer's 3D file. ?view=1 for the in-browser 3D preview, otherwise a download.
export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  if (!env.MEDIA || !validId(params.id)) return json({ error: 'Not found' }, 404);
  const rec = await env.PRICES.get<StlRequest>(recordKey(params.id), { type: 'json' });
  const obj = rec && await env.MEDIA.get(rec.file.key);
  if (!rec || !obj) return json({ error: 'Not found' }, 404);
  const view = new URL(request.url).searchParams.has('view');
  return new Response(obj.body, {
    headers: {
      'content-type': 'application/octet-stream',
      'content-length': String(obj.size),
      'content-disposition': `${view ? 'inline' : 'attachment'}; filename="${rec.file.name}"`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff'
    }
  });
};
