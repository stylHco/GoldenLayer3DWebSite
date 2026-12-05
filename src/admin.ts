import { type PriceList, type Product, type Variant, CATEGORIES, MODELS, ICONS, migrate, guessCategory } from './pricing';
import { toast } from './ui/toast';

const $ = <T extends HTMLElement = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as T;
const esc = (s: string) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const LANGS = ['en', 'el', 'ru'] as const;
const ICON_CHOICES = Object.keys(ICONS);
let data: PriceList;
let dirty = false;

async function boot() {
  const r = await fetch('/api/login').then(r => r.json()).catch(() => ({ admin: false }));
  if (r.admin) openEditor(); else $('#login').hidden = false;
}

$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const btn = $<HTMLButtonElement>('#loginForm .btn'); btn.disabled = true; $('#loginErr').textContent = '';
  const res = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $<HTMLInputElement>('#pw').value }) }).catch(() => null);
  btn.disabled = false;
  if (res?.ok) { openEditor(); return; }
  const card = $('.login-card'); card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
  $('#loginErr').textContent = res?.status === 401 ? 'Wrong password' : 'Could not reach the server (are the Cloudflare Functions running?)';
});

async function openEditor() {
  $('#login').hidden = true; $('#editor').hidden = false;
  const [live, defaults] = await Promise.all([fetch('/api/prices', { cache: 'no-store' }).then(r => r.json()), fetch(`${import.meta.env.BASE_URL}prices.default.json`).then(r => r.json())]);
  data = migrate(live, defaults);
  if (live.version !== data.version) { dirty = true; toast('Upgraded to the new catalogue (categories) — press Save to publish it', 5000); }
  render();
}

function render() {
  const s = data.settings;
  document.querySelectorAll<HTMLInputElement>('[data-s]').forEach(i => {
    const k = i.dataset.s!;
    i.value = k === 'currency' ? data.currency : (s as unknown as Record<string, string>)[k] ?? '';
    i.oninput = () => { if (k === 'currency') data.currency = i.value; else (s as unknown as Record<string, string>)[k] = i.value.trim(); dirty = true; };
  });
  $('#savedAt').textContent = data.updatedAt ? `Last saved ${new Date(data.updatedAt).toLocaleString()}` : 'Showing defaults (never saved)';
  const host = $('#products');
  host.innerHTML = data.products.map((p, pi) => `
    <section class="card glass" data-p="${pi}">
      <div class="prod-head">
        <h3>${esc(p.name.en)}</h3>
        <div class="admin-actions">
          <label>Icon<select data-f="icon">${ICON_CHOICES.map(i => `<option ${i === p.icon ? 'selected' : ''}>${i}</option>`).join('')}</select></label>
          <label>Category<select data-f="category">${CATEGORIES.map(c => `<option ${c === (p.category ?? guessCategory(p)) ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
          <label>3D model<select data-f="model">${MODELS.map(m => `<option ${m === p.model ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
          <label>Customer adds<select data-f="custom">${['none', 'text', 'photo', 'file'].map(c => `<option value="${c}" ${c === p.custom ? 'selected' : ''}>${c === 'none' ? 'nothing' : c === 'file' ? 'STL file' : c}</option>`).join('')}</select></label>
          <button class="del mini" data-del-p title="Delete product">Delete</button>
        </div>
      </div>
      <div class="grid3">${LANGS.map(l => `<label>Name · ${l}<input data-f="name.${l}" value="${esc(p.name[l])}" /></label>`).join('')}</div>
      <details><summary>Description (EN / ΕΛ / RU)</summary><div class="grid3">${LANGS.map(l => `<label>${l}<input data-f="desc.${l}" value="${esc(p.desc[l])}" /></label>`).join('')}</div></details>
      ${p.variants.map((v, vi) => `
        <div class="variant-row" data-v="${vi}">
          ${LANGS.map(l => `<label>Option · ${l}<input data-vf="label.${l}" value="${esc(v.label[l])}" /></label>`).join('')}
          <label class="price">Price<input data-vf="price" type="number" min="0" step="0.5" value="${v.price}" /></label>
          <label class="switch"><input type="checkbox" data-vf="visible" ${v.visible ? 'checked' : ''} /> Visible</label>
          <button class="del" data-del-v title="Delete option">✕</button>
        </div>`).join('')}
      <button class="btn ghost mini" data-add-v>+ Add option / size</button>
    </section>`).join('');

  host.querySelectorAll<HTMLElement>('[data-p]').forEach(card => {
    const p = data.products[Number(card.dataset.p)];
    card.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-f]').forEach(inp => inp.addEventListener('input', () => {
      const [k, l] = inp.dataset.f!.split('.');
      if (l) (p[k as 'name' | 'desc'])[l as 'en'] = inp.value; else (p as unknown as Record<string, string>)[k] = inp.value;
      if (inp.dataset.f === 'name.en') card.querySelector('h3')!.textContent = inp.value;
      dirty = true;
    }));
    card.querySelectorAll<HTMLElement>('[data-v]').forEach(row => {
      const v = p.variants[Number(row.dataset.v)];
      row.querySelectorAll<HTMLInputElement>('[data-vf]').forEach(inp => inp.addEventListener('input', () => {
        const [k, l] = inp.dataset.vf!.split('.');
        if (k === 'price') v.price = Math.max(0, Number(inp.value) || 0);
        else if (k === 'visible') v.visible = inp.checked;
        else v.label[l as 'en'] = inp.value;
        dirty = true;
      }));
      row.querySelector('[data-del-v]')!.addEventListener('click', () => {
        if (p.variants.length === 1) { toast('A product needs at least one option'); return; }
        p.variants.splice(Number(row.dataset.v), 1); dirty = true; render();
      });
    });
    card.querySelector('[data-add-v]')!.addEventListener('click', () => {
      p.variants.push(newVariant(p)); dirty = true; render();
    });
    card.querySelector('[data-del-p]')!.addEventListener('click', () => {
      if (!confirm(`Delete “${p.name.en}”? (It disappears from the site after you save.)`)) return;
      data.products.splice(Number(card.dataset.p), 1); dirty = true; render();
    });
  });
}

