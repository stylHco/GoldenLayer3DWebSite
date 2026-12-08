// Signed session cookie for the admin (HMAC-SHA256, no external deps).
export interface Env {
  /** catalogue, STL request records, rate-limit counters */
  PRICES: KVNamespace;
  /** R2 bucket for uploaded photos/videos (media/…) and customer 3D files (stl/…). Optional until set up. */
  MEDIA?: R2Bucket;
  ADMIN_PASSWORD: string;
  SESSION_SECRET?: string;
  ASSETS: Fetcher;
}

const COOKIE = 'gl_admin';
const enc = new TextEncoder();
const secretOf = (env: Env) => env.SESSION_SECRET || env.ADMIN_PASSWORD;

async function hmac(secret: string, data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(data));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** constant-time string compare */
export function safeEqual(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i % x.length] ?? 0) ^ (y[i % y.length] ?? 0);
  return diff === 0;
}

export async function makeSession(env: Env, days = 7) {
  const exp = String(Date.now() + days * 864e5);
  const value = `${exp}.${await hmac(secretOf(env), exp)}`;
  return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${days * 86400}`;
}
export const clearSession = () => `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export async function isAdmin(request: Request, env: Env) {
  if (!env.ADMIN_PASSWORD) return false;
  const m = (request.headers.get('cookie') || '').match(new RegExp(`${COOKIE}=([^;]+)`));
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(secretOf(env), exp));
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
