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

setupCart();
setupJar();
