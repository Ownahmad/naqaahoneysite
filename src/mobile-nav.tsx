import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Facebook, HelpCircle, Instagram, LayoutGrid, MapPin, MessageCircle, Search, ShoppingCart, Truck, X } from 'lucide-react';
import { text, useI18n } from '@/i18n';
import { productPath, productThumbnail, products, studioShots } from './products';
import './mobile-nav.css';

type Localized = ReturnType<typeof text>;
export type DockLink = { href: string; label: Localized; onSelect?: () => void };

/** True while the visitor is scrolling down the page (past the header), so the dock can shrink out of the way. */
function useScrollingDown() {
  const [down, setDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      setDown(y > last && y > 160); // React skips the render when the value is unchanged
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return down;
}

/** Arabic search folding: ignore harakat, alef forms, ta marbuta/ha and alef maqsura/ya, so "عسل السدر" finds "عسل سِدر". */
const fold = (value: string) => value.toLowerCase()
  .replace(/[ً-ٰٟـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/(^|\s)ال/g, '$1')
  .replace(/\s+/g, ' ').trim();

function SearchSheet({ close }: { close: () => void }) {
  const { t, money, dir } = useI18n();
  const [query, setQuery] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    input.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey); document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [close]);
  const results = useMemo(() => {
    const words = fold(query).split(' ').filter(Boolean);
    if (!words.length) return products;
    return products.filter(product => {
      const haystack = fold([product.name.ar, product.name.en, product.description.ar, product.description.en].join(' '));
      return words.every(word => haystack.includes(word));
    });
  }, [query]);
  return (
    <div dir={dir} className="mobile-sheet fixed inset-0 z-50 flex flex-col justify-end md:hidden" role="dialog" aria-modal="true" aria-label={t(text('ابحث عن منتج', 'Search products'))}>
      <div className="absolute inset-0 bg-[rgb(20_12_4/.55)] backdrop-blur-sm" onClick={close} aria-hidden="true" />
      <div className="mobile-sheet-panel relative flex max-h-[80vh] flex-col rounded-t-3xl bg-[#fffaf0] text-[#3b2a17] shadow-2xl">
        <div className="flex-1 overflow-y-auto overscroll-contain p-3">
          {results.length === 0
            ? <p className="p-6 text-center text-sm text-[#7a6446]">{t(text('ما لقينا منتج بهالاسم. جرّب كلمة ثانية أو اسألنا على واتساب.', 'No product matches. Try another word or ask us on WhatsApp.'))}</p>
            : <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">{results.map(product => {
              const cheapest = Math.min(...product.quantities.map(item => product.price * item.multiplier));
              return <li key={product.id}><a href={productPath(product.id)} className="focus-ring flex items-center gap-3 rounded-2xl bg-white p-2 shadow-sm active:scale-[.98]">
                <img src={productThumbnail(product.id)} alt="" loading="lazy" decoding="async" className={`h-14 w-14 shrink-0 rounded-xl object-contain${studioShots[product.id] ? ' mix-blend-multiply' : ''}`} />
                <span className="min-w-0 flex-1"><strong className="block truncate font-bold">{t(product.name)}</strong><span className="block truncate text-xs text-[#7a6446]">{t(product.description)}</span></span>
                <span className="shrink-0 text-end text-sm font-extrabold text-[#9a6514]">{product.quantities.length > 1 && <small className="block text-[10px] font-bold text-[#7a6446]">{t(text('يبدأ من', 'from'))}</small>}{money(Number(cheapest.toFixed(2)))}</span>
              </a></li>;
            })}</ul>}
        </div>
        {/* The search field sits at the bottom, right under the thumb. */}
        <div className="flex items-center gap-2 border-t border-[#ead9b8] p-3 pb-[calc(12px+env(safe-area-inset-bottom,0px))]">
          <label className="flex flex-1 items-center gap-2 rounded-full border border-[#d69b39]/50 bg-white px-4 py-3">
            <Search size={18} className="shrink-0 text-[#b77c24]" aria-hidden="true" />
            <input ref={input} type="search" enterKeyHint="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={t(text('ابحث: سدر، حبة البركة، غذاء ملكات…', 'Search: sidr, black seed, royal jelly…'))} aria-label={t(text('ابحث عن منتج', 'Search products'))} className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-[#a8916c]" />
          </label>
          <button type="button" onClick={close} className="focus-ring grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#3b2a17] text-white" aria-label={t(text('إغلاق', 'Close'))}><X size={20} /></button>
        </div>
      </div>
    </div>
  );
}

/**
 * Phone-only bottom bar: a floating pill that shrinks while scrolling down, grows into the full menu,
 * and keeps search, WhatsApp and the cart under the thumb. Desktop keeps the header and floating cart.
 */
