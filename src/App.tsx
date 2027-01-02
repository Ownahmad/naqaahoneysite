import { type AnchorHTMLAttributes, type CSSProperties, type PointerEvent, type ReactNode, type TouchEvent, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { AccountButton, AccountProvider } from './account';
import { Checkout } from './checkout';
import OrderStatusPage from './pages/order-status';
import './store-forms.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from '@/components/error-boundary';
import { ScrollBee } from '@/components/scroll-bee';
import { Toaster } from '@/components/ui/toaster';
import { ToastAction } from '@/components/ui/toast';
import { TooltipProvider } from '@/components/ui/tooltip';
import { toast } from '@/hooks/use-toast';
import { LanguageProvider, LanguageSwitcher, text, useI18n } from '@/i18n';
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, ChevronLeft, ChevronRight, Facebook, Gift, Instagram, MapPin, Menu, MessageCircle, Phone, Star, X, ShoppingCart, Plus, Minus, Trash2 } from 'lucide-react';
import { Route, Switch } from 'wouter';
import { MobileDock } from './mobile-nav';
import { offerRunning, YearEndOffer } from './year-end-offer';
import { HoneyStage } from './honey-stage';
import { Honeycomb } from './honeycomb';
import { HoneyBackdrop } from './honey-backdrop';
import { KiloGift } from './kilo-gift';
import { BouncySwitch, buzz, HoldToConfirm, SlideToConfirm, usePill, useTweenedNumber } from './button-effects';

/** The most of one item a single order can hold (the server refuses more). */
const MAX_QTY = 99;
import { BUNDLE_KEY, bundles, deliveryFee, FREE_DELIVERY_CITY, FREE_DELIVERY_FROM, orderLine, products, productPath, productThumbnail, sizePrice, studioShots, type Bundle, type FilterKey, type Product } from './products';

// The dashboard is its own bundle, so shoppers never download it.
const AdminPage = lazy(() => import('./admin/admin'));
import './light-theme.css';

const queryClient = new QueryClient();
const phone = '962782307118';
const whatsapp = (message: string) => `whatsapp://send?phone=${phone}&text=${encodeURIComponent(message)}`;
const instagramUrl = 'https://www.instagram.com/thepurehoney83';
const facebookUrl = 'https://www.facebook.com/61594460062194/';
const mapUrl = 'https://maps.app.goo.gl/8Sp9F1bWEX5653xN8';
// Opens Google's "write a review" box for the shop straight away (stars + text), not the reviews list.
const googleReviewsUrl = 'https://search.google.com/local/writereview?placeid=ChIJp1teDAB7GxUR6s9ks6ICzZw';
type Localized = ReturnType<typeof text>;
type CatalogFilter = FilterKey | 'favorites';
const favoritesKey = 'naqaa-favorite-products';
// The cart is kept in the browser so it survives reloads and product pages (/products/<id>/) can add to it.
const cartKey = 'naqaa-cart';
const newZarqaKey = 'naqaa-new-zarqa';

function readCart(): CartItem[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(cartKey) ?? '[]');
    if (!Array.isArray(saved)) return [];
    return saved.filter((item): item is CartItem => !!item && typeof item.productId === 'string' && typeof item.quantityKey === 'string' && Number.isInteger(item.count) && item.count > 0 && !!orderLine(item.productId, item.quantityKey))
      .map(item => ({ id: `${item.productId}-${item.quantityKey}`, productId: item.productId, quantityKey: item.quantityKey, count: Math.min(item.count, 99) }));
  } catch {
    return [];
  }
}

function readFavorites(): string[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(favoritesKey) ?? '[]');
    return Array.isArray(saved) ? products.filter(product => saved.includes(product.id)).map(product => product.id) : [];
  } catch {
    return [];
  }
}
const offersLabel = text('البكجات والعروض', 'Bundles & offers');
const galleryPreview = (src: string) => src.replace(/\.jpg$/, '-preview.webp');
// Full-screen size (max 1600px webp, ~5x lighter than the original camera photo).
const galleryLarge = (src: string) => src.replace(/\.(jpe?g|png)$/i, '-large.webp');

type GalleryItem = { src: string; label: Localized };

const gallery: GalleryItem[] = [
  { src: '/images/IMG-20260913-WA0031_1789289463645.jpg', label: text('واجهة المحل من الخارج', 'Shop exterior') },
  { src: '/images/IMG-20260913-WA0044_1789289463561.jpg', label: text('شمع العسل في المحل', 'Honeycomb in the shop') },
  { src: '/images/IMG-20260913-WA0006_1789289463721.jpg', label: text('المحل مساءً', 'The shop at night') },
  { src: '/images/IMG-20260913-WA0046_1789289463526.jpg', label: text('داخل محل عسل النقاء', 'Inside Pure Honey') },
  { src: '/images/IMG-20260913-WA0043_1789289463579.jpg', label: text('رفوف العسل في محل النقاء', 'Pure Honey shelves') },
  { src: '/images/IMG-20260913-WA0045_1789289463540.jpg', label: text('تشكيلة العسل في الرفوف', 'Honey selection on our shelves') },
];

