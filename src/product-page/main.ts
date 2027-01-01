// Script for the static product pages (/products/<id>/): add to cart, and the 3D jar.
// The cart lives in localStorage under the same key the shop uses, so the shop's cart picks it up.

type CartItem = { id: string; productId: string; quantityKey: string; count: number };
const cartKey = 'naqaa-cart';

function readCart(): CartItem[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(cartKey) ?? '[]');
    return Array.isArray(saved) ? saved as CartItem[] : [];
  } catch {
    return [];
  }
}

function setupCart() {
  const form = document.querySelector<HTMLFormElement>('[data-add-to-cart]');
  if (!form) return;
  const productId = form.dataset.product!;
  const radios = Array.from(form.querySelectorAll<HTMLInputElement>('input[name="size"]'));
  const url = new URL(location.href);
  const selected = radios.find(input => input.value === url.searchParams.get('size'));
  if (selected) selected.checked = true;
  const updateLink = () => {
    const active = radios.find(input => input.checked);
    if (!active || radios.length < 2) return;
    const link = new URL(location.href);
    link.searchParams.set('size', active.value);
    const share = document.querySelector<HTMLElement>('[data-share]');
    if (share) share.dataset.url = link.origin + link.pathname + link.search;
    return link;
  };
  updateLink();
  form.addEventListener('change', () => {
    const link = updateLink();
    if (link) history.replaceState(history.state, '', link);
  });
  const status = form.querySelector<HTMLElement>('[data-cart-status]')!;
  const count = document.querySelector<HTMLElement>('[data-cart-count]');
  const showCount = () => {
    const total = readCart().reduce((sum, item) => sum + (item.count || 0), 0);
    if (count) { count.textContent = String(total); count.hidden = total === 0; }
  };
  showCount();
  form.addEventListener('submit', event => {
    event.preventDefault();
    const quantityKey = new FormData(form).get('size');
    if (typeof quantityKey !== 'string') return;
    const id = `${productId}-${quantityKey}`;
    const cart = readCart();
    const line = cart.find(item => item.id === id);
    if (line) line.count = Math.min(99, line.count + 1); else cart.push({ id, productId, quantityKey, count: 1 });
    try {
      localStorage.setItem(cartKey, JSON.stringify(cart));
    } catch {
      location.href = '/#products';
      return;
    }
    const label = form.querySelector<HTMLInputElement>(`input[value="${CSS.escape(quantityKey)}"]`)?.dataset.label ?? '';
    status.hidden = false;
    status.querySelector('[data-cart-message]')!.textContent = `انضاف للسلة ✓ ${label}`;
    status.classList.remove('is-pop'); void status.offsetWidth; status.classList.add('is-pop');
    showCount();
  });
}

function setupJar() {
  const stage = document.querySelector<HTMLElement>('[data-jar]');
  const data = document.getElementById('jar-model');
  if (!stage || !data) return;
  const start = () => import('./jar3d').then(({ mountJar }) => mountJar(stage, JSON.parse(data.textContent!))).catch(() => stage.classList.add('is-static'));
  // Load three.js only when the viewer is about to be seen.
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); start(); }
    }, { rootMargin: '200px' });
    observer.observe(stage);
  } else start();
}

/** The "+" button opens three actions: ask on WhatsApp, call the shop, share the product. */
function setupSpeedDial() {
  const dial = document.querySelector<HTMLElement>('[data-speed-dial]');
  if (!dial) return;
  const toggle = dial.querySelector<HTMLButtonElement>('.speed-toggle')!;
  const list = dial.querySelector<HTMLElement>('.speed-actions')!;
  const set = (open: boolean) => {
    toggle.setAttribute('aria-expanded', String(open));
    dial.classList.toggle('is-open', open);
    if (open) list.hidden = false;
    else window.setTimeout(() => { if (!dial.classList.contains('is-open')) list.hidden = true; }, 250);
  };
  toggle.addEventListener('click', () => { try { navigator.vibrate?.(8); } catch { /* unsupported */ } set(!dial.classList.contains('is-open')); });
  document.addEventListener('click', event => { if (!dial.contains(event.target as Node)) set(false); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') set(false); });
  const share = dial.querySelector<HTMLButtonElement>('[data-share]')!;
  const label = share.querySelector<HTMLElement>('[data-share-label]')!;
  share.addEventListener('click', async () => {
    const { url = location.href, title = document.title } = share.dataset;
    if (navigator.share) { try { await navigator.share({ title, url }); } catch { /* closed */ } return; }
    try { await navigator.clipboard.writeText(url); } catch { return; }
    label.textContent = 'تم نسخ الرابط ✓';
    share.classList.add('is-copied');
    window.setTimeout(() => { label.textContent = 'شارك المنتج'; share.classList.remove('is-copied'); }, 1600);
  });
}

/** Add to cart: a short spinner, then a check, then back. */
function setupAddButton() {
  const button = document.querySelector<HTMLButtonElement>('[data-add-to-cart] button[type="submit"]');
  if (!button) return;
  const original = button.textContent;
  button.closest('form')!.addEventListener('submit', () => {
    try { navigator.vibrate?.(12); } catch { /* unsupported */ }
    button.classList.add('is-busy'); button.textContent = '';
    window.setTimeout(() => {
      button.classList.replace('is-busy', 'is-done'); button.textContent = 'انضاف للسلة ✓';
      window.setTimeout(() => { button.classList.remove('is-done'); button.textContent = original; }, 1300);
    }, 350);
  });
}

/**
 * Back button: someone who came from the shop goes back to the same spot there (and the photo shrinks back into its
 * card). Someone who came straight from Google has no shop page behind them, so the link opens the products instead.
 */
function setupBack() {
  const back = document.querySelector<HTMLAnchorElement>('[data-back]');
  if (!back) return;
  back.addEventListener('click', event => {
    let fromShop = false;
    try { fromShop = new URL(document.referrer).origin === location.origin; } catch { /* no referrer */ }
    if (fromShop && history.length > 1) { event.preventDefault(); history.back(); }
  });
}

setupBack();
setupCart();
setupAddButton();
setupSpeedDial();
setupJar();
