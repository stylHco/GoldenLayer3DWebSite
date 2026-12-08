import { $, $$, esc, money, api, toast } from './ui';
import { store } from './state';

type Status = 'new' | 'quoted' | 'printing' | 'done';
type Via = 'instagram' | 'whatsapp' | 'email';
interface Summary { id: string; file: string; name: string; status: Status; at: string; via: Via; qty: number; price?: number }
interface Full { id: string; at: string; file: { key: string; name: string; size: number }; name: string; via: Via; contact: string; colour: string; qty: number; note: string; lang: 'en' | 'el' | 'ru'; status: Status; price?: number }

const LABEL: Record<Status, string> = { new: 'New', quoted: 'Quoted', printing: 'Printing', done: 'Done' };
let tab: Status = 'new';
let open = '';
let items: Summary[] = [];
const details = new Map<string, Full>();

export async function refreshStlCount() {
  try {
    items = (await api<{ requests: Summary[] }>('/api/stl')).requests;
    store.stlNew = items.filter(r => r.status === 'new').length;
  } catch { store.stlNew = 0; }
  const badge = $('#stlBadge');
  badge.textContent = String(store.stlNew); badge.hidden = !store.stlNew;
}

const ago = (iso: string) => {
  const m = (Date.now() - Date.parse(iso)) / 6e4;
  return m < 60 ? `${Math.max(1, Math.round(m))} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 2880 ? 'yesterday' : new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

export async function renderStl(main: HTMLElement) {
  main.innerHTML = '<h1 class="a-title">STL requests</h1><p class="a-empty">Loading…</p>';
  await refreshStlCount();
  draw(main);
}

function draw(main: HTMLElement) {
  const list = items.filter(r => r.status === tab);
  main.innerHTML = `
    <h1 class="a-title">STL requests</h1>
    <div class="a-chips">${(Object.keys(LABEL) as Status[]).map(s => `<button data-tab="${s}" aria-pressed="${s === tab}">${LABEL[s]} · ${items.filter(r => r.status === s).length}</button>`).join('')}</div>
    <div class="a-reqs">${list.map(r => `
      <article class="a-req ${r.id === open ? 'open' : ''}" data-id="${esc(r.id)}">
        <button class="a-req-head" aria-expanded="${r.id === open}">
          <span class="a-thumb cube">◆</span>
          <span class="a-row-main"><span><b>${esc(r.file)}</b><span>${esc(r.name || 'No name')} · ${ago(r.at)}${r.price !== undefined ? ` · ${money(r.price)}` : ''}</span></span></span>
          <span class="a-pill s-${r.status}">${LABEL[r.status]}</span>
        </button>
        <div class="a-req-body">${r.id === open ? '<p class="a-help">Loading…</p>' : ''}</div>
      </article>`).join('') || '<p class="a-empty">Nothing here right now.</p>'}</div>`;
  $$<HTMLButtonElement>('[data-tab]', main).forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab as Status; open = ''; draw(main); }));
  $$<HTMLButtonElement>('.a-req-head', main).forEach(b => b.addEventListener('click', () => {
    const id = b.closest<HTMLElement>('.a-req')!.dataset.id!;
    open = open === id ? '' : id; draw(main);
  }));
  if (open && list.some(r => r.id === open)) fillDetails(main, open);
}

async function fillDetails(main: HTMLElement, id: string) {
  let r = details.get(id);
  if (!r) {
    try { r = await api<Full>(`/api/stl/${id}`); details.set(id, r); } catch (e) { toast((e as Error).message); return; }
  }
  const body = $(`.a-req[data-id="${CSS.escape(id)}"] .a-req-body`, main);
  if (!body) return;
  const kb = r.file.size > 1e6 ? `${(r.file.size / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(r.file.size / 1e3))} KB`;
  const isStl = /\.stl$/i.test(r.file.name);
  body.innerHTML = `
    <div class="a-3dbox" id="v3d">${isStl ? '<button class="a-btn ghost" id="open3d">Open 3D view</button>' : '<span class="a-help">No 3D preview for .3mf/.obj — download it to check.</span>'}</div>
    <div class="a-facts">
      <span>Colour<b>${esc(r.colour || '—')}</b></span><span>Quantity<b>${r.qty}</b></span><span>Reply on<b>${esc(viaName(r.via))}</b></span>
    </div>
    <p class="a-contact">${esc(r.name || 'Customer')} · <a href="${esc(contactHref(r))}" target="_blank" rel="noopener">${esc(r.contact)}</a> · ${langName(r.lang)}</p>
    ${r.note ? `<p class="a-note">“${esc(r.note)}”</p>` : ''}
    <div class="a-two">
      <a class="a-btn ghost" href="/api/stl/${encodeURIComponent(r.id)}/file" download>Download · ${kb}</a>
      <button class="a-btn ghost" id="copyContact">Copy contact</button>
    </div>
    <div class="a-quote">
      <span class="a-price big"><span>${esc(store.cat.currency)}</span><input id="qPrice" inputmode="decimal" value="${r.price ?? ''}" aria-label="Price for this print" placeholder="0" /></span>
      <button class="a-btn gold grow" id="qSend">${r.status === 'new' ? 'Send price' : 'Send updated price'} on ${esc(viaName(r.via))}</button>
    </div>
    <span class="a-help">Opens ${esc(viaName(r.via))} with the message written in the customer's language${r.via === 'instagram' ? ' (copied — paste it in the chat)' : ''}.</span>
    <div class="a-seg four" aria-label="Status">${(Object.keys(LABEL) as Status[]).map(s => `<button data-status="${s}" aria-pressed="${r!.status === s}">${LABEL[s]}</button>`).join('')}</div>
    <button class="a-link danger" id="reqDel">Delete request and file</button>`;

  $('#open3d', body)?.addEventListener('click', () => show3d(r!));
  $('#copyContact', body).addEventListener('click', () => { navigator.clipboard?.writeText(r!.contact); toast('Copied'); });
  $('#qSend', body).addEventListener('click', async () => {
    const n = Number($<HTMLInputElement>('#qPrice', body).value.replace(',', '.'));
    if (!isFinite(n) || n <= 0) { toast('Type the price first'); $('#qPrice', body).focus(); return; }
    const text = quoteText(r!, n);
    if (r!.via === 'instagram') { await navigator.clipboard?.writeText(text).catch(() => { /* */ }); window.open(`https://ig.me/m/${encodeURIComponent(r!.contact.replace(/^@/, '').trim())}`, '_blank', 'noopener'); }
    else if (r!.via === 'whatsapp') window.open(`https://wa.me/${r!.contact.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    else location.href = `mailto:${r!.contact}?subject=${encodeURIComponent(subject(r!))}&body=${encodeURIComponent(text)}`;
    await patch(main, r!, { status: r!.status === 'new' ? 'quoted' : r!.status, price: n });
    toast(r!.via === 'instagram' ? 'Message copied — paste it in the Instagram chat' : 'Price sent ✓');
  });
  $$<HTMLButtonElement>('[data-status]', body).forEach(b => b.addEventListener('click', () => patch(main, r!, { status: b.dataset.status as Status })));
  $('#reqDel', body).addEventListener('click', async () => {
    if (!confirm(`Delete the request and ${r!.file.name}? This can't be undone.`)) return;
    await api(`/api/stl/${r!.id}`, { method: 'DELETE' });
    details.delete(r!.id); open = ''; await refreshStlCount(); draw(main); toast('Deleted');
  });
}

