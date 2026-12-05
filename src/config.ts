// ─── Studio settings ────────────────────────────────────────────────
// Brand + contact details. Instagram / e-mail / WhatsApp can also be
// changed live from /admin → Settings (they are stored with the prices).
export const BRAND = {
  name: 'GoldenLayer',
  short: 'GL',
  tagline: 'Designed in layers. Made to last.',
  logo: `${import.meta.env.BASE_URL}brand/logo-mark.png`,
  logoSmall: `${import.meta.env.BASE_URL}brand/logo-mark-small.png`
};

export interface Settings { instagram: string; email: string; whatsapp: string }

export function instagramUrl(handle: string) {
  const clean = handle.replace(/^@/, '').trim();
  return clean && !clean.startsWith('YOUR_') ? `https://www.instagram.com/${encodeURIComponent(clean)}/` : 'https://www.instagram.com/';
}
export function instagramLabel(handle: string) {
  const clean = handle.replace(/^@/, '').trim();
  return clean && !clean.startsWith('YOUR_') ? '@' + clean : 'Instagram';
}
