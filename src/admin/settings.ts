import { $$, esc } from './ui';
import { store, changed } from './state';

/** contact details used by the site (footer, checkout, Instagram links) */
export function renderSettings(main: HTMLElement) {
  const s = store.cat.settings;
  main.innerHTML = `
    <div class="a-head"><a class="a-back" href="#/" aria-label="Back">‹</a><h1 class="a-title sm">Contact &amp; settings</h1></div>
    <p class="a-help">Used in the footer, the checkout and the “send for a price” page.</p>
    <section class="a-field"><label>Instagram name<input data-s="instagram" value="${esc(s.instagram.startsWith('YOUR_') ? '' : s.instagram)}" placeholder="goldenlayer.cy" autocapitalize="off" maxlength="60" /></label></section>
    <section class="a-field"><label>E-mail for orders<input data-s="email" type="email" value="${esc(s.email)}" maxlength="120" /></label></section>
    <section class="a-field"><label>WhatsApp number (optional)<input data-s="whatsapp" type="tel" value="${esc(s.whatsapp)}" placeholder="+357 99 123456" maxlength="30" /></label>
      <span class="a-help">Leave empty to hide WhatsApp on the site.</span></section>
    <section class="a-field"><label>Currency symbol<input data-s="currency" value="${esc(store.cat.currency)}" maxlength="4" /></label></section>
    <p class="a-help">Last saved: ${store.cat.updatedAt ? new Date(store.cat.updatedAt).toLocaleString('en-GB') : 'never (using the starting catalogue)'}</p>`;
  $$<HTMLInputElement>('[data-s]', main).forEach(i => i.addEventListener('input', () => {
    const k = i.dataset.s!, v = i.value.trim();
    if (k === 'currency') store.cat.currency = v || '€';
    else (store.cat.settings as unknown as Record<string, string>)[k] = k === 'instagram' ? v.replace(/^@/, '') : v;
    changed();
  }));
}
