import { type Env, json, isAdmin } from '../../_lib/auth';
import { newestFirstId, rateLimited, safeName } from '../../_lib/store';
import { type StlRequest, type ReplyVia, recordKey, summary } from '../../_lib/stl';

const MAX_FILE = 50e6;          // a whole request is read into memory, so keep well under the 128 MB Worker limit
const EXT = /\.(stl|3mf|obj)$/i;
const VIA: ReplyVia[] = ['instagram', 'whatsapp', 'email'];
/** the reply address must look like what it claims to be (it ends up in links in the admin) */
const CONTACT_OK: Record<ReplyVia, (c: string) => boolean> = {
  instagram: c => /^@?[A-Za-z0-9._]{1,30}$/.test(c),
  whatsapp: c => /^\+?[0-9 ()\-]{8,20}$/.test(c),
  email: c => /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(c)
};

// POST /api/stl (anyone) multipart form: file, name, via, contact, colour, qty, note, lang
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.MEDIA) return json({ error: 'Uploads are not available yet. Please send your file on Instagram or by e-mail.' }, 503);
  const len = Number(request.headers.get('content-length'));
  if (len > MAX_FILE + 1e5) return json({ error: 'The file is too big (max 50 MB).' }, 413);
  if (!request.headers.get('content-type')?.includes('multipart/form-data')) return json({ error: 'Form expected' }, 415);
  if (await rateLimited(env, request, 'stl', 6)) return json({ error: 'Too many uploads — please try again in an hour.' }, 429);

  let form: FormData;
  try { form = await request.formData(); } catch { return json({ error: 'Could not read the upload' }, 400); }
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return json({ error: 'Please choose a file' }, 400);
  if (!EXT.test(file.name)) return json({ error: 'Use an .STL, .3MF or .OBJ file' }, 415);
  if (file.size > MAX_FILE) return json({ error: 'The file is too big (max 50 MB).' }, 413);

  const field = (k: string, max: number) => String(form.get(k) ?? '').trim().slice(0, max);
  const via = field('via', 12) as ReplyVia;
  const contact = field('contact', 120);
  if (!VIA.includes(via) || !CONTACT_OK[via](contact)) return json({ error: 'Tell us where to send the price' }, 400);
  const qty = Math.min(50, Math.max(1, Math.round(Number(form.get('qty')) || 1)));

  const id = newestFirstId();
  const name = safeName(file.name);
  const key = `stl/${id}/${name}`;
  await env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: 'application/octet-stream' }, customMetadata: { original: file.name.slice(0, 200) } });

  const rec: StlRequest = {
    id, at: new Date().toISOString(), file: { key, name, size: file.size },
    name: field('name', 60), via, contact, colour: field('colour', 30), qty, note: field('note', 600),
    lang: ['en', 'el', 'ru'].includes(field('lang', 2)) ? field('lang', 2) : 'en', status: 'new'
  };
  await env.PRICES.put(recordKey(id), JSON.stringify(rec), { metadata: summary(rec) });
  return json({ ok: true, id });
};

// GET /api/stl (admin) → newest first: [{ id, file, name, status, at, via, qty, price }]
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!(await isAdmin(request, env))) return json({ error: 'Not logged in' }, 401);
  const out: unknown[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.PRICES.list<ReturnType<typeof summary>>({ prefix: 'stl:', cursor, limit: 1000 });
    for (const k of page.keys) {
      const m = k.metadata;
      if (m) out.push({ id: k.name.slice(4), file: m.f, name: m.n, status: m.s, at: m.at, via: m.v, qty: m.q, price: m.p });
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor && out.length < 500);
  return json({ requests: out });
};