async function patch(main: HTMLElement, r: Full, change: { status?: Status; price?: number }) {
  try {
    const res = await api<{ request: Full }>(`/api/stl/${r.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(change) });
    details.set(r.id, res.request);
    await refreshStlCount();
    if (change.status && change.status !== tab && !change.price) toast(`Moved to ${LABEL[change.status]}`);
    draw(main);
  } catch (e) { toast((e as Error).message); }
}

async function show3d(r: Full) {
  const box = $('#v3d');
  box.innerHTML = '<canvas aria-label="3D view of the customer file"></canvas><span class="a-help in">Loading…</span>';
  try {
    const [{ makeViewer }, res] = await Promise.all([import('./stl-viewer'), fetch(`/api/stl/${encodeURIComponent(r.id)}/file?view=1`)]);
    const file = new File([await res.blob()], r.file.name);
    const info = await makeViewer($('canvas', box) as HTMLCanvasElement, file);
    $('.a-help', box).textContent = `${info.x.toFixed(0)} × ${info.y.toFixed(0)} × ${info.z.toFixed(0)} mm · ${info.volume.toFixed(1)} cm³ · drag to turn`;
  } catch { box.innerHTML = '<span class="a-help">Could not open this file in 3D — download it instead.</span>'; }
}

const viaName = (v: Via) => ({ instagram: 'Instagram', whatsapp: 'WhatsApp', email: 'e-mail' }[v]);
const langName = (l: string) => ({ en: 'English', el: 'Greek', ru: 'Russian' }[l] ?? l);
const contactHref = (r: Full) => r.via === 'instagram' ? `https://www.instagram.com/${encodeURIComponent(r.contact.replace(/^@/, ''))}/`
  : r.via === 'whatsapp' ? `https://wa.me/${r.contact.replace(/\D/g, '')}` : `mailto:${r.contact}`;
const subject = (r: Full) => ({ en: 'Your 3D print price', el: 'Η τιμή για την 3D εκτύπωσή σας', ru: 'Цена вашей 3D-печати' }[r.lang] ?? 'Your 3D print price');

/** the price message, in the language the customer used on the site */
function quoteText(r: Full, price: number) {
  const p = money(price, store.cat.currency), who = r.name ? ` ${r.name}` : '';
  const colour = r.colour && r.colour !== 'Any' ? r.colour.toLowerCase() : '';
  switch (r.lang) {
    case 'el': return `Γεια σας${who}! Ευχαριστούμε που στείλατε το ${r.file.name} στη GoldenLayer. Η εκτύπωση (${r.qty} τεμ.${colour ? `, ${colour}` : ''}) κοστίζει ${p}. Απαντήστε εδώ για επιβεβαίωση και ξεκινάμε την εκτύπωση 🙂`;
    case 'ru': return `Здравствуйте${who}! Спасибо, что прислали ${r.file.name} в GoldenLayer. Печать (${r.qty} шт.${colour ? `, ${colour}` : ''}) стоит ${p}. Ответьте здесь, чтобы подтвердить, и мы начнём печать 🙂`;
    default: return `Hello${who}! Thanks for sending ${r.file.name} to GoldenLayer. Printing it (${r.qty} pc${r.qty > 1 ? 's' : ''}${colour ? `, ${colour}` : ''}) costs ${p}. Reply here to confirm and we'll start printing 🙂`;
  }
}
