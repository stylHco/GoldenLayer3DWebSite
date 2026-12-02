import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { t, getLang, onLang } from '../i18n';
import { type PriceList, money, loc, ICONS } from '../pricing';
import { addToCart, esc } from './cart';
import { toast } from './toast';
import { Sound } from './sound';

/** Price cards built from the live price list (KV). Prices count up on reveal. */
export function initPriceGrid(list: PriceList) {
  const grid = document.getElementById('priceGrid')!;
  const chosen: Record<string, string> = {};
  const typed: Record<string, string> = {};

  function render(animate: boolean) {
    const lang = getLang(), cur = list.currency;
    grid.innerHTML = list.products.filter(p => p.variants.some(v => v.visible)).map(p => {
      const vis = p.variants.filter(v => v.visible);
      chosen[p.id] ??= vis[0].id;
      const from = Math.min(...vis.map(v => v.price));
      return `<article class="price-card" data-id="${p.id}">
        <div class="pc-icon">${ICONS[p.icon] ?? ''}</div>
        <h3>${esc(loc(p.name, lang))}</h3>
        <p>${esc(loc(p.desc, lang))}</p>
        <div class="pc-variants">${vis.map(v => `<button class="pc-variant ${v.id === chosen[p.id] ? 'on' : ''}" data-v="${v.id}"><span>${esc(loc(v.label, lang))}</span><b class="count-price" data-to="${v.price}">${money(animate ? 0 : v.price, cur)}</b></button>`).join('')}</div>
        ${p.custom === 'text' ? `<label class="pc-custom"><input placeholder="${t('pr.textPh')}" maxlength="12" value="${esc(typed[p.id] ?? '')}" aria-label="${t('pr.text_custom')}" /></label>` : ''}
        ${p.custom === 'photo' ? `<span class="pc-note">📷 ${t('pr.photo')}</span>` : ''}
        <button class="btn gold pc-add"><span>${t('cart.add')}</span> · <span class="mono">${t('pr.from')} ${money(from, cur)}</span></button>
      </article>`;
    }).join('');

    grid.querySelectorAll<HTMLElement>('.price-card').forEach(card => {
      const id = card.dataset.id!;
      card.querySelectorAll<HTMLButtonElement>('.pc-variant').forEach(b => b.addEventListener('click', () => {
        chosen[id] = b.dataset.v!; Sound.tick();
        card.querySelectorAll('.pc-variant').forEach(x => x.classList.toggle('on', x === b));
        gsap.fromTo(b, { scale: .96 }, { scale: 1, duration: .4, ease: 'back.out(3)' });
      }));
      const input = card.querySelector<HTMLInputElement>('input');
      input?.addEventListener('input', () => { typed[id] = input.value; });
      card.querySelector<HTMLButtonElement>('.pc-add')!.addEventListener('click', e => {
        const p = list.products.find(x => x.id === id)!;
        if (p.custom === 'text' && !input?.value.trim()) { toast(t('cart.needText')); input?.focus(); gsap.fromTo(input!, { x: -8 }, { x: 0, duration: .5, ease: 'elastic.out(1, .3)' }); return; }
        addToCart(id, chosen[id], input?.value ?? '', e.currentTarget as HTMLElement);
      });
      // light follows the pointer + soft 3D tilt
      card.addEventListener('pointermove', e => {
        const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.setProperty('--mx', `${x * 100}%`); card.style.setProperty('--my', `${y * 100}%`);
        gsap.to(card, { rotateY: (x - .5) * 8, rotateX: -(y - .5) * 8, transformPerspective: 900, duration: .4 });
      });
      card.addEventListener('pointerleave', () => gsap.to(card, { rotateX: 0, rotateY: 0, duration: .8, ease: 'elastic.out(1, .5)' }));
    });

    if (animate) {
      gsap.from(grid.querySelectorAll('.price-card'), {
        y: 90, opacity: 0, rotateX: -18, transformPerspective: 900, duration: 1.1, stagger: .09, ease: 'expo.out',
        scrollTrigger: { trigger: grid, start: 'top 82%', once: true },
        onStart() { countUp(); }
      });
    }
  }
  function countUp() {
    grid.querySelectorAll<HTMLElement>('.count-price').forEach((el, i) => {
      const o = { v: 0 }, to = Number(el.dataset.to);
      gsap.to(o, { v: to, duration: 1.4, delay: .3 + i * .05, ease: 'power3.out', onUpdate: () => { el.textContent = money(Math.round(o.v * 100) / 100, list.currency); }, onComplete: () => { el.textContent = money(to, list.currency); } });
    });
  }
  render(true);
  onLang(() => { render(false); ScrollTrigger.refresh(); });

  // prices shown inside the scroll chapters
  document.querySelectorAll<HTMLElement>('.price-of').forEach(el => {
    const p = list.products.find(x => x.id === el.dataset.product);
    const v = p?.variants.find(x => x.id === el.dataset.variant && x.visible) ?? p?.variants.find(x => x.visible);
    if (v) el.textContent = money(v.price, list.currency); else el.closest('.add-btn')?.remove();
  });
}