function WhatsAppLink({ children, className = '', product, quantity, price, message, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { children: ReactNode; product?: string; quantity?: string; price?: string; message?: string }) {
  const { language } = useI18n();
  const defaultMessage = product
    ? language === 'ar' ? `السلام عليكم، أرغب بطلب ${product} من عسل النقاء بكمية ${quantity} بسعر ${price}. أرجو تأكيد الطلب.` : `Hello, I would like to order ${product} (${quantity}) from Pure Honey for ${price}. Please confirm my order.`
    : language === 'ar' ? 'السلام عليكم، أود الاستفسار عن منتجات عسل النقاء.' : 'Hello, I would like to ask about Pure Honey products.';
  return <a {...props} className={`focus-ring ${className}`} href={whatsapp(message ?? defaultMessage)}>{children}</a>;
}

function Bee() {
  return (
    <svg className="bee" viewBox="0 0 40 32" width="40" height="32" aria-hidden="true">
      <g className="bee-wings" fill="#fffaf0" fillOpacity=".72" stroke="#f3dca6" strokeWidth=".8">
        <ellipse cx="17" cy="8" rx="6.5" ry="8" transform="rotate(-18 17 8)" />
        <ellipse cx="24" cy="8.5" rx="5.5" ry="7" transform="rotate(16 24 8.5)" />
      </g>
      <ellipse cx="20" cy="19" rx="11" ry="7.5" fill="#f2b632" />
      <path d="M15 12.4v13.2M20.5 11.6v14.8M26 12.6v12.8" stroke="#2d1b12" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="31" cy="18" r="4.6" fill="#2d1b12" />
      <circle cx="32.6" cy="16.8" r="1.1" fill="#fff" />
      <path d="M33 14c1.5-3 3.2-4 4.6-4.2M31.6 13.6c.6-3 1.8-4.6 3-5.2" stroke="#2d1b12" strokeWidth="1" fill="none" strokeLinecap="round" />
      <path d="M8.6 19.4 5 20.6l3.4 1.4" fill="#2d1b12" />
    </svg>
  );
}

/* Bees drift across the hero on two independent loops (x and y), so each flight path curves naturally. */
function FlyingBees() {
  return (
    <div className="bees" aria-hidden="true">
      {[1, 2, 3].map(n => (
        <div key={n} className={`bee-x bee-${n}`}><div className="bee-y"><div className="bee-face"><Bee /></div></div></div>
      ))}
    </div>
  );
}

function BrandMark({ large = false, header = false }: { large?: boolean; header?: boolean }) {
  const { t, s } = useI18n();
  return (
    <a href="#top" className="focus-ring group flex min-w-0 items-center gap-2.5" data-testid="link-brand">
      <span className={`relative shrink-0 overflow-hidden rounded-full border border-[#d69b39]/60 bg-[#111] shadow-[0_4px_18px_rgba(90,53,15,.18)] ${large ? `${header ? 'h-16 w-16' : 'h-20 w-20'} sm:h-24 sm:w-24 md:h-28 md:w-28` : 'h-16 w-16'}`}>
        <img src="/images/brand-logo.webp" width="160" height="160" decoding="async" alt={t(s.logoAlt)} className="h-full w-full object-cover" />
      </span>
      <span className={`${header ? 'hidden sm:block' : 'block'} min-w-0 leading-none`}>
        <strong className={`block whitespace-nowrap font-display text-[#f4d58b] ${large ? 'text-xl sm:text-2xl md:text-3xl' : 'text-lg'}`}>{t(s.brand)}</strong>
        <small className={`mt-1.5 block whitespace-nowrap text-[#cdb582] ${large ? 'text-[10px] sm:text-xs' : 'text-[9px] md:text-[11px]'}`}>{t(s.tagline)}</small>
      </span>
    </a>
  );
}

// Coming back from a product page, the browser shrinks its photo back into the card that still carries the name. Once
// that is done the name comes off, so a later visit can't grow the photo out of the wrong card.
window.addEventListener('pagereveal', event => {
  const unname = () => document.querySelectorAll<HTMLElement>('.product-image-panel img').forEach(img => { img.style.viewTransitionName = ''; });
  const transition = (event as Event & { viewTransition?: { finished: Promise<void> } }).viewTransition;
  if (transition) transition.finished.then(unname, unname); else unname();
});

function ProductCard({ product, favorite, onFavorite, onAdd }: { product: Product; favorite: boolean; onFavorite: () => void; onAdd: (product: Product, key: string, price: number) => void }) {
  const { t, s, dir } = useI18n();
  const [quantityKey, setQuantityKey] = useState(() => product.quantities.find(item => item.key === 'half')?.key ?? product.quantities[0].key);
  const selected = product.quantities.find(item => item.key === quantityKey) ?? product.quantities[0];
  const price = sizePrice(product, selected);
  // Changing the size: the gold pill glides to it and the price counts to the new amount.
  const [sizes, sizePill] = usePill<HTMLDivElement>('[aria-pressed="true"]', quantityKey, t);
  const category = product.category === 'honey' ? s.honey : product.category === 'bee' ? s.beeProducts : s.dermoder;
  // "Add to cart" turns into a check for a moment; the star pops when saved.
  const [added, setAdded] = useState(0);
  const [pop, setPop] = useState(0);
  useEffect(() => {
    if (!added) return;
    const timer = window.setTimeout(() => setAdded(0), 1300);
    return () => window.clearTimeout(timer);
  }, [added]);
  const photo = useRef<HTMLImageElement>(null);
  // The tapped photo carries over and grows into the product page (cross-page view transition, where supported).
  const growIntoPage = () => {
    document.querySelectorAll<HTMLElement>('.product-image-panel img').forEach(img => { img.style.viewTransitionName = ''; });
    if (photo.current) photo.current.style.viewTransitionName = 'product-photo';
  };
  return (
    <article data-card={product.id} onPointerMove={(event: PointerEvent<HTMLElement>) => { const box = event.currentTarget.getBoundingClientRect(); event.currentTarget.style.setProperty('--mx', `${event.clientX - box.left}px`); event.currentTarget.style.setProperty('--my', `${event.clientY - box.top}px`); }} className="product-card group relative flex h-full flex-col overflow-hidden rounded-[1.35rem] border border-white/10 bg-[#0a0a0a] shadow-xl transition-all hover:-translate-y-1 hover:border-white/20">
      <span className="card-spotlight" aria-hidden="true" />
      <button type="button" onClick={() => { if (!favorite) { setPop(n => n + 1); buzz([10, 40, 18]); } onFavorite(); }} aria-pressed={favorite} aria-label={`${t(text('المفضلة', 'Favorites'))} · ${t(product.name)}`} className={`favorite-star focus-ring absolute start-2 top-2 z-10 grid h-9 w-9 place-items-center rounded-full border sm:start-3 sm:top-3 sm:h-10 sm:w-10 ${pop && favorite ? 'star-pop' : ''}`} key={pop}>
        <Star size={19} fill={favorite ? 'currentColor' : 'none'} aria-hidden="true" />
      </button>
      <a href={productPath(product.id)} onClick={growIntoPage} onDragStart={event => { event.dataTransfer.setData('application/x-naqaa', JSON.stringify({ id: product.id, key: quantityKey })); event.dataTransfer.effectAllowed = 'copy'; document.documentElement.classList.add('naqaa-dragging'); }} onDragEnd={() => document.documentElement.classList.remove('naqaa-dragging')} className="product-image-panel focus-ring relative flex aspect-[4/5] items-center justify-center overflow-hidden p-3">
        <img ref={photo} src={productThumbnail(product.id)} loading="lazy" decoding="async" alt={t(product.name)} className={`image-lift h-full w-full object-contain${studioShots[product.id] ? " mix-blend-multiply" : ""}`} />
        {product.category !== 'honey' && <span className="absolute end-3 top-3 rounded-full border border-[#f1d28e]/20 bg-black/80 px-3 py-1 text-xs font-bold text-[#f4d58b]">{t(product.tone)}</span>}
        <span className="absolute bottom-3 start-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#f7e4b3] text-black opacity-0 group-hover:opacity-100"><ArrowUpRight size={16} aria-hidden="true" /></span>
      </a>
      <div className="relative z-20 flex flex-1 flex-col justify-between gap-2 p-3 sm:min-h-[136px] sm:flex-row sm:items-end sm:gap-3 sm:p-4">
        <div><span className="product-category mb-2 hidden rounded-full border px-2.5 py-1 text-[11px] font-bold sm:inline-flex">{t(category)}</span><h3 className="font-display text-base font-bold leading-tight text-[#f2dfb3] sm:text-xl"><a className="focus-ring hover:underline" href={productPath(product.id)}>{t(product.name)}</a></h3><p className="mt-2 hidden text-sm text-zinc-400 sm:block">{t(product.description)}</p></div>
        <div className="shrink-0 sm:text-end" dir={dir}><strong className="product-price font-display text-xl sm:text-2xl"><AnimatedMoney value={price} /></strong><span key={quantityKey} className="size-label block text-[10px] font-bold text-zinc-400">{t(selected.label)}</span></div>
      </div>
      <div ref={sizes} className={`size-tabs relative z-20 mx-3 mb-3 grid gap-1 rounded-xl sm:mx-4 sm:mb-4 sm:gap-1.5 border border-white/5 bg-[#141414] p-1 ${product.quantities.length > 2 ? 'grid-cols-3' : product.quantities.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`} role="group" aria-label={`${t(s.selectQuantity)} ${t(product.name)}`}>
        {sizePill}
        {product.quantities.map(item => <button key={item.key} type="button" onClick={() => { if (item.key !== quantityKey) buzz(8); setQuantityKey(item.key); }} aria-pressed={quantityKey === item.key} className={`focus-ring rounded-lg px-0.5 py-2 text-[11px] font-extrabold sm:px-2 sm:text-xs ${quantityKey === item.key ? 'text-black' : 'text-[#c6ad81] hover:bg-[#222]'}`}><span dir="auto" className="block whitespace-nowrap sm:hidden">{t(item.short ?? item.label)}</span><span dir="auto" className="hidden sm:block">{t(item.label)}</span>{t(item.grams) !== t(item.label) && <span dir="auto" className="mt-0.5 hidden text-[10px] font-normal opacity-75 sm:block">{t(item.grams)}</span>}</button>)}
      </div>
      <div className="relative z-20 mx-3 mb-3 grid gap-2 sm:mx-4 sm:mb-4">
        <button type="button" onClick={() => { onAdd(product, quantityKey, price); setAdded(n => n + 1); buzz(); }} className={`honey-button flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#d69b39] py-2.5 text-xs font-extrabold sm:gap-2 sm:text-sm text-black ${added ? 'btn-done' : ''}`} aria-label={`${t(s.addCart)} ${t(product.name)}`}>{added ? <>{t(text('انضاف للسلة', 'Added'))} <Check size={16} className="btn-check" aria-hidden="true" /></> : <>{t(s.addCart)} <ShoppingCart size={16} /></>}</button>
      </div>
    </article>
  );
}

function ProductCatalog({ filter, setFilter, favorites, onFavorite, onAdd }: { filter: CatalogFilter; setFilter: (key: CatalogFilter) => void; favorites: string[]; onFavorite: (id: string) => void; onAdd: (product: Product, key: string, price: number) => void }) {
  const { t, s, dir } = useI18n();
  const filters: { key: CatalogFilter; label: Localized }[] = [{ key: 'all', label: s.all }, { key: 'honey', label: s.honey }, { key: 'bee', label: s.beeProducts }, { key: 'dermoder', label: s.dermoder }, { key: 'favorites', label: text('المفضلة', 'Favorites') }];
  // Swipe sideways on the products to move to the next or previous filter tab (follows reading direction).
  const touch = useRef<{ x: number; y: number } | null>(null);
  const [slide, setSlide] = useState<{ way: 'next' | 'prev'; n: number }>({ way: 'next', n: 0 });
  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touch.current; touch.current = null;
    if (!start) return;
    const dx = event.changedTouches[0].clientX - start.x, dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    const forward = dir === 'rtl' ? dx > 0 : dx < 0;
    const index = filters.findIndex(item => item.key === filter) + (forward ? 1 : -1);
    if (index < 0 || index >= filters.length) return;
    buzz(8);
    setFilter(filters[index].key);
    setSlide(current => ({ way: forward ? 'next' : 'prev', n: current.n + 1 }));
  };
  // 02. The gold pill measures the selected tab and glides there.
  const [tabs, pill] = usePill<HTMLDivElement>('[aria-selected="true"]', filter, t);
  // 09. Tapping a tab slides the products in from the side of that tab.
  const pickTab = (key: CatalogFilter) => {
    if (key === filter) return;
    const from = filters.findIndex(item => item.key === filter), to = filters.findIndex(item => item.key === key);
    buzz(8);
    setFilter(key);
    setSlide(current => ({ way: to > from ? 'next' : 'prev', n: current.n + 1 }));
  };
  // 10. Sort by price: the cards glide from their old places to their new ones.
  const [sort, setSort] = useState<'default' | 'low' | 'high'>('default');
  const grid = useRef<HTMLDivElement>(null);
  const before = useRef<Map<string, DOMRect> | null>(null);
  const pickSort = (value: typeof sort) => {
    before.current = new Map([...(grid.current?.querySelectorAll<HTMLElement>('[data-card]') ?? [])].map(el => [el.dataset.card!, el.getBoundingClientRect()]));
    setSort(value);
  };
  useLayoutEffect(() => {
    const previous = before.current; before.current = null;
    if (!previous || !grid.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    grid.current.querySelectorAll<HTMLElement>('[data-card]').forEach(el => {
      const old = previous.get(el.dataset.card!); if (!old) return;
      const now = el.getBoundingClientRect(), dx = old.left - now.left, dy = old.top - now.top;
      if (dx || dy) el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
  }, [sort]);
  const cheapest = (product: Product) => Math.min(...product.quantities.map(item => sizePrice(product, item)));
  const filtered = products.filter(product => {
    if (filter === 'favorites') return favorites.includes(product.id);
    return filter === 'all' || product.category === filter;
  });
  const visible = sort === 'default' ? filtered : [...filtered].sort((a, b) => sort === 'low' ? cheapest(a) - cheapest(b) : cheapest(b) - cheapest(a));
  return (
    <section id="products" className="scroll-mt-6 px-5 py-12 text-[#f1dfb5] lg:px-10 lg:py-14">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-7 lg:flex-row lg:items-end">
          <div><span className="mb-3 block text-xs font-extrabold tracking-[.2em] text-[#d5a955]">{t(s.shelves)}</span><h2 className="font-display text-4xl text-[#f3dfae] sm:text-5xl">{t(s.products)}</h2><p className="mt-3 max-w-2xl text-zinc-300">{t(s.productIntro)}</p></div>
          <div ref={tabs} className="catalog-tabs flex flex-wrap gap-2 rounded-2xl border border-white/10 bg-black/70 p-1.5" role="tablist" aria-label={t(s.filterProducts)}>
            {pill}
            {filters.map(item => <button key={item.key} role="tab" aria-selected={filter === item.key} onClick={() => pickTab(item.key)} className={`focus-ring rounded-full px-4 py-2.5 text-sm font-extrabold ${filter === item.key ? 'text-black' : 'text-[#d8c39a] hover:bg-white/10'}`}>{item.key === 'favorites' && <Star className="me-1 inline-block" size={14} aria-hidden="true" />}{t(item.label)}</button>)}
          </div>
        </div>
        {filter === 'favorites' && visible.length === 0 && <p className="rounded-2xl border border-white/10 p-5">{t(text('المفضلة فارغة. اضغط على نجمة أي منتج لإضافته.', 'Your favorites list is empty. Select a product’s star to save it.'))}</p>}
        <div className="catalog-sort mb-4 flex items-center gap-2">
          <label htmlFor="catalog-sort" className="text-sm font-bold">{t(text('الترتيب', 'Sort'))}</label>
          <select id="catalog-sort" value={sort} onChange={event => pickSort(event.target.value as typeof sort)} className="focus-ring rounded-full border px-3 py-2 text-base font-bold sm:text-sm">
            <option value="default">{t(text('الافتراضي', 'Default'))}</option>
            <option value="low">{t(text('السعر: الأقل أولاً', 'Price: low to high'))}</option>
            <option value="high">{t(text('السعر: الأعلى أولاً', 'Price: high to low'))}</option>
          </select>
        </div>
        <div ref={grid} key={slide.n} onTouchStart={event => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }} onTouchEnd={onTouchEnd} style={{ '--slide-dir': dir === 'rtl' ? -1 : 1 } as CSSProperties} className={`grid min-h-40 grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4 ${slide.n ? `catalog-slide-${slide.way}` : ''}`}>{visible.map(product => <ProductCard key={product.id} product={product} favorite={favorites.includes(product.id)} onFavorite={() => onFavorite(product.id)} onAdd={onAdd} />)}</div>
      </div>
    </section>
  );
}

function Lightbox({ items, index, setIndex, close }: { items: GalleryItem[]; index: number; setIndex: (index: number) => void; close: () => void }) {
  const { t, s, dir, number } = useI18n();
  useEffect(() => {
    const previous = () => setIndex((index - 1 + items.length) % items.length);
    const next = () => setIndex((index + 1) % items.length);
    const handler = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowLeft') (dir === 'rtl' ? next : previous)();
      if (event.key === 'ArrowRight') (dir === 'rtl' ? previous : next)();
    };
    document.addEventListener('keydown', handler); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', handler); document.body.style.overflow = ''; };
  }, [close, dir, index, items.length, setIndex]);
  const item = items[index];
  return (
    <div dir={dir} className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4 backdrop-blur-md" role="dialog" aria-modal="true" aria-label={t(item.label)} onClick={close}>
      <button onClick={close} className="focus-ring absolute end-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-[#f0c56a] text-black" aria-label={t(s.closeImage)}><X /></button>
      <button onClick={event => { event.stopPropagation(); setIndex((index - 1 + items.length) % items.length); }} className="focus-ring absolute start-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-[#f0c56a]" aria-label={t(s.previousImage)}>{dir === 'rtl' ? <ChevronRight /> : <ChevronLeft />}</button>
      <figure onClick={event => event.stopPropagation()}><img src={galleryLarge(item.src)} decoding="async" alt={t(item.label)} className="max-h-[78vh] max-w-[85vw] rounded-xl object-contain" /><figcaption className="mt-4 text-center font-display text-lg text-[#f5d995]">{t(item.label)} <span className="text-sm text-zinc-500">({number(index + 1)} / {number(items.length)})</span></figcaption></figure>
      <button onClick={event => { event.stopPropagation(); setIndex((index + 1) % items.length); }} className="focus-ring absolute end-3 top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/20 bg-black/60 text-[#f0c56a]" aria-label={t(s.nextImage)}>{dir === 'rtl' ? <ChevronLeft /> : <ChevronRight />}</button>
    </div>
  );
}

type CartItem = { id: string; productId: string; quantityKey: string; count: number };
/** 03. Prices count up or down to the new amount; screen readers get the final amount only. */
function AnimatedMoney({ value, className }: { value: number; className?: string }) {
  const { money } = useI18n();
  const shown = useTweenedNumber(value);
  return <span className={className}><span aria-hidden="true">{money(Math.round(shown * 100) / 100)}</span><span className="sr-only">{money(value)}</span></span>;
}
/** The title comes in word by word (whole words, so Arabic letters stay joined). */
const heroWords = (line: string, start: number) => line.split(' ').map((word, index) => <span key={index}>{index > 0 && ' '}<span className="hero-word" style={{ '--w': start + index } as CSSProperties}>{word}</span></span>);
/** «دينار»، «دينارين»، «5 دنانير»، «17 دينار»: the amount as people say it. */
const dinars = (amount: number) => amount === 1 ? 'دينار' : amount === 2 ? 'دينارين' : `${amount} ${Number.isInteger(amount) && amount <= 10 ? 'دنانير' : 'دينار'}`;

function Cart({ open, close, cart, update, remove, clear, checkout, restored, newZarqa, setNewZarqa }: { open: boolean; close: () => void; cart: CartItem[]; update: (id: string, delta: number) => void; remove: (id: string) => void; clear: () => void; checkout: () => void; restored: string | null; newZarqa: boolean; setNewZarqa: (on: boolean) => void }) {
  const { t, s, money, dir } = useI18n();
  const goods = cart.reduce((sum, item) => sum + (orderLine(item.productId, item.quantityKey)?.unitPrice ?? 0) * item.count, 0);
  // The city is chosen later, at the checkout, so the cart counts the fee and asks about New Zarqa: a yes crosses it out.
  const ids = cart.map(item => item.productId);
  const usualFee = deliveryFee(null, ids, goods);
  const fee = deliveryFee(newZarqa ? FREE_DELIVERY_CITY : null, ids, goods);
  const askNewZarqa = text('هل أنت في الزرقاء الجديدة؟', 'Are you in New Zarqa?');
  const left = Math.round((FREE_DELIVERY_FROM - goods) * 100) / 100;
  // Year-end offer: one propolis for every kilo of honey in the cart, by weight (two halves or four 250 g jars count).
  const honeyKilos = cart.reduce((sum, item) => {
    const product = products.find(entry => entry.id === item.productId);
    return sum + (product?.category === 'honey' ? (product.quantities.find(q => q.key === item.quantityKey)?.multiplier ?? 0) * item.count : 0);
  }, 0);
  const gifts = offerRunning() ? Math.floor(honeyKilos + 1e-9) : 0;
  useEffect(() => {
    if (!open) return;
    const handler = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); }; document.addEventListener('keydown', handler); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', handler); document.body.style.overflow = ''; };
  }, [open, close]);
  // 12. The drawer slides with a transition, so closing it half-way and opening again turns it around from where it is.
  // It closes faster than it opens (0.2 s against 0.3 s, button-effects.css); the timer waits for the close to finish.
  const [mounted, setMounted] = useState(open);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (open) {
      setMounted(true);
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(frame);
    }
    setShown(false);
    const timer = window.setTimeout(() => setMounted(false), 220);
    return () => window.clearTimeout(timer);
  }, [open]);
  if (!mounted) return null;
  return (
    <div dir={dir} className={`cart-drawer fixed inset-0 z-50 flex justify-end ${shown ? 'is-open' : ''}`} role="dialog" aria-modal="true" aria-label={t(s.shoppingCart)} inert={!open}>
      <button className="cart-drawer-backdrop absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={close} aria-label={t(s.close)} />
      <aside className="cart-drawer-panel relative flex h-full w-full max-w-md flex-col border-s border-white/10 bg-[#0a0a0a] shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 p-5"><h2 className="font-display text-xl text-[#f3dfae]">{t(s.shoppingCart)}</h2><button onClick={close} aria-label={t(s.close)}><X /></button></div>
        <div className="flex-1 overflow-y-auto p-5">{cart.length === 0 ? <div className="flex h-full flex-col items-center justify-center text-zinc-500"><ShoppingCart size={48} className="mb-4 opacity-20" /><p>{t(s.emptyCart)}</p></div> :
          <div className="grid gap-4">{cart.map(item => {
            const line = orderLine(item.productId, item.quantityKey);
            if (!line) return null;
            return <div key={item.id} className={`flex gap-3 rounded-xl border border-white/5 bg-[#141414] p-3 ${restored === item.id || restored === '*' ? 'cart-line-back' : ''}`}><img src={line.thumb} loading="lazy" decoding="async" alt={t(line.name)} className="h-20 w-20 rounded-lg bg-[#050505] object-contain p-2" /><div className="flex min-w-0 flex-1 flex-col justify-between"><div><h3 className="font-bold text-[#f2dfb3]">{t(line.name)}</h3><div className="text-xs text-[#d5a955]">{t(line.size)}</div></div><div className="mt-2 flex items-center justify-between gap-2"><div className="flex items-center gap-2 rounded-lg bg-[#050505] px-2 py-1"><button onClick={() => update(item.id, -1)} aria-label={t(s.decrease)} className="cart-step"><Minus size={14} /></button><span>{item.count}</span><button onClick={() => update(item.id, 1)} aria-label={t(s.increase)} className="cart-step"><Plus size={14} /></button></div><strong className="text-[#efbd4f]"><AnimatedMoney value={line.unitPrice * item.count} /></strong><HoldToConfirm onConfirm={() => remove(item.id)} holdMs={650} className="hold-bin" label={t(s.remove)} hint={t(text('اضغط مطوّل للحذف', 'Press and hold to remove'))}><Trash2 size={16} /></HoldToConfirm></div></div></div>;
          })}</div>}</div>
        {cart.length > 0 && <div className="border-t border-white/10 p-5">{gifts > 0 && <p className="cart-gift mb-4"><Gift size={18} aria-hidden="true" />{t(text(`هديتك: ${gifts} عكبر مع الطلب (عرض نهاية السنة)`, `Your gift: ${gifts} propolis with this order (year-end offer)`))}</p>}<div className="cart-ship">{usualFee > 0 && <div className="cart-ship-row cart-ship-ask"><span>{t(askNewZarqa)}</span><BouncySwitch on={newZarqa} onToggle={() => setNewZarqa(!newZarqa)} label={t(askNewZarqa)} /></div>}<p className="cart-ship-row"><span>{t(usualFee > fee ? text('توصيل مجاني', 'Free delivery') : text('التوصيل', 'Delivery'))}{fee > 0 && <> <small>{t(text('مجاني للزرقاء الجديدة', 'Free in New Zarqa'))}</small></>}</span><strong>{usualFee > fee ? <span className="ship-free"><s>{money(usualFee)}</s> <span>{money(0)}</span></span> : fee ? money(fee) : t(text('مجاني', 'Free'))}</strong></p>{fee > 0 && <><p className="cart-ship-left">{t(text(`ضايل ${dinars(left)} ويصير التوصيل مجاني`, `${money(left)} more and delivery is free`))}</p><span className="cart-ship-bar" aria-hidden="true"><i style={{ width: `${100 * goods / FREE_DELIVERY_FROM}%` }} /></span></>}</div><div className="mb-4 flex items-center justify-between font-bold"><span>{t(s.total)}</span><AnimatedMoney value={goods + fee} className="font-display text-2xl text-[#efbd4f]" /></div><button type="button" onClick={checkout} data-testid="button-checkout" className="honey-button focus-ring flex w-full items-center justify-center gap-2 rounded-xl bg-[#d69b39] py-3.5 font-extrabold text-black">{t(text('إتمام الطلب', 'Checkout'))} <ShoppingCart size={18} /></button><div className="mt-3"><SlideToConfirm key={cart.length} dir={dir} label={t(text('اسحب لتفريغ السلة', 'Slide to empty the cart'))} onConfirm={clear} /></div></div>}
      </aside>
    </div>
  );
}

