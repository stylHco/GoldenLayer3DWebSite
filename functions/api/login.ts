import { type Env, json, makeSession, clearSession, safeEqual, isAdmin } from '../_lib/auth';

// POST /api/login {password} → session cookie · DELETE → logout · GET → am I logged in?
export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.ADMIN_PASSWORD) return json({ error: 'ADMIN_PASSWORD is not configured' }, 500);
  let password = '';
  try { password = String(((await request.json()) as { password?: string }).password ?? ''); } catch { /* bad body */ }
  if (!safeEqual(password, env.ADMIN_PASSWORD)) {
    await new Promise(r => setTimeout(r, 900));          // slow down guessing
    return json({ error: 'Wrong password' }, 401);
  }
  return json({ ok: true }, 200, { 'set-cookie': await makeSession(env) });
};
export const onRequestDelete: PagesFunction<Env> = async () => json({ ok: true }, 200, { 'set-cookie': clearSession() });
export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => json({ admin: await isAdmin(request, env) });
