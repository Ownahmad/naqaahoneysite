import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Facebook, HelpCircle, Instagram, MapPin, MessageCircle, Phone, Search, ShoppingCart, Truck, X } from 'lucide-react';
import { text, useI18n } from '@/i18n';
import { productPath, productThumbnail, products, sizePrice, studioShots } from './products';
import { buzz, CopyButton, useLeave } from './button-effects';
import './mobile-nav.css';

type Localized = ReturnType<typeof text>;
export type DockLink = { href: string; label: Localized; onSelect?: () => void };

/** Arabic search folding: ignore harakat, alef forms, ta marbuta/ha and alef maqsura/ya, so "عسل السدر" finds "عسل سِدر". */
const fold = (value: string) => value.toLowerCase()
  .replace(/[ً-ٰٟـ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/(^|\s)ال/g, '$1')
  .replace(/\s+/g, ' ').trim();

function SearchSheet({ close, leaving }: { close: () => void; leaving: boolean }) {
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
    <div dir={dir} className={`mobile-sheet fixed inset-0 z-50 flex flex-col justify-end md:hidden ${leaving ? 'is-leaving' : ''}`} role="dialog" aria-modal="true" aria-label={t(text('ابحث عن منتج', 'Search products'))} inert={leaving}>
      <div className="mobile-sheet-backdrop absolute inset-0 bg-[rgb(20_12_4/.55)] backdrop-blur-sm" onClick={close} aria-hidden="true" />
      <div className="mobile-sheet-panel relative flex max-h-[80vh] flex-col rounded-t-3xl bg-[#fffaf0] text-[#3b2a17] shadow-2xl">
        <div className="flex-1 overflow-y-auto overscroll-contain p-3">
          {results.length === 0
            ? <p className="p-6 text-center text-sm text-[#7a6446]">{t(text('ما لقينا منتج بهالاسم. جرّب كلمة ثانية أو اسألنا على واتساب.', 'No product matches. Try another word or ask us on WhatsApp.'))}</p>
            : <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">{results.map(product => {
              const cheapest = Math.min(...product.quantities.map(item => sizePrice(product, item)));
              return <li key={product.id}><a href={productPath(product.id)} className="focus-ring flex items-center gap-3 rounded-2xl bg-white p-2 shadow-sm active:scale-[.98]">
                <img src={productThumbnail(product.id)} alt={t(product.name)} loading="lazy" decoding="async" className={`h-14 w-14 shrink-0 rounded-xl object-contain${studioShots[product.id] ? ' mix-blend-multiply' : ''}`} />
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
 * Phone-only bottom bar: a floating pill that shrinks while scrolling down (labels tuck away), grows into the full menu,
 * and keeps search, WhatsApp and the cart under the thumb. Desktop keeps the header and floating cart.
 */
export function MobileDock({ links, cartCount, cartBump, openCart, whatsappHref, facebookUrl, instagramUrl, mapUrl, phone }: { links: DockLink[]; cartCount: number; cartBump: number; openCart: () => void; whatsappHref: string; facebookUrl: string; instagramUrl: string; mapUrl: string; phone: string }) {
  const { t, dir } = useI18n();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [order, setOrder] = useState(false);
  const searchSheet = useLeave(search);
  // 1. Shrinks while scrolling down to read, comes back the moment the visitor scrolls up.
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY, delta = y - last;
      if (Math.abs(delta) < 6) return;
      setCompact(y > 140 && delta > 0);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (!menu && !order) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setMenu(false); setOrder(false); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menu, order]);
  const extras: DockLink[] = [
    { href: '/articles/', label: text('مقالات عن العسل', 'Honey articles') },
    { href: '/delivery/', label: text('التوصيل لكل المحافظات', 'Delivery across Jordan') },
    { href: '/faq/', label: text('أسئلة شائعة', 'FAQ') },
  ];
  const extraIcons = [BookOpen, Truck, HelpCircle];
  const item = 'dock-item focus-ring';
  return (
    <>
      {searchSheet.mounted && <SearchSheet close={() => setSearch(false)} leaving={searchSheet.leaving} />}
      {/* The page dims with the menu and clears with it. */}
      <div className={`dock-dim fixed inset-0 z-40 bg-[rgb(20_12_4/.5)] md:hidden ${menu || order ? 'is-on' : ''}`} onClick={() => { setMenu(false); setOrder(false); }} aria-hidden="true" />
      <div dir={dir} className={`mobile-dock fixed inset-x-0 bottom-0 z-40 md:hidden ${menu ? 'mobile-dock-open' : ''} ${compact && !menu && !order ? 'mobile-dock-compact' : ''}`}>
        <nav className="mobile-dock-shell" aria-label={t(text('تنقل سريع', 'Quick navigation'))}>
          {/* The menu opens upward out of the bar instead of covering the page. */}
          <div className="mobile-dock-menu" aria-hidden={!menu} inert={!menu}><div>
            <ul className="dock-menu-list">
              {links.map(link => <li key={link.href + t(link.label)}><a href={link.href} onClick={() => { link.onSelect?.(); setMenu(false); }} className="focus-ring">{t(link.label)}</a></li>)}
              {extras.map((link, index) => { const Icon = extraIcons[index]; return <li key={link.href}><a href={link.href} className="focus-ring"><Icon size={17} aria-hidden="true" />{t(link.label)}</a></li>; })}
            </ul>
            <div className="dock-menu-social">
              <CopyButton className="dock-copy" text={phone} label={t(text(`انسخ رقم المحل ${phone}`, `Copy shop number ${phone}`))} copiedLabel={t(text('تم نسخ الرقم', 'Number copied'))} />
              <a href={mapUrl} target="_blank" rel="noreferrer" className="focus-ring"><MapPin size={16} aria-hidden="true" />{t(text('موقع المحل', 'Shop location'))}</a>
              <a href={facebookUrl} target="_blank" rel="noreferrer" className="focus-ring"><Facebook size={16} aria-hidden="true" />{t(text('فيسبوك', 'Facebook'))}</a>
              <a href={instagramUrl} target="_blank" rel="noreferrer" className="focus-ring"><Instagram size={16} aria-hidden="true" />{t(text('إنستجرام', 'Instagram'))}</a>
            </div>
          </div></div>
          <div className="mobile-dock-bar">
            <button type="button" onClick={() => { buzz(8); setOrder(false); setMenu(open => !open); }} aria-expanded={menu} className={item}>
              <span className={`morph-burger ${menu ? 'is-open' : ''}`} aria-hidden="true"><i /><i /><i /></span><span>{t(menu ? text('إغلاق', 'Close') : text('القائمة', 'Menu'))}</span>
            </button>
            <button type="button" onClick={() => { buzz(8); setMenu(false); setOrder(false); setSearch(true); }} className={item}>
              <Search size={22} aria-hidden="true" /><span>{t(text('بحث', 'Search'))}</span>
            </button>
            <a href="#products" onClick={() => { buzz(8); setMenu(false); setOrder(false); }} className={item}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 3h8M9 3v2.5C6.5 6.5 5 8.6 5 11v7a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-7c0-2.4-1.5-4.5-4-5.5V3" /><path d="M5 13h14" /></svg><span>{t(text('المنتجات', 'Products'))}</span>
            </a>
            <div className="dock-order">
              {/* Three ways to order open upward out of the button. */}
              <ul className={`dock-order-actions ${order ? 'is-open' : ''}`} id="dock-order-actions" inert={!order}>
                <li><a href={whatsappHref} className="focus-ring"><MessageCircle size={18} aria-hidden="true" />{t(text('اطلب على واتساب', 'Order on WhatsApp'))}</a></li>
                <li><a href={`tel:+962${phone.slice(1)}`} className="focus-ring"><Phone size={18} aria-hidden="true" />{t(text('اتصل بالمحل', 'Call the shop'))}</a></li>
                <li><a href={mapUrl} target="_blank" rel="noreferrer" className="focus-ring"><MapPin size={18} aria-hidden="true" />{t(text('اتجاهات للمحل', 'Directions'))}</a></li>
              </ul>
              <button type="button" onClick={() => { buzz(8); setMenu(false); setOrder(open => !open); }} aria-expanded={order} aria-controls="dock-order-actions" className={`${item} dock-whatsapp`}>
                {order ? <X size={22} aria-hidden="true" /> : <MessageCircle size={22} aria-hidden="true" />}<span>{t(text('اطلب', 'Order'))}</span>
              </button>
            </div>
            {/* The cart is a honeycomb cell that fills with honey once something is in it. */}
            <button type="button" onClick={() => { buzz(8); setMenu(false); setOrder(false); openCart(); }} aria-label={`${t(text('السلة', 'Cart'))}: ${cartCount}`} className={`${item} dock-cart ${cartCount ? 'has-items' : ''}`}>
              <span key={cartBump} className={`dock-cell ${cartBump ? 'is-filling' : ''}`} aria-hidden="true">
                <svg viewBox="0 0 40 44"><path d="M20 2 37 11.5v21L20 42 3 32.5v-21Z" /></svg>
                <b dir="ltr">{cartCount || <ShoppingCart size={16} />}</b>
              </span>
              <span>{t(text('السلة', 'Cart'))}</span>
            </button>
          </div>
        </nav>
      </div>
    </>
  );
}