function Offers({ onAdd }: { onAdd: (bundle: Bundle) => void }) {
  const { t, money } = useI18n();
  const offers = bundles;
  // 04. Tapping a bundle's poster grows the card so the poster can be read; tapping again folds it back.
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => {
    const change = () => setOpen(current => current === id ? null : id);
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (doc.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) doc.startViewTransition(() => flushSync(change)); else change();
  };
  return (
    <section id="offers" aria-labelledby="offers-title" className="scroll-mt-6 px-5 pb-6 pt-12 lg:px-10">
      <div className="mx-auto max-w-7xl">
        <h2 id="offers-title" className="mb-5 flex items-center gap-3 font-display text-2xl font-bold sm:text-3xl">
          <span className="bundle-gift grid h-12 w-12 shrink-0 place-items-center rounded-2xl" aria-hidden="true"><Gift size={27} /></span>
          {t(offersLabel)}
        </h2>
        <div className="bundle-grid grid grid-cols-2 gap-3 sm:gap-5">
          {offers.map(offer => (
            <article key={offer.image} style={{ viewTransitionName: `offer-${offer.id}` } as CSSProperties} className={`bundle-offer flex flex-col gap-3 overflow-hidden rounded-3xl border p-3 sm:gap-5 sm:p-6 ${open === offer.id ? 'is-expanded col-span-2 sm:grid sm:items-center sm:grid-cols-[1fr_minmax(0,22rem)]' : 'lg:grid lg:items-center lg:grid-cols-[1fr_minmax(0,11rem)]'}`}>
              {/* text, price and button stretch to the card's full height, so side-by-side cards line up */}
              <div className="order-2 flex flex-1 flex-col lg:order-none lg:self-stretch">
                <h3 className="font-display text-xl font-extrabold sm:text-3xl"><a href={productPath(offer.id)}>{t(offer.name)}</a></h3>
                <p className="mt-1 flex-1 text-sm leading-relaxed sm:mt-2 sm:text-base">{t(offer.description)}</p>
                <strong className="bundle-price mt-2 block font-display text-2xl sm:mt-4 sm:text-3xl">{money(offer.price)}</strong>
                <button type="button" onClick={() => onAdd(offer)} className="honey-button focus-ring mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl px-3 py-3 text-sm font-extrabold sm:mt-4 sm:w-auto sm:px-5 sm:text-base">
                  {t(text('أضف البكج للسلة', 'Add bundle to cart'))} <ShoppingCart size={18} aria-hidden="true" />
                </button>
              </div>
              <button type="button" onClick={() => toggle(offer.id)} aria-expanded={open === offer.id} aria-label={t(open === offer.id ? text('صغّر صورة البكج', 'Show the bundle poster smaller') : text('كبّر صورة البكج', 'Show the bundle poster bigger'))} style={{ viewTransitionName: `offer-photo-${offer.id}` } as CSSProperties} className={`bundle-photo focus-ring order-1 mx-auto block w-full shrink-0 lg:order-none cursor-zoom-in overflow-hidden rounded-2xl ${open === offer.id ? 'max-w-sm cursor-zoom-out' : 'max-w-52'}`}>
                <img src={offer.image} alt={t(offer.name)} width="650" height="1165" loading="lazy" decoding="async" className="block h-full w-full object-cover object-top" />
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function Home() {
  const { t, s, language, dir } = useI18n();
  const [menu, setMenu] = useState(false);
  // 12. The product tab you picked is remembered for this visit, so coming back from a product page lands where you were.
  const [filter, setFilterState] = useState<CatalogFilter>(() => {
    try { const saved = window.sessionStorage.getItem('naqaa-filter'); return (['all', 'honey', 'bee', 'dermoder', 'favorites'] as string[]).includes(saved ?? '') ? saved as CatalogFilter : 'all'; } catch { return 'all'; }
  });
  const setFilter = (key: CatalogFilter) => {
    setFilterState(key);
    try { window.sessionStorage.setItem('naqaa-filter', key); } catch { /* still works for this page */ }
  };
  // A tap on a jar at the top of the page scrolls down to that product's card and lights it up.
  useEffect(() => {
    const show = (event: Event) => {
      const id = (event as CustomEvent<string>).detail;
      if (filter !== 'all' && filter !== 'honey') setFilter('all');
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        const card = document.querySelector<HTMLElement>(`[data-card="${CSS.escape(id)}"]`);
        if (!card) return;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        card.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
        // A gold ring that glows and fades once the card has scrolled into place (Web Animations, so a re-render
        // can never cut it short).
        const glow = '0 0 0 6px rgb(243 194 90 / .6), 0 0 44px rgb(243 194 90 / .45)';
        card.animate(reduce
          ? [{ boxShadow: '0 0 0 4px #f3c25a' }, { boxShadow: '0 0 0 4px #f3c25a' }]
          : [{ boxShadow: '0 0 0 0 rgb(243 194 90 / 0)', transform: 'scale(1)' }, { boxShadow: glow, transform: 'scale(1.04)', offset: .15 }, { boxShadow: glow, transform: 'scale(1.02)', offset: .6 }, { boxShadow: '0 0 0 0 rgb(243 194 90 / 0)', transform: 'scale(1)' }],
          { duration: 3000, delay: reduce ? 0 : 450, easing: 'ease-out' });
        window.setTimeout(() => card.querySelector<HTMLElement>('.honey-button')?.focus({ preventScroll: true }), 900);
      }));
    };
    window.addEventListener('naqaa:show-product', show);
    return () => window.removeEventListener('naqaa:show-product', show);
  });
  const [lightbox, setLightbox] = useState<{ items: GalleryItem[]; index: number } | null>(null);
  const [favorites, setFavorites] = useState(readFavorites);
  useEffect(() => {
    try {
      window.localStorage.setItem(favoritesKey, JSON.stringify(favorites));
    } catch {
      // Favorites still work for the current visit when storage is unavailable.
    }
  }, [favorites]);

  const toggleFavorite = (id: string) => {
    setFavorites(current => current.includes(id) ? current.filter(saved => saved !== id) : [...current, id]);
  };
  const [cart, setCart] = useState<CartItem[]>(readCart);
  // «هل أنت في الزرقاء الجديدة؟»: kept with the cart, so the answer survives a visit to a product page and fills the checkout's city.
  const [newZarqa, setNewZarqa] = useState(() => { try { return window.localStorage.getItem(newZarqaKey) === '1'; } catch { return false; } });
  useEffect(() => {
    try { if (newZarqa) window.localStorage.setItem(newZarqaKey, '1'); else window.localStorage.removeItem(newZarqaKey); } catch { /* the answer still works for this visit */ }
  }, [newZarqa]);
  const [cartOpen, setCartOpen] = useState(() => new URLSearchParams(window.location.search).get('cart') === 'open');
  useEffect(() => {
    try { window.localStorage.setItem(cartKey, JSON.stringify(cart)); } catch { /* the cart still works for this visit */ }
  }, [cart]);
  useEffect(() => {
    // Came from a product page's "go to cart": open it once, then tidy the address bar.
    if (new URLSearchParams(window.location.search).get('cart') === 'open') window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  }, []);
  useEffect(() => {
    // A link to a part of this page (/#products from a product page's back button or «المنتجات») opens there. The
    // browser looks for that part before the app has drawn it, so the app goes there itself, and again once the opening
    // screen and the pictures are in, unless the visitor has moved the page by then. Back, forward and reload are left
    // to the browser, which puts the visitor where they were.
    const id = window.location.hash.slice(1);
    const how = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type;
    if (!id || how === 'back_forward' || how === 'reload') return;
    let moved = false;
    const stop = () => { moved = true; };
    const land = () => { if (!moved) document.getElementById(id)?.scrollIntoView({ behavior: 'instant', block: 'start' }); };
    const inputs = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
    const frame = window.requestAnimationFrame(land);
    inputs.forEach(type => window.addEventListener(type, stop, { passive: true }));
    window.addEventListener('load', land);
    window.addEventListener('naqaa:splash-done', land);
    return () => {
      window.cancelAnimationFrame(frame);
      inputs.forEach(type => window.removeEventListener(type, stop));
      window.removeEventListener('load', land);
      window.removeEventListener('naqaa:splash-done', land);
    };
  }, []);
  const [cartAnimation, setCartAnimation] = useState(0);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const addLine = (productId: string, quantityKey: string) => {
    const id = `${productId}-${quantityKey}`;
    setCart(current => current.some(item => item.id === id) ? current.map(item => item.id === id ? { ...item, count: Math.min(MAX_QTY, item.count + 1) } : item) : [...current, { id, productId, quantityKey, count: 1 }]);
    setCartAnimation(current => current + 1);
    window.dispatchEvent(new Event('naqaa:cart-add')); // the bee flies down to the cart
    const line = orderLine(productId, quantityKey)!;
    toast({ title: t(s.added), description: `${t(line.name)} · ${t(line.size)}`, duration: 2500, className: 'border-[#d69b39]/40 bg-white text-[#49351e]', action: <ToastAction altText={t(s.openCart)} onClick={() => setCartOpen(true)} className="border-[#d69b39]/50 bg-[#d69b39] font-extrabold text-black">{t(s.openCart)}</ToastAction> });
  };
  const nav = [{ href: '#products', label: s.honey, filter: 'honey' as FilterKey }, { href: '#products', label: s.beeProducts, filter: 'bee' as FilterKey }, { href: '#products', label: s.dermoder, filter: 'dermoder' as FilterKey }, { href: '#offers', label: offersLabel }, { href: '#our-shop', label: s.shop }, { href: '#location', label: s.location }, { href: '#contact', label: s.contact }].map(item => ({ ...item, onSelect: item.filter ? () => setFilter(item.filter) : undefined }));
  const add = (product: Product, quantityKey: string) => addLine(product.id, quantityKey);
  // The year-end offer's kilo picker puts several jars in at once: one bump of the cart, no toast (it confirms itself).
  const [giftOpen, setGiftOpen] = useState(false);
  const addLines = (lines: { productId: string; quantityKey: string }[]) => {
    setCart(current => lines.reduce((items, { productId, quantityKey }) => {
      const id = `${productId}-${quantityKey}`;
      return items.some(item => item.id === id) ? items.map(item => item.id === id ? { ...item, count: Math.min(MAX_QTY, item.count + 1) } : item) : [...items, { id, productId, quantityKey, count: 1 }];
    }, current));
    setCartAnimation(current => current + 1);
    window.dispatchEvent(new Event('naqaa:cart-add'));
  };
  // 13. Removing a line or emptying the cart can be undone from the message; the line drops back where it was.
  const [restored, setRestored] = useState<string | null>(null);
  useEffect(() => {
    if (!restored) return;
    const timer = window.setTimeout(() => setRestored(null), 600);
    return () => window.clearTimeout(timer);
  }, [restored]);
  const undoToast = (title: Localized, description: string, undo: () => void) => toast({
    title: t(title), description, duration: 5000, className: 'border-[#d69b39]/40 bg-white text-[#49351e]',
    action: <ToastAction altText={t(text('تراجع', 'Undo'))} onClick={undo} className="border-[#d69b39]/50 bg-[#d69b39] font-extrabold text-black">{t(text('تراجع', 'Undo'))}</ToastAction>,
  });
  const removeLine = (id: string) => {
    const index = cart.findIndex(item => item.id === id);
    if (index < 0) return;
    const removed = cart[index];
    const line = orderLine(removed.productId, removed.quantityKey);
    setCart(items => items.filter(item => item.id !== id));
    undoToast(text('انحذف من السلة', 'Removed from cart'), line ? `${t(line.name)} · ${t(line.size)}` : '', () => {
      setCart(items => items.some(item => item.id === id) ? items : [...items.slice(0, index), removed, ...items.slice(index)]);
      setRestored(id);
    });
  };
  const clearCart = () => {
    const before = cart;
    setCart([]);
    undoToast(text('تم تفريغ السلة', 'Cart emptied'), '', () => { setCart(items => items.length ? items : before); setRestored('*'); });
  };
  const ArrowForward = dir === 'rtl' ? ArrowLeft : ArrowRight;
  return (
    <main id="top" dir={dir} className="storefront-light overflow-hidden">
      <ScrollBee />
      <Cart open={cartOpen} close={() => setCartOpen(false)} cart={cart} update={(id, delta) => setCart(items => items.map(item => item.id === id ? { ...item, count: Math.min(MAX_QTY, Math.max(1, item.count + delta)) } : item))} remove={removeLine} clear={clearCart} restored={restored} newZarqa={newZarqa} setNewZarqa={setNewZarqa} checkout={() => { setCartOpen(false); setCheckoutOpen(true); }} />
      <KiloGift open={giftOpen} close={() => setGiftOpen(false)} addLines={addLines} checkout={() => setCheckoutOpen(true)} openCart={() => setCartOpen(true)} />
      {checkoutOpen && <Checkout cart={cart} newZarqa={newZarqa} setNewZarqa={setNewZarqa} onClose={() => setCheckoutOpen(false)} onPlaced={() => setCart([])} whatsappHref={whatsapp} />}
      {/* Floating cart + social dock stay on screen all the time; the cart drawer and lightbox (z-50) simply cover them. */}
      <button type="button" onClick={() => setCartOpen(true)} onDragOver={event => { if (!event.dataTransfer.types.includes('application/x-naqaa')) return; event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; event.currentTarget.classList.add('is-drop-target'); }} onDragLeave={event => event.currentTarget.classList.remove('is-drop-target')} onDrop={event => {
        event.preventDefault(); event.currentTarget.classList.remove('is-drop-target'); document.documentElement.classList.remove('naqaa-dragging');
        try { const { id, key } = JSON.parse(event.dataTransfer.getData('application/x-naqaa')); if (typeof id === 'string' && typeof key === 'string' && orderLine(id, key)) addLine(id, key); } catch { /* not one of our products */ }
      }} aria-label={t(s.openCart)} data-testid="button-floating-cart" className="floating-cart focus-ring fixed end-4 z-40 flex items-center gap-2 rounded-full border border-[#b77c24]/30 bg-[#d99c37] px-3 py-3.5 font-bold text-[#241a0f] shadow-xl transition-transform hover:-translate-y-1 sm:end-6 sm:gap-3 sm:px-5">
        <ShoppingCart key={cartAnimation} size={22} className={cartAnimation ? "cart-added-icon" : undefined} aria-hidden="true" />
        <span className="cart-label">{t(s.cart)}</span>
        <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-white px-2 text-sm" dir="ltr">{cart.reduce((sum, item) => sum + item.count, 0)}</span>
      </button>
      <MobileDock links={nav} cartCount={cart.reduce((sum, item) => sum + item.count, 0)} cartBump={cartAnimation} openCart={() => setCartOpen(true)} whatsappHref={whatsapp(language === 'ar' ? 'السلام عليكم، أود الاستفسار عن منتجات عسل النقاء.' : 'Hello, I would like to ask about Pure Honey products.')} facebookUrl={facebookUrl} instagramUrl={instagramUrl} mapUrl={mapUrl} phone="0782307118" />
      <nav className="social-dock fixed start-4 z-40 flex items-center gap-2 rounded-full border border-[#e7ddcd] bg-white/95 p-1.5 shadow-xl backdrop-blur-md" aria-label={t(s.contact)}>
        <a href={facebookUrl} target="_blank" rel="noreferrer" aria-label={t(s.facebook)} title={t(s.facebook)} data-testid="link-social-facebook" className="social-facebook focus-ring flex h-10 w-10 items-center justify-center rounded-full border sm:h-11 sm:w-11"><Facebook size={20} /></a>
        <a href={instagramUrl} target="_blank" rel="noreferrer" aria-label={t(s.instagram)} title={t(s.instagram)} data-testid="link-social-instagram" className="social-instagram focus-ring flex h-10 w-10 items-center justify-center rounded-full border sm:h-11 sm:w-11"><Instagram size={20} /></a>
        <WhatsAppLink aria-label="WhatsApp" title="WhatsApp" data-testid="link-social-whatsapp" className="social-whatsapp focus-ring flex h-10 w-10 items-center justify-center rounded-full border sm:h-11 sm:w-11"><MessageCircle size={20} /></WhatsAppLink>
        <a href={mapUrl} target="_blank" rel="noreferrer" aria-label={t(s.map)} title={t(s.map)} data-testid="link-social-location" className="social-location location-pin focus-ring flex h-10 w-10 items-center justify-center rounded-full border sm:h-11 sm:w-11"><MapPin size={20} /></a>
      </nav>
      <header className="relative z-30 border-b border-white/5 bg-black/60 text-[#f7e3b2] backdrop-blur-md">
        <div className="mx-auto flex max-w-[1536px] flex-nowrap items-center sm:flex-wrap justify-between gap-2 px-3 py-3 sm:px-5 lg:px-10"><BrandMark large header />
          <nav className="hidden items-center gap-4 text-sm font-bold 2xl:flex" aria-label={t(s.mainNav)}>{nav.map(item => <a key={item.href + t(item.label)} href={item.href} onClick={() => item.filter && setFilter(item.filter)} className="focus-ring whitespace-nowrap py-2 hover:text-[#f5c766]">{t(item.label)}</a>)}</nav>
          <div className="flex max-w-full flex-wrap items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher compact />
            {[
              { href: facebookUrl, label: s.facebook, Icon: Facebook, style: 'social-facebook' },
              { href: instagramUrl, label: s.instagram, Icon: Instagram, style: 'social-instagram' },
            ].map(({ href, label, Icon, style }) => (
              <a key={href} href={href} target="_blank" rel="noreferrer" aria-label={t(label)} title={t(label)} className={`${style} focus-ring flex h-9 w-9 sm:h-11 sm:w-auto shrink-0 items-center justify-center gap-2 rounded-full border sm:px-2.5 text-sm font-bold shadow-sm transition-all hover:-translate-y-0.5`}><Icon size={18} /><span className="hidden lg:inline">{t(label)}</span></a>
            ))}
            <WhatsAppLink aria-label="WhatsApp" title="WhatsApp" data-testid="link-social-whatsapp-header" className="social-whatsapp focus-ring flex h-9 w-9 sm:h-11 sm:w-auto shrink-0 items-center justify-center gap-2 rounded-full border sm:px-2.5 text-sm font-bold shadow-sm transition-all hover:-translate-y-0.5"><MessageCircle size={18} /><span className="hidden lg:inline">{t(s.orderNow)}</span></WhatsAppLink>
            <a href={mapUrl} target="_blank" rel="noreferrer" aria-label={t(s.map)} title={t(s.map)} data-testid="link-social-location-header" className="social-location location-pill focus-ring flex h-9 w-9 sm:h-11 sm:w-auto shrink-0 items-center justify-center gap-2 rounded-full border sm:ps-2 sm:pe-4 text-sm font-extrabold"><span className="location-pill-icon"><MapPin size={16} /></span><span className="hidden sm:inline">{t(s.map)}</span></a>
            <AccountButton />
            <button onClick={() => setCartOpen(true)} className="focus-ring relative flex h-9 w-9 items-center justify-center gap-1 rounded-full border border-white/10 bg-[#111] sm:h-10 sm:w-auto sm:px-2.5" aria-label={t(s.openCart)}><ShoppingCart size={18} className="text-[#f3cf82]" /><span className="hidden text-xs font-extrabold text-[#f3cf82] sm:inline">{t(s.cart)}</span>{cart.length > 0 && <span className="absolute -end-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e4b95f] px-1 text-[10px] font-bold text-black">{cart.reduce((sum, item) => sum + item.count, 0)}</span>}</button>
            <button className="focus-ring flex h-9 w-9 items-center justify-center rounded-full border border-white/10 sm:h-10 sm:w-10 2xl:hidden" onClick={() => setMenu(!menu)} aria-label={t(menu ? s.closeMenu : s.openMenu)}>{menu ? <X /> : <Menu />}</button>
          </div>
        </div>
        {menu && <nav className="border-t border-white/5 bg-[#050505] px-5 pb-5 2xl:hidden" aria-label={t(s.mobileNav)}>{nav.map(item => <a key={item.href + t(item.label)} href={item.href} onClick={() => { if (item.filter) setFilter(item.filter); setMenu(false); }} className="focus-ring block border-b border-white/5 py-3 font-bold text-[#f4db9a]">{t(item.label)}</a>)}</nav>}
      </header>

      {/* The top of the home page: the shop's title, and every honey passing by then standing on the shop shelves. */}
      <section className="shop-hero shop-hero-photo relative overflow-hidden text-[#f7e4b5]">
        <HoneyBackdrop />
        <FlyingBees />
        <div dir={dir} className="shelf-grid relative z-10 mx-auto max-w-7xl px-5 lg:px-10">
          <div className="shelf-intro">
            <h1 className="hero-tagline"><span className="hero-brand">{heroWords(t(s.brand), 0)}</span><span className="block">{heroWords(t(s.heroSub), 2)}</span></h1>
            <p className="hero-sub">{t(s.heroCopy)}</p>
          </div>
          <HoneyStage />
          <div className="shelf-aside">
            <YearEndOffer onOrder={() => setGiftOpen(true)} />
            <div className="hero-actions">
              <a href={googleReviewsUrl} target="_blank" rel="noreferrer" className="google-review-button glass-button focus-ring inline-flex items-center gap-2 rounded-full border px-5 py-3 font-bold"><Star size={18} fill="currentColor" className="text-[#f0c56d]" aria-hidden="true" />{t(s.googleReviews)}</a>
            </div>
            <ul className="hero-benefits">
              <li><span className="hero-tick"><Check size={14} strokeWidth={3} aria-hidden="true" /></span>{t(text('عسل طبيعي ١٠٠٪ من أجود الأنواع', '100% natural honey, carefully selected'))}</li>
              <li><span className="hero-tick"><Check size={14} strokeWidth={3} aria-hidden="true" /></span>{t(text('مفحوص بالمختبر ومختوم من نقابة النحالين', 'Lab tested and sealed by the beekeepers association'))}</li>
              <li><span className="hero-tick"><Check size={14} strokeWidth={3} aria-hidden="true" /></span>{t(text('توصيل لكل محافظات الأردن بدينارين', 'Delivery to every city in Jordan for 2 JOD'))}</li>
              <li><span className="hero-tick"><Check size={14} strokeWidth={3} aria-hidden="true" /></span>{t(text('توصيل مجاني للزرقاء الجديدة، وللطلبات من 30 دينار وفوق', 'Free delivery in New Zarqa, and on orders of 30 JOD or more'))}</li>
            </ul>
            <p lang="ar" dir="rtl" className="hero-verse-line font-quran">﴿فِيهِ شِفَاءٌ لِلنَّاسِ﴾</p>
            {language === 'en' && <p className="-mt-1 text-sm italic text-[#e9d6a8]">{t(s.quranTranslation)}</p>}
            <a href="https://www.jbka.org.jo/JBKA/showResult.php?id=NDAyNDI5OTk4ODA3MDIyNzg" target="_blank" rel="noopener noreferrer" className="hero-proof focus-ring">
              <span className="hero-proof-seal"><img src="/images/quality-seal-preview.webp" alt="" decoding="async" /></span>
              <span><strong>{t(text('ختم الفحص المخبري', 'Lab test seal'))}</strong><small>{t(text('نقابة النحالين الأردنيين', 'Jordanian Beekeepers Association'))}</small></span>
            </a>
            <span dir="ltr" className="hero-domain">www.honeynaqaa.com</span>
          </div>
        </div>
      </section>
      <nav className="hero-quick-strip px-5" aria-label={t(s.quickBrowse)}>
        <div className="mx-auto grid max-w-md grid-cols-3 gap-2">
          {[
            { key: 'honey' as FilterKey, label: s.honey, image: productThumbnail(products[0].id) },
            { key: 'bee' as FilterKey, label: s.beeProducts, image: productThumbnail('royal-jelly') },
            { key: 'dermoder' as FilterKey, label: s.dermoder, image: productThumbnail(products.find(product => product.category === 'dermoder')!.id) },
          ].map(item => <a key={item.key} href="#products" onClick={() => setFilter(item.key)} data-testid={`link-quick-category-${item.key}`} className="quick-category focus-ring flex flex-col items-center gap-2 rounded-2xl border p-2.5 text-center text-xs font-bold transition-colors hover:-translate-y-0.5 sm:text-sm"><img src={item.image} alt="" decoding="async" fetchPriority="low" className="h-14 w-full rounded-lg object-contain" /><span>{t(item.label)}</span></a>)}
        </div>
      </nav>

      <Honeycomb onAdd={addLine} />

      <Offers onAdd={bundle => addLine(bundle.id, BUNDLE_KEY)} />

      <ProductCatalog filter={filter} setFilter={setFilter} favorites={favorites} onFavorite={toggleFavorite} onAdd={add} />

      <section id="our-shop" className="border-t border-white/5 px-5 py-20 text-[#f4e1b4] lg:px-10 lg:py-28"><div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[.9fr_1.1fr]"><div className="order-2 grid grid-cols-2 gap-4 lg:order-1"><div className="relative col-span-2 overflow-hidden rounded-[2rem] border border-white/10 bg-[#0a0a0a] p-2"><img src={galleryPreview(gallery[3].src)} loading="lazy" decoding="async" alt={t(gallery[3].label)} className="h-[300px] w-full rounded-[1.2rem] object-cover sm:h-[390px]" /><span className="absolute bottom-7 end-7 rounded-full bg-black/80 px-4 py-2 text-xs font-bold text-[#e0af4c]">{t(s.insideShop)}</span></div><img src={galleryPreview(gallery[4].src)} loading="lazy" decoding="async" alt={t(gallery[4].label)} className="h-36 w-full rounded-2xl border border-white/10 object-cover sm:h-48" /><img src={galleryPreview(gallery[5].src)} loading="lazy" decoding="async" alt={t(gallery[5].label)} className="h-36 w-full rounded-2xl border border-white/10 object-cover sm:h-48" /></div>
        <div className="order-1 lg:order-2"><span className="mb-4 block text-xs font-extrabold tracking-[.2em] text-[#e0af4c]">{t(s.shopEyebrow)}</span><h2 className="font-display text-4xl leading-tight text-white sm:text-6xl">{t(s.fromShelves)}<br /><span className="text-[#f5d994]">{t(s.toHomes)}</span></h2><p className="mt-7 max-w-xl text-lg leading-9 text-zinc-300">{t(s.shopCopy)}</p><div className="mt-9 grid grid-cols-2 gap-4 border-t border-white/10 pt-7"><div><strong className="block font-display text-2xl text-[#e6b54d]">{t(s.realPhotos)}</strong><span className="text-sm text-zinc-400">{t(s.directShop)}</span></div><div><strong className="block font-display text-2xl text-[#e6b54d]">{t(s.yourChoice)}</strong><span className="text-sm text-zinc-400">{t(s.kiloLess)}</span></div></div><a href="#gallery" className="focus-ring mt-10 inline-flex items-center gap-3 border-b border-[#e1b34f]/50 pb-2 font-bold text-[#f2cc7d]">{t(s.viewPlace)} <ArrowForward size={18} /></a></div></div></section>

      <section id="gallery" className="px-5 py-20 text-[#f1dfb5] lg:px-10 lg:py-28"><div className="mx-auto max-w-7xl"><div className="mb-12 flex items-end justify-between"><div><span className="mb-3 block text-xs font-extrabold tracking-[.2em] text-[#d5a955]">{t(s.galleryEyebrow)}</span><h2 className="font-display text-4xl text-white sm:text-5xl">{t(s.insidePure)}</h2></div><a href="#our-shop" className="focus-ring hidden rounded-full border border-white/10 px-5 py-2 text-sm font-bold text-zinc-300 lg:inline-flex">{t(s.backShop)}</a></div><div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3">{gallery.map((item, index) => <button key={item.src} onClick={() => setLightbox({ items: gallery, index })} aria-label={`${t(s.enlarge)} ${t(item.label)}`} className="focus-ring group relative aspect-[4/3] overflow-hidden rounded-[1.25rem] border border-white/10 bg-black"><img src={galleryPreview(item.src)} decoding="async" alt={t(item.label)} className="h-full w-full object-cover opacity-80 transition-transform group-hover:scale-105 group-hover:opacity-100" loading="lazy" /><span className="absolute inset-x-4 bottom-4 text-center font-display text-sm text-white opacity-0 group-hover:opacity-100">{t(item.label)}</span></button>)}</div></div></section>

      <section id="location" className="border-t border-white/5 bg-[#050505] px-5 py-20 text-[#f1dfb5] lg:px-10 lg:py-24"><div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-2 lg:items-center"><a href={mapUrl} target="_blank" rel="noreferrer" className="group focus-ring order-2 relative block aspect-video overflow-hidden rounded-[2rem] border border-white/10 bg-[#111] p-2 lg:order-1"><img src={galleryPreview(gallery[0].src)} loading="lazy" decoding="async" alt={t(gallery[0].label)} className="h-full w-full rounded-[1.4rem] object-cover opacity-80 group-hover:opacity-100" /><span className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 group-hover:opacity-100"><span className="flex items-center gap-2 rounded-full bg-[#e0af4c] px-6 py-3 font-bold text-black">{t(s.googleMaps)} <MapPin size={18} /></span></span></a><div className="order-1 lg:order-2"><span className="mb-3 block text-xs font-extrabold tracking-[.2em] text-[#d5a955]">{t(s.visitEyebrow)}</span><h2 className="font-display text-4xl text-white sm:text-5xl">{t(s.visit)}</h2><p className="mt-5 max-w-lg text-lg leading-8 text-zinc-300">{t(s.visitCopy)}</p><p className="mt-5 max-w-lg text-lg font-bold leading-8 text-[#f5db9d]">{t(s.shopAddress)}<br />{t(s.openHours)}</p><a href={mapUrl} target="_blank" rel="noreferrer" className="focus-ring mt-8 inline-flex items-center gap-3 rounded-xl border border-white/10 bg-black/50 px-6 py-3 font-bold text-[#f5db9d]">{t(s.directions)} <MapPin size={18} /></a></div></div></section>

      <footer id="contact" className="border-t border-white/10 bg-black px-5 pb-8 pt-20 text-[#dfb875] lg:px-10"><div className="mx-auto max-w-7xl"><div className="grid gap-12 border-b border-white/10 pb-12 lg:grid-cols-4"><div className="lg:col-span-2"><BrandMark /><p className="mt-6 max-w-sm text-sm leading-7 text-zinc-400">{t(s.footerCopy)}</p><div className="mt-8 flex flex-wrap gap-3"><a href={facebookUrl} target="_blank" rel="noreferrer" aria-label={t(s.facebook)} className="social-facebook focus-ring flex items-center gap-2 rounded-full border px-4 py-2.5 font-bold"><Facebook size={18} /><span>{t(s.facebook)}</span></a><a href={instagramUrl} target="_blank" rel="noreferrer" aria-label={t(s.instagram)} className="social-instagram focus-ring flex items-center gap-2 rounded-full border px-4 py-2.5 font-bold"><Instagram size={18} /><span>{t(s.instagram)}</span></a><WhatsAppLink aria-label="WhatsApp" className="social-whatsapp focus-ring flex items-center gap-2 rounded-full border px-4 py-2.5 font-bold"><MessageCircle size={18} /><span>WhatsApp</span></WhatsAppLink></div></div><div><strong className="mb-6 block font-display text-lg text-white">{t(s.quickLinks)}</strong><nav className="flex flex-col gap-4 text-sm text-zinc-400">{nav.slice(0, 4).map(item => <a key={item.href + t(item.label)} href={item.href} onClick={() => item.filter && setFilter(item.filter)}>{t(item.label)}</a>)}<a href="/products/">{t(text('كل المنتجات والأسعار', 'All products and prices'))}</a><a href="/articles/honey-prices-jordan/">{t(text('أسعار العسل في الأردن', 'Honey prices in Jordan'))}</a><a href="/articles/">{t(text('مقالات عن العسل', 'Honey articles'))}</a><a href="/zarqa/">{t(text('محلنا في الزرقاء', 'Our shop in Zarqa'))}</a><a href="/delivery/">{t(text('التوصيل لكل المحافظات', 'Delivery across Jordan'))}</a><a href="/faq/">{t(text('أسئلة شائعة', 'FAQ'))}</a></nav></div><div><strong className="mb-6 block font-display text-lg text-white">{t(s.reachUs)}</strong><div className="flex flex-col gap-4 text-sm text-zinc-400"><WhatsAppLink className="flex items-center gap-3"><MessageCircle size={16} />{t(s.orderWhatsapp)}</WhatsAppLink><a href={`tel:${phone}`} className="focus-ring flex items-center gap-3"><Phone size={16} /><span dir="ltr">+{phone}</span></a><a href={mapUrl} target="_blank" rel="noreferrer" className="focus-ring flex items-center gap-3"><MapPin size={16} />{t(s.map)}</a><p>{t(s.shopAddress)}</p><p>{t(s.openHours)}</p></div></div></div><p className="mt-8 text-xs text-zinc-500">{t(s.rights)} &copy; {new Date().getFullYear()} {t(s.brand)}.</p></div></footer>
      {lightbox && <Lightbox items={lightbox.items} index={lightbox.index} close={() => setLightbox(null)} setIndex={index => setLightbox({ ...lightbox, index })} />}
    </main>
  );
}

function NotFound() {
  const { t, s, dir } = useI18n();
  return <div dir={dir} className="flex min-h-screen flex-col items-center justify-center bg-[#050505] p-5 text-center text-white"><BrandMark /><h1 className="mt-8 font-display text-3xl">{t(s.notFound)}</h1><p className="mt-4 text-zinc-400">{t(s.notFoundCopy)}</p><a href="/" className="honey-button mt-8 rounded-xl bg-[#d69b39] px-6 py-3 font-extrabold text-black">{t(s.home)}</a></div>;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}><ErrorBoundary><LanguageProvider><TooltipProvider>
      <Switch>
        <Route path="/"><AccountProvider><Home /></AccountProvider></Route>
        <Route path="/order/:code">{params => <OrderStatusPage code={params.code} />}</Route>
        <Route path="/admin"><Suspense fallback={null}><AdminPage /></Suspense></Route>
        <Route component={NotFound} />
      </Switch>
    </TooltipProvider><Toaster /></LanguageProvider></ErrorBoundary></QueryClientProvider>
  );
}