function newVariant(p: Product): Variant {
  let n = p.variants.length + 1;
  while (p.variants.some(v => v.id === `option-${n}`)) n++;
  return { id: `option-${n}`, label: { en: 'New option', el: 'Νέα επιλογή', ru: 'Новый вариант' }, price: 0, visible: true };
}

$('#addProduct').addEventListener('click', () => {
  let n = data.products.length + 1;
  while (data.products.some(p => p.id === `product-${n}`)) n++;
  data.products.push({ id: `product-${n}`, icon: 'keychain', custom: 'none', category: 'keychains', model: 'kc-tag', name: { en: 'New product', el: 'Νέο προϊόν', ru: 'Новый товар' }, desc: { en: '', el: '', ru: '' }, variants: [] });
  data.products[data.products.length - 1].variants.push(newVariant(data.products[data.products.length - 1]));
  dirty = true; render();
  scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
});

$('#saveBtn').addEventListener('click', async () => {
  const btn = $('#saveBtn'); btn.classList.add('saving'); btn.textContent = 'Saving…';
  const res = await fetch('/api/prices', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null);
  btn.classList.remove('saving');
  if (res?.ok) {
    const r = await res.json(); data.updatedAt = r.updatedAt; dirty = false;
    btn.textContent = 'Saved ✓'; btn.classList.add('saved-ok');
    $('#savedAt').textContent = `Last saved ${new Date(r.updatedAt).toLocaleString()}`;
    setTimeout(() => { btn.textContent = 'Save changes'; btn.classList.remove('saved-ok'); }, 1600);
    toast('Prices are live on the website');
  } else {
    btn.textContent = 'Save changes';
    const err = res ? (await res.json().catch(() => ({}))).error : 'network error';
    toast(res?.status === 401 ? 'Session expired — log in again' : `Not saved: ${err}`, 4000);
    if (res?.status === 401) location.reload();
  }
});

$('#resetBtn').addEventListener('click', async () => {
  if (!confirm('Load the default prices into the editor? Nothing changes on the site until you press Save.')) return;
  const d = await fetch(`${import.meta.env.BASE_URL}prices.default.json`).then(r => r.json());
  data = { ...d, updatedAt: data.updatedAt }; dirty = true; render();
});

$('#logoutBtn').addEventListener('click', async () => { await fetch('/api/login', { method: 'DELETE' }); location.reload(); });
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

boot();