export function MobileDock({ links, cartCount, cartBump, openCart, whatsappHref, facebookUrl, instagramUrl, mapUrl }: { links: DockLink[]; cartCount: number; cartBump: number; openCart: () => void; whatsappHref: string; facebookUrl: string; instagramUrl: string; mapUrl: string }) {
  const { t, dir } = useI18n();
  const scrollingDown = useScrollingDown();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [tapped, setTapped] = useState<{ key: string; n: number }>({ key: '', n: 0 });
  const tap = (key: string) => setTapped(current => ({ key, n: current.n + 1 }));
  const iconClass = (key: string) => tapped.key === key ? 'dock-icon dock-icon-tapped' : 'dock-icon';
  const compact = scrollingDown && !menu;
  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setMenu(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menu]);
  const extras: DockLink[] = [
    { href: '/articles/', label: text('مقالات عن العسل', 'Honey articles') },
    { href: '/delivery/', label: text('التوصيل لكل المحافظات', 'Delivery across Jordan') },
    { href: '/faq/', label: text('أسئلة شائعة', 'FAQ') },
  ];
  const extraIcons = [BookOpen, Truck, HelpCircle];
  const item = 'focus-ring flex flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-bold leading-none';
  return (
    <>
      {search && <SearchSheet close={() => setSearch(false)} />}
      {menu && <div className="fixed inset-0 z-40 bg-[rgb(20_12_4/.45)] backdrop-blur-[2px] md:hidden" onClick={() => setMenu(false)} aria-hidden="true" />}
      <div dir={dir} className={`mobile-dock fixed inset-x-3 z-40 md:hidden ${compact ? 'mobile-dock-compact' : ''} ${menu ? 'mobile-dock-open' : ''}`}>
        <nav className="mobile-dock-shell mx-auto max-w-md overflow-hidden border border-[#d69b39]/30 bg-[#1b130b]/95 text-[#f4dca4] shadow-[0_12px_32px_rgba(40,25,8,.35)] backdrop-blur-md" aria-label={t(text('تنقل سريع', 'Quick navigation'))}>
          {/* The menu grows up out of the bar instead of covering the page. */}
          <div className="mobile-dock-menu" aria-hidden={!menu} inert={!menu}><div>
            <div><div className="grid grid-cols-2 gap-1.5 p-3 pb-1">
              {links.map(link => <a key={link.href + t(link.label)} href={link.href} onClick={() => { link.onSelect?.(); setMenu(false); }} className="focus-ring rounded-2xl bg-white/5 px-3 py-3 text-sm font-bold active:bg-white/10">{t(link.label)}</a>)}
              {extras.map((link, index) => { const Icon = extraIcons[index]; return <a key={link.href} href={link.href} className="focus-ring flex items-center gap-2 rounded-2xl bg-white/5 px-3 py-3 text-sm font-bold active:bg-white/10"><Icon size={16} className="shrink-0 text-[#e4b95f]" aria-hidden="true" />{t(link.label)}</a>; })}
            </div></div>
            <div><div className="flex items-center justify-center gap-2 px-3 pb-2 pt-1">
              <a href={facebookUrl} target="_blank" rel="noreferrer" aria-label="Facebook" className="focus-ring grid h-10 w-10 place-items-center rounded-full bg-[#1877f2] text-white"><Facebook size={18} /></a>
              <a href={instagramUrl} target="_blank" rel="noreferrer" aria-label="Instagram" className="focus-ring grid h-10 w-10 place-items-center rounded-full bg-gradient-to-tr from-[#f9a03f] via-[#e1306c] to-[#833ab4] text-white"><Instagram size={18} /></a>
              <a href={mapUrl} target="_blank" rel="noreferrer" className="focus-ring flex h-10 items-center gap-1.5 rounded-full bg-[#ea4335] px-4 text-sm font-bold text-white"><MapPin size={16} />{t(text('موقع المحل', 'Shop location'))}</a>
            </div></div></div>
          </div>
          <div className="mobile-dock-bar grid grid-cols-5 items-center">
            <button type="button" onClick={() => { tap('menu'); setMenu(open => !open); }} aria-expanded={menu} aria-label={t(menu ? text('إغلاق القائمة', 'Close menu') : text('القائمة', 'Menu'))} className={item}>
              <span key={tapped.key === 'menu' ? tapped.n : 'menu'} className={iconClass('menu')}>{menu ? <X size={21} /> : <LayoutGrid size={21} />}</span><span className="dock-label">{t(text('القائمة', 'Menu'))}</span>
            </button>
            <button type="button" onClick={() => { tap('search'); setMenu(false); setSearch(true); }} aria-label={t(text('ابحث عن منتج', 'Search products'))} className={item}>
              <span key={tapped.key === 'search' ? tapped.n : 'search'} className={iconClass('search')}><Search size={21} /></span><span className="dock-label">{t(text('بحث', 'Search'))}</span>
            </button>
            <a href={whatsappHref} onClick={() => tap('wa')} aria-label="WhatsApp" className={`${item} mobile-dock-whatsapp`}>
              <span key={tapped.key === 'wa' ? tapped.n : 'wa'} className={`${iconClass('wa')} grid place-items-center rounded-full bg-[#25d366] text-white`}><MessageCircle size={22} /></span><span className="dock-label">{t(text('اطلب', 'Order'))}</span>
            </a>
            <a href="#products" onClick={() => { tap('products'); setMenu(false); }} className={item}>
              <span key={tapped.key === 'products' ? tapped.n : 'products'} className={iconClass('products')}><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3h8M9 3v2.5C6.5 6.5 5 8.6 5 11v7a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-7c0-2.4-1.5-4.5-4-5.5V3" /><path d="M5 13h14" /></svg></span><span className="dock-label">{t(text('المنتجات', 'Products'))}</span>
            </a>
            <button type="button" onClick={() => { tap('cart'); setMenu(false); openCart(); }} aria-label={t(text('افتح السلة', 'Open cart'))} className={item}>
              <span key={`${tapped.key === 'cart' ? tapped.n : 'cart'}-${cartBump}`} className={`${iconClass('cart')}${cartBump ? ' dock-icon-tapped' : ''} relative`}>
                <ShoppingCart size={21} />
                {cartCount > 0 && <span className="absolute -end-2.5 -top-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#e4b95f] px-1 text-[10px] font-extrabold text-black" dir="ltr">{cartCount}</span>}
              </span><span className="dock-label">{t(text('السلة', 'Cart'))}</span>
            </button>
          </div>
        </nav>
      </div>
    </>
  );
}
