import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { OutputBundle } from 'rollup';
import type { Plugin } from 'vite';
import { deliveryRule, products, productPath, sizePrice, studioShots, type Product } from './src/products';
import { productDetails } from './src/product-details';
import { articles, articlePath, type Article, type ArticleLink, type ArticleSection } from './src/articles';
import { closeProducts, delivery, hours, longTexts, origins, pageMeta, returns, tested } from './src/seo';

const site = 'https://honeynaqaa.com';
const phone = '0782307118';
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]!));
// The page shows the light webp copy; og:image and the sitemap keep the original jpg for link previews.
const largeImage = (src: string) => src.replace(/\.(jpe?g|png)$/i, '-large.webp');

type ModelEntry = { height: number; radius: number; profile: [number, number][]; top: boolean };

function renderProduct(product: Product, script: string, model: ModelEntry | undefined, viewerFiles: string[] = []) {
  const url = site + productPath(product.id);
  const details = productDetails[product.id];
  const shot = studioShots[product.id];
  const photo = shot ? `/images/spin/${product.id}-main.webp` : largeImage(product.image);
  const image = site + (shot ? photo : product.image);
  const name = escapeHtml(product.name.ar);
  const meta = pageMeta[productPath(product.id)];
  const title = meta ? escapeHtml(meta.title) : details ? `${name} | فوائده وسعره | عسل النقاء` : `${name} | عسل النقاء`;
  const summary = details ? `${product.description.ar} ${details.benefits.join('، ')}.` : product.description.ar;
  const description = escapeHtml(meta?.description ?? summary);
  // The long text's prices are the product's own, so they can never disagree with the size buttons.
  const priceOf = (key: string) => { const size = product.quantities.find(quantity => quantity.key === key); if (!size) throw new Error(`${product.id} has no size "${key}" for its long text.`); return String(sizePrice(product, size)); };
  const fill = (value: string) => escapeHtml(value.replace(/\{(\w+)\}/g, (_, key: string) => priceOf(key)));
  const long = longTexts[product.id];
  const options = product.quantities.map(quantity => ({
    key: quantity.key,
    label: quantity.grams.ar === quantity.label.ar ? quantity.label.ar : `${quantity.label.ar} (${quantity.grams.ar})`,
    price: sizePrice(product, quantity),
  }));
  const defaultKey = product.quantities.find(quantity => quantity.key === 'half')?.key ?? product.quantities[0].key;
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name.ar,
    alternateName: product.name.en,
    description: long && 'text' in long[0] ? long[0].text : details ? `${details.about} ${details.benefits.join('، ')}.` : product.description.ar,
    image: [image, site + product.image],
    sku: product.id,
    url,
    brand: { '@type': 'Brand', name: 'عسل النقاء' },
    ...(details ? { keywords: details.keywords.join('، ') } : {}),
    offers: options.map(option => ({
      '@type': 'Offer',
      name: option.label,
      price: option.price,
      priceCurrency: 'JOD',
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      url,
      seller: { '@type': 'Store', '@id': `${site}/#store`, name: 'عسل النقاء' },
      ...offerPolicies(),
    })),
  };
  const sizes = options.map(option => `<label class="size"><input type="radio" name="size" value="${escapeHtml(option.key)}" data-label="${escapeHtml(option.label)}"${option.key === defaultKey ? ' checked' : ''}><span><bdi>${escapeHtml(option.label)}</bdi><strong><bdi>${option.price}</bdi> د.أ</strong></span></label>`).join('\n          ');
  const modelJson = model ? JSON.stringify({
    height: model.height, radius: model.radius, profile: model.profile,
    wrap: `/models/${product.id}-wrap.webp`, ...(model.top ? { top: `/models/${product.id}-top.webp` } : {}),
    lite: { wrap: `/models/lite/${product.id}-wrap.webp`, ...(model.top ? { top: `/models/lite/${product.id}-top.webp` } : {}) },
  }).replace(/</g, '\\u003c') : '';

  const viewer = model
    ? `<figure class="jar" data-jar>
      <img class="jar-poster" src="${photo}" alt="${name} من عسل النقاء" decoding="async" fetchpriority="high">
      <span class="jar-hint" aria-hidden="true">اسحب لتلف العبوة ٣٦٠°</span>
      <span class="jar-badge" aria-hidden="true">3D</span>
    </figure>
    <script type="application/json" id="jar-model">${modelJson}</script>`
    : `<img class="product-photo${shot ? ' is-studio' : ''}" src="${photo}" decoding="async" alt="${name} من عسل النقاء">`;

  const benefits = details ? `
      <section class="benefits" aria-labelledby="benefits-title">
        <h2 id="benefits-title">فوائد ${name}</h2>
        <ul>${details.benefits.map(benefit => `<li>${escapeHtml(benefit)}</li>`).join('')}</ul>
        ${long ? '' : `<p>${escapeHtml(details.about)}</p>`}
      </section>` : '';
  const story = long ? `
      <section class="story">
        ${long.map(block => 'heading' in block ? `<h2>${fill(block.heading)}</h2>` : 'list' in block ? `<ul>${block.list.map(item => `<li>${fill(item)}</li>`).join('')}</ul>` : `<p>${fill(block.text)}</p>`).join('\n        ')}
      </section>` : '';
  const origin = origins[product.id] ? `
      <section class="story">
        <h2>${/المفرق/.test(origins[product.id]) ? 'المصدر والفحص' : 'المصدر'}</h2>
        <p>${origins[product.id]}${/المفرق/.test(origins[product.id]) ? ` ${tested}` : ''}</p>
      </section>` : '';
  const close = closeProducts[product.id]?.length ? `
      <section class="article-products close-products" aria-labelledby="close-title">
        <h2 id="close-title">منتجات قد تعجبك</h2>
        <ul>${closeProducts[product.id].map(productCard).join('')}</ul>
      </section>` : '';
  // The articles about this very product first, then the ones that mention it.
  const reading = articles.filter(article => article.products.includes(product.id)).sort((a, b) => Number(b.about === product.id) - Number(a.about === product.id)).slice(0, 5);
  const related = reading.length ? `
      <section class="read-more" aria-labelledby="read-more-title">
        <h2 id="read-more-title">اقرأ أيضًا</h2>
        <ul>${reading.map(article => `<li><a href="${articlePath(article.slug)}">${escapeHtml(article.title)}</a></li>`).join('')}</ul>
      </section>` : '';
  const original = shot ? `
      <figure class="shop-photo">
        <img src="${escapeHtml(largeImage(product.image))}" loading="lazy" decoding="async" alt="تصميم ${name} من عسل النقاء${details ? ': ' + escapeHtml(details.benefits.join('، ')) : ''}">
        <figcaption>${name} من محل عسل النقاء</figcaption>
      </figure>` : '';

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  ${details ? `<meta name="keywords" content="${escapeHtml(details.keywords.join('، '))}">` : ''}
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/favicon.ico">
  <link rel="preload" as="image" href="${photo}">
  <meta property="og:type" content="product">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${image}">
  <meta property="og:url" content="${url}">
  <meta property="og:locale" content="ar_JO">
  <script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>
  <link rel="stylesheet" href="/product-page.css">
  <script type="module" src="${script}"></script>${model ? viewerFiles.map(file => `\n  <link rel="modulepreload" href="${file}">`).join('') + `\n  <link rel="preload" as="image" href="/models/lite/${product.id}-wrap.webp" crossorigin>` : ''}
</head>
<body>
  <header>
    <a class="back" href="/#products" data-back aria-label="رجوع" title="رجوع"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></a>
    <a href="/"><img src="/images/brand-logo.webp" alt="شعار عسل النقاء" width="48" height="48">عسل النقاء</a>
    <a class="to-cart" href="/?cart=open">السلة <span data-cart-count hidden>0</span></a>
  </header>
  <main>
    ${viewer}
    <div class="info">
      <nav aria-label="مسار الصفحة"><a href="/">الرئيسية</a> / <a href="/#products">المنتجات</a></nav>
      <h1>${name}</h1>
      ${details ? `<p class="tagline">${escapeHtml(details.tagline)}</p>` : ''}
      <p>${escapeHtml(product.description.ar)}</p>
      <form class="buy" data-add-to-cart data-product="${escapeHtml(product.id)}">
        <fieldset>
          <legend>اختر الحجم</legend>
          ${sizes}
        </fieldset>
        <button type="submit">أضف للسلة</button>
        <p class="added" data-cart-status hidden role="status"><span data-cart-message></span> <a href="/?cart=open">اذهب للسلة وأكمل الطلب ←</a></p>
        <p class="ship">${deliveryRule.ar}</p>
      </form>${benefits}${origin}${story}${close}${related}${original}
    </div>
  </main>
  <footer>
    <p><strong>عسل النقاء</strong>، محل عسل أردني. للتواصل والاستفسار: <a href="tel:+962${phone.slice(1)}" dir="ltr">${phone}</a></p>
    <p><a href="/#products">تصفّح كل المنتجات</a> · <a href="/articles/">مقالات عن العسل ومنتجات النحل</a></p>
  </footer>
  <div class="speed-dial" data-speed-dial>
    <ul class="speed-actions" id="speed-actions" hidden>
      <li><a class="speed-whatsapp" href="whatsapp://send?phone=962${phone.slice(1)}&amp;text=${encodeURIComponent(`السلام عليكم، بدي أسأل عن ${product.name.ar}: ${url}`)}"><span>اسأل عنه على واتساب</span><b aria-hidden="true">💬</b></a></li>
      <li><a href="tel:+962${phone.slice(1)}"><span>اتصل بالمحل</span><b aria-hidden="true">📞</b></a></li>
      <li><button type="button" data-share data-url="${url}" data-title="${name}"><span data-share-label>شارك المنتج</span><b aria-hidden="true">↗</b></button></li>
    </ul>
    <button type="button" class="speed-toggle" aria-expanded="false" aria-controls="speed-actions" aria-label="خيارات أكثر">+</button>
  </div>
</body>
</html>`;
}

// Shared page shell for the articles: same header, footer and stylesheet as the product pages.
function articleShell({ title, description, url, keywords, image, head = '', body }: { title: string; description: string; url: string; keywords?: string[]; image?: string; head?: string; body: string }) {
  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}">
  ${keywords ? `<meta name="keywords" content="${escapeHtml(keywords.join('، '))}">` : ''}
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/favicon.ico">
  <meta property="og:type" content="article">
  <meta property="og:title" content="${escapeHtml(title)}">
  <meta property="og:description" content="${escapeHtml(description)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${image ?? `${site}/images/brand-logo.webp`}">
  ${image ? '<meta name="twitter:card" content="summary_large_image">' : ''}
  <meta property="og:locale" content="ar_JO">
  ${head}
  <link rel="stylesheet" href="/product-page.css">
</head>
<body>
  <header>
    <a href="/"><img src="/images/brand-logo.webp" alt="شعار عسل النقاء" width="48" height="48">عسل النقاء</a>
    <a class="to-cart" href="/?cart=open">السلة</a>
  </header>
  ${body}
  <footer>
    <p><strong>عسل النقاء</strong>، محل عسل أردني. للتواصل والاستفسار: <a href="tel:+962${phone.slice(1)}" dir="ltr">${phone}</a></p>
    <p><a href="/#products">تصفّح كل المنتجات</a> · <a href="/articles/">كل المقالات</a></p>
  </footer>
</body>
</html>`;
}

// The shop itself, as Google Maps lists it.
const shop = {
  name: 'عسل النقاء',
  street: 'شارع الكرامة، قبل فندق الجوابرة، مقابل المركزية لشحن السيارات',
  city: 'الزرقاء الجديدة',
  region: 'الزرقاء',
  plusCode: '33VP+WVQ',
  lat: 32.0948261,
  lng: 36.0872206,
  map: 'https://maps.app.goo.gl/8Sp9F1bWEX5653xN8',
  sameAs: ['https://www.instagram.com/thepurehoney83', 'https://www.facebook.com/share/19YSRMvwz3/', 'https://maps.app.goo.gl/8Sp9F1bWEX5653xN8'],
};
// Governorates the checkout delivers to (worker/util.ts CITIES).
const deliveryCities = ['عمّان', 'الزرقاء', 'إربد', 'السلط', 'المفرق', 'جرش', 'عجلون', 'مأدبا', 'الكرك', 'الطفيلة', 'معان', 'العقبة'];

/** Delivery and returns on every offer, once the owner's real numbers are in src/seo.ts. */
const offerPolicies = () => ({
  shippingDetails: {
    '@type': 'OfferShippingDetails',
    shippingRate: { '@type': 'MonetaryAmount', value: delivery.price, currency: 'JOD' },
    shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'JO' },
  },
  ...(returns ? { hasMerchantReturnPolicy: {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'JO',
    ...(returns.days ? {
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: returns.days,
      returnMethod: 'https://schema.org/ReturnInStore',
      returnFees: returns.free ? 'https://schema.org/FreeReturn' : 'https://schema.org/ReturnFeesCustomerResponsibility',
    } : { returnPolicyCategory: 'https://schema.org/MerchantReturnNotPermitted' }),
  } } : {}),
});

const storeData = () => ({
  '@context': 'https://schema.org',
  '@type': 'Store',
  '@id': `${site}/#store`,
  name: shop.name,
  alternateName: ['Pure Honey - عسل النقاء', 'Al-Naqaa Honey'],
  slogan: 'عسل النقاء صحة وشفاء',
  description: 'محل عسل أردني في الزرقاء الجديدة: عسل طبيعي مفحوص مخبريًا (سدر، جرجير، حبة البركة، حمضيات، مرار، شوكيات)، عكبر، غذاء ملكات النحل وحبوب اللقاح، مع توصيل لكل محافظات الأردن.',
  url: site,
  telephone: '+962782307118',
  image: [`${site}/naqaa-logo-square.jpg`, `${site}/storefront-preview.jpg`],
  logo: `${site}/images/brand-logo.webp`,
  priceRange: '3 - 26 JOD',
  currenciesAccepted: 'JOD',
  paymentAccepted: 'Cash',
  address: { '@type': 'PostalAddress', streetAddress: shop.street, addressLocality: shop.city, addressRegion: shop.region, addressCountry: 'JO' },
  openingHoursSpecification: [
    { '@type': 'OpeningHoursSpecification', dayOfWeek: ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'], ...hours.week },
    { '@type': 'OpeningHoursSpecification', dayOfWeek: 'Friday', ...hours.friday },
  ],
  geo: { '@type': 'GeoCoordinates', latitude: shop.lat, longitude: shop.lng },
  hasMap: shop.map,
  areaServed: { '@type': 'Country', name: 'الأردن' },
  sameAs: shop.sameAs,
});

function renderLocal(kind: 'zarqa' | 'delivery') {
  const honey = products.filter(product => product.category === 'honey');
  const list = `<ul>${honey.map(product => productCard(product.id)).join('')}</ul>`;
  if (kind === 'zarqa') {
    return articleShell({
      title: pageMeta['/zarqa/'].title,
      description: pageMeta['/zarqa/'].description,
      url: `${site}/zarqa/`,
      keywords: ['محل عسل في الزرقاء', 'عسل الزرقاء', 'عسل طبيعي الزرقاء', 'محل عسل شارع الكرامة', 'عسل بلدي الزرقاء'],
      head: `<script type="application/ld+json">${JSON.stringify(storeData()).replace(/</g, '\\u003c')}</script>`,
      body: `<main class="article">
    <article>
      <nav aria-label="مسار الصفحة"><a href="/">الرئيسية</a> / محل الزرقاء</nav>
      <h1>محل عسل النقاء في الزرقاء الجديدة</h1>
      <p class="lead">عسل النقاء محل عسل أردني في الزرقاء الجديدة، على شارع الكرامة. عندنا أنواع العسل الطبيعي المفحوص مخبريًا ومختوم من نقابة النحالين الأردنيين، ومنتجات النحل، وصابون العسل، ومنتجات ديرمودير للعناية بالبشرة.</p>
      <h2>العنوان والتواصل</h2>
      <ul>
        <li><strong>الدوام: ${hours.text}</strong></li>
        <li>العنوان: ${shop.city}، ${shop.street}، الأردن (<bdi dir="ltr">${shop.plusCode}</bdi>)</li>
        <li>التلفون والواتساب: <a href="tel:+962782307118" dir="ltr">0782307118</a></li>
        <li><a href="${shop.map}" target="_blank" rel="noopener">افتح موقع المحل على خرائط Google</a></li>
      </ul>
      <h2>ليش تشتري من محلنا؟</h2>
      <ul>
        <li>تقدر تتذوق العسل قبل ما تشتري.</li>
        <li>عسل مفحوص مخبريًا عليه ختم نقابة النحالين ورمز QR للتتبع.</li>
        <li>أحجام بالكيلو ونصف الكيلو والوقية.</li>
        <li>تقدر تطلب من الموقع وتستلم من المحل، أو نوصلك لباب البيت.</li>
      </ul>
      <section class="article-products" aria-labelledby="honey-title">
        <h2 id="honey-title">أنواع العسل عندنا</h2>
        ${list}
      </section>
      <p><a href="/delivery/">توصيل لكل محافظات الأردن ←</a> · <a href="/articles/">مقالات عن العسل</a></p>
    </article>
  </main>`,
    });
  }
  return articleShell({
    title: pageMeta['/delivery/'].title,
    description: pageMeta['/delivery/'].description,
    url: `${site}/delivery/`,
    keywords: ['توصيل عسل', 'توصيل عسل عمان', 'عسل اونلاين الأردن', 'شراء عسل اونلاين', 'توصيل عسل اربد', 'عسل طبيعي توصيل'],
    head: `<script type="application/ld+json">${JSON.stringify(storeData()).replace(/</g, '\\u003c')}</script>`,
    body: `<main class="article">
    <article>
      <nav aria-label="مسار الصفحة"><a href="/">الرئيسية</a> / التوصيل</nav>
      <h1>توصيل العسل الطبيعي لكل محافظات الأردن</h1>
      <p class="lead">من محلنا في الزرقاء نوصل العسل الطبيعي ومنتجات النحل لباب بيتك في كل محافظات المملكة.</p>
      <h2>المحافظات اللي بنوصلها</h2>
      <ul class="cities">${deliveryCities.map(city => `<li>${city}</li>`).join('')}</ul>
      <h2>أجرة التوصيل</h2>
      <p>${deliveryRule.ar} والتوصيل على مدار الأسبوع.</p>
      <h2>كيف تطلب؟</h2>
      <ol>
        <li>اختار المنتج والحجم من صفحة المنتج واضغط «أضف للسلة».</li>
        <li>افتح السلة واختار «توصيل»، واكتب محافظتك وعنوانك.</li>
        <li>بنتواصل معك على التلفون ونوصلك الطلب.</li>
      </ol>
      <p>بتحب تستلم بنفسك؟ اختار «استلام من المحل» وتعال على <a href="/zarqa/">محلنا في الزرقاء</a>. وللاستفسار: <a href="tel:+962782307118" dir="ltr">0782307118</a>.</p>
      <section class="article-products" aria-labelledby="honey-title">
        <h2 id="honey-title">اطلب الآن</h2>
        ${list}
      </section>
    </article>
  </main>`,
  });
}

// Questions customers ask, answered only with what the shop actually does (checkout, worker/util.ts, Maps).
const faq: [string, string][] = [
  ['كيف أطلب من عسل النقاء؟', 'اختار المنتج والحجم من الموقع واضغط «أضف للسلة»، وبعدين افتح السلة واختار توصيل أو استلام من المحل. بنتواصل معك على التلفون لتأكيد الطلب. وبتقدر تطلب كمان على الواتساب 0782307118.'],
  ['كيف بدفع؟', 'الدفع عند الاستلام: كاش لما يوصلك الطلب، أو لما تستلمه من المحل.'],
  ['لوين بتوصلوا؟', `بنوصل لكل محافظات الأردن: ${deliveryCities.join('، ')}.`],
  ['كم أجرة التوصيل؟', `${deliveryRule.ar} والتوصيل على مدار الأسبوع.`],
  ['بقدر أستلم من المحل؟', `أكيد. اختار «استلام من المحل» بالسلة وحدد اليوم والوقت اللي بناسبك، وتعال على محلنا في ${shop.city}، ${shop.street}.`],
  ['بقدر أتذوق العسل قبل ما أشتري؟', 'نعم، زورنا بالمحل وتذوّق الأنواع قبل ما تختار.'],
  ['كيف بعرف إنه عسلكم أصلي؟', 'عسلنا مفحوص مخبريًا، وعليه ختم نقابة النحالين الأردنيين ورمز QR للتتبع.'],
  ['شو الأحجام المتوفرة؟', 'أنواع العسل متوفرة بالكيلو ونصف الكيلو والوقية (250 غرام) لبعض الأنواع. ومنتجات النحل والعناية بالبشرة بعبواتها.'],
  ['العسل تبلور (جمد)، هل فيه مشكلة؟', 'لا، التبلور طبيعي بمعظم أنواع العسل الأصلي، خصوصًا عسل الجرجير. إذا بدك ترجعه سائل حط العبوة بماي دافي (أقل من 40 درجة) وحرّكه.'],
  ['كيف بحفظ العسل؟', 'بعبوة مسكرة، بدرجة حرارة الغرفة، بعيد عن الشمس والرطوبة. لا تحطه بالثلاجة، واستعمل معلقة ناشفة.'],
  ['بقدر أعطي العسل لطفلي الرضيع؟', 'لا، ممنوع العسل قبل عمر السنة. بعد السنة بكميات صغيرة.'],
];

function renderFaq() {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map(([question, answer]) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })),
  };
  return articleShell({
    title: pageMeta['/faq/'].title,
    description: pageMeta['/faq/'].description,
    url: `${site}/faq/`,
    keywords: ['عسل النقاء', 'طلب عسل اونلاين', 'توصيل عسل الأردن', 'الدفع عند الاستلام عسل'],
    head: `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
    body: `<main class="article">
    <article>
      <nav aria-label="مسار الصفحة"><a href="/">الرئيسية</a> / أسئلة شائعة</nav>
      <h1>أسئلة شائعة</h1>
      ${faq.map(([question, answer]) => `<details class="faq"><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join('\n      ')}
      <p>سؤالك مش موجود؟ احكينا على <a href="tel:+962782307118" dir="ltr">0782307118</a>.</p>
    </article>
  </main>`,
  });
}

// What Google sees on the home page before the app's script runs: the shop, every product with its price and
// a link to its page, and the articles. The app replaces it as soon as it starts.
function homeFallback() {
  const groups: [string, string][] = [['honey', 'أنواع العسل'], ['bee', 'منتجات النحل'], ['dermoder', 'العناية بالبشرة']];
  const section = ([category, heading]: [string, string]) => `<h2>${heading}</h2><ul>${products.filter(product => product.category === category).map(product => `<li><a href="${productPath(product.id)}">${escapeHtml(product.name.ar)}</a> <span>${product.price} د.أ</span></li>`).join('')}</ul>`;
  // Visitors see the opening screen from index.html (#splash) on top of this; the text is for search engines
  // and only shows if the app hasn't started after 15 seconds.
  return `<div class="prerender" style="max-width:60rem;margin:auto;padding:2rem 1.25rem;color:#f1dfb5;background:#0b0705;font-family:system-ui,sans-serif;line-height:1.7">
      <h1>عسل النقاء: محل عسل طبيعي أصلي في الزرقاء الجديدة، الأردن</h1>
      <p>عسل طبيعي مفحوص مخبريًا ومختوم من نقابة النحالين الأردنيين: عسل سدر، جرجير، حبة البركة، حمضيات، مرار، شوكيات، وعسل أبيض، مع العكبر وغذاء ملكات النحل وحبوب اللقاح. اطلب من الموقع ونوصلك لكل محافظات الأردن، أو زورنا في ${shop.city}، ${shop.street}. الدوام: ${hours.text}. تلفون: 0782307118.</p>
      ${groups.map(section).join('\n      ')}
      <h2>مقالات</h2><ul>${articles.map(article => `<li><a href="${articlePath(article.slug)}">${escapeHtml(article.title)}</a></li>`).join('')}</ul>
      <p><a href="/zarqa/">محلنا في الزرقاء</a> · <a href="/delivery/">التوصيل لكل المحافظات</a></p>
    </div>`;
}

function productCard(id: string) {
  const product = products.find(item => item.id === id);
  if (!product) return '';
  const image = studioShots[id] ? `/catalog-thumbnails/${id}.webp` : largeImage(product.image);
  return `<li><a href="${productPath(id)}"><img src="${escapeHtml(image)}" alt="${escapeHtml(product.name.ar)} من عسل النقاء" loading="lazy" decoding="async"><span>${escapeHtml(product.name.ar)}</span><strong><bdi>${product.price}</bdi> د.أ</strong></a></li>`;
}

const months = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const longDate = (iso: string) => { const [year, month, day] = iso.split('-').map(Number); return `${day} ${months[month - 1]} ${year}`; };
const jsonLd = (data: object) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const articleLink = ({ text, href }: ArticleLink) => `<a href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
const articleImage = (article: Article) => article.image && `${site}/images/articles/${article.image.name}.jpg`;

/** Inside an article: one product with its picture and all its prices. */
function buyHere(id: string) {
  const product = products.find(item => item.id === id);
  if (!product) throw new Error(`An article offers "${id}", which is not a product.`);
  const words: Record<string, string> = { kilo: 'الكيلو', half: 'نصف الكيلو', ounce: 'الوقية' };
  const prices = product.quantities.map(size => `<i>${product.category === 'honey' ? words[size.key] : `${size.multiplier * 1000} غرام`} <bdi>${sizePrice(product, size)}</bdi> د.أ</i>`).join('، ');
  return `<a class="buy-here" href="${productPath(id)}"><img src="/catalog-thumbnails/${id}.webp" alt="" width="68" height="85" loading="lazy" decoding="async"><span><strong>${escapeHtml(product.name.ar)}</strong><small>${prices}</small></span><b>اطلبه</b></a>`;
}

function renderSection(section: ArticleSection, index: number) {
  const { table } = section;
  const text = (lines: string[] = []) => lines.map(line => `<p>${escapeHtml(line)}</p>`);
  const items = (lines: string[]) => lines.map(line => `<li>${escapeHtml(line)}</li>`).join('');
  const cell = (value: string | ArticleLink) => typeof value === 'string' ? escapeHtml(value) : articleLink(value);
  return [
    `<h2 id="s-${index + 1}">${escapeHtml(section.heading)}</h2>`,
    ...text(section.paragraphs),
    table ? `<div class="table"><table><caption>${escapeHtml(table.caption)}</caption><thead><tr>${table.head.map(head => head ? `<th scope="col">${escapeHtml(head)}</th>` : '<td></td>').join('')}</tr></thead><tbody>${table.rows.map(([first, ...rest]) => `<tr><th scope="row">${cell(first)}</th>${rest.map(value => `<td>${cell(value)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '',
    section.steps ? `<ol class="steps" role="list">${items(section.steps)}</ol>` : '',
    section.list ? `<ul>${items(section.list)}</ul>` : '',
    ...text(section.after),
    section.buy ? buyHere(section.buy) : '',
    ...(section.links ?? []).map(link => `<p class="see">${articleLink(link)}</p>`),
  ].filter(Boolean).map(line => `\n      ${line}`).join('');
}

function renderArticle(article: Article) {
  const url = site + articlePath(article.slug);
  const { image, faq: questions = [], sources = [] } = article;
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    keywords: article.keywords.join('، '),
    inLanguage: 'ar',
    datePublished: article.published,
    dateModified: article.updated ?? article.published,
    mainEntityOfPage: url,
    image: articleImage(article) ?? `${site}/images/brand-logo.webp`,
    author: { '@type': 'Organization', name: 'عسل النقاء', url: site },
    publisher: { '@type': 'Organization', name: 'عسل النقاء', logo: { '@type': 'ImageObject', url: `${site}/images/brand-logo.webp` } },
  };
  const path = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [['الرئيسية', `${site}/`], ['المقالات', `${site}/articles/`], [article.title, url]].map(([name, item], index) => ({ '@type': 'ListItem', position: index + 1, name, item })),
  };
  const asked = questions.length && {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map(({ question, answer }) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })),
  };
  const contents = article.sections.length < 6 ? '' : `
      <details class="toc"><summary>محتويات المقال</summary><ol>${article.sections.map((section, index) => `<li><a href="#s-${index + 1}">${escapeHtml(section.heading)}</a></li>`).join('')}${asked ? '<li><a href="#faq">أسئلة شائعة</a></li>' : ''}</ol></details>`;
  const others = articles.filter(other => other.slug !== article.slug);
  return articleShell({
    title: `${article.title} | عسل النقاء`,
    description: article.description,
    url,
    keywords: article.keywords,
    image: articleImage(article),
    head: [structuredData, path, asked].filter(data => !!data).map(data => jsonLd(data)).join('\n  '),
    body: `<main class="article">
    <article>
      <nav aria-label="مسار الصفحة"><a href="/">الرئيسية</a> / <a href="/articles/">المقالات</a></nav>
      <h1>${escapeHtml(article.title)}</h1>${article.updated ? `
      <p class="updated">عسل النقاء، الزرقاء الجديدة. آخر تحديث: <time datetime="${article.updated}">${longDate(article.updated)}</time></p>` : ''}
      <p class="lead">${escapeHtml(article.intro)}</p>${image ? `
      <img class="article-photo" src="/images/articles/${image.name}.webp" alt="${escapeHtml(image.alt)}" width="1200" height="${image.height}" fetchpriority="high" decoding="async">` : ''}${contents}${article.sections.map(renderSection).join('')}${asked ? `
      <h2 id="faq">أسئلة شائعة</h2>
      ${questions.map(({ question, answer }) => `<details class="faq"><summary>${escapeHtml(question)}</summary><p>${escapeHtml(answer)}</p></details>`).join('\n      ')}` : ''}
      <section class="article-products" aria-labelledby="products-title">
        <h2 id="products-title">منتجات من عسل النقاء</h2>
        <ul>${article.products.map(productCard).join('')}</ul>
      </section>
      <section class="read-more" aria-labelledby="more-title">
        <h2 id="more-title">مقالات أخرى</h2>
        <ul>${others.map(other => `<li><a href="${articlePath(other.slug)}">${escapeHtml(other.title)}</a></li>`).join('')}</ul>
      </section>${sources.length ? `
      <section class="sources" aria-labelledby="sources-title">
        <h2 id="sources-title">المصادر</h2>
        <ul>${sources.map(({ text, href }) => `<li><a href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(text)}</a></li>`).join('')}</ul>
      </section>` : ''}
    </article>
  </main>`,
  });
}

function renderArticleIndex() {
  return articleShell({
    title: pageMeta['/articles/'].title,
    description: pageMeta['/articles/'].description,
    url: `${site}/articles/`,
    body: `<main class="article">
    <article>
      <nav aria-label="مسار الصفحة"><a href="/">الرئيسية</a> / المقالات</nav>
      <h1>مقالات عن العسل ومنتجات النحل</h1>
      <ul class="article-list">${articles.map(article => `<li><a href="${articlePath(article.slug)}"><strong>${escapeHtml(article.title)}</strong><span>${escapeHtml(article.description)}</span></a></li>`).join('')}</ul>
    </article>
  </main>`,
  });
}

/** The same static pages during local development (npm run dev), built fresh on every request. */
function devPages(): Plugin {
  return {
    name: 'product-pages-dev',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const path = (req.url ?? '').split('?')[0].replace(/\/?$/, '/');
        let html: string | undefined;
        const product = products.find(item => productPath(item.id) === path);
        if (product) {
          const models: Record<string, ModelEntry> = JSON.parse(await readFile(resolve(import.meta.dirname, 'public/models/models.json'), 'utf8'));
          html = renderProduct(product, '/src/product-page/main.ts', models[product.id]);
        } else if (path === '/articles/') html = renderArticleIndex();
        else if (path === '/faq/') html = renderFaq();
        else if (path === '/zarqa/' || path === '/delivery/') html = renderLocal(path === '/zarqa/' ? 'zarqa' : 'delivery');
        else {
          const article = articles.find(item => articlePath(item.slug) === path);
          if (article) html = renderArticle(article);
        }
        if (!html) return next();
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(await server.transformIndexHtml(path, html));
      });
    },
  };
}

export function productPages(): Plugin[] {
  return [devPages(), {
    name: 'product-pages',
    apply: 'build',
    async writeBundle({ dir }, bundle: OutputBundle) {
      if (!dir) throw new Error('Product pages require a build output directory.');
      const entry = Object.values(bundle).find(chunk => chunk.type === 'chunk' && chunk.isEntry && chunk.name === 'product-page');
      if (!entry) throw new Error('The product-page script was not built.');
      const script = '/' + entry.fileName;
      // The 3D jar's own scripts, fetched with the page instead of after it.
      const viewerFiles = Object.values(bundle).filter(file => file.type === 'chunk' && ['jar3d', 'jar-geometry', 'three.module'].includes(file.name)).map(file => '/' + file.fileName);
      const models: Record<string, ModelEntry> = JSON.parse(await readFile(resolve(import.meta.dirname, 'public/models/models.json'), 'utf8'));
      await Promise.all(products.map(async product => {
        const directory = resolve(dir, 'products', product.id);
        await mkdir(directory, { recursive: true });
        await writeFile(resolve(directory, 'index.html'), renderProduct(product, script, models[product.id], viewerFiles), 'utf8');
      }));
      await mkdir(resolve(dir, 'articles'), { recursive: true });
      await writeFile(resolve(dir, 'articles', 'index.html'), renderArticleIndex(), 'utf8');
      await Promise.all(articles.map(async article => {
        const directory = resolve(dir, 'articles', article.slug);
        await mkdir(directory, { recursive: true });
        await writeFile(resolve(directory, 'index.html'), renderArticle(article), 'utf8');
      }));
      await mkdir(resolve(dir, 'faq'), { recursive: true });
      await writeFile(resolve(dir, 'faq', 'index.html'), renderFaq(), 'utf8');
      for (const kind of ['zarqa', 'delivery'] as const) {
        await mkdir(resolve(dir, kind), { recursive: true });
        await writeFile(resolve(dir, kind, 'index.html'), renderLocal(kind), 'utf8');
      }
      // Home page: the shop's details for Google, and readable content before the app starts.
      const homeFile = resolve(dir, 'index.html');
      let home = await readFile(homeFile, 'utf8');
      // The opening screen carries its own styles: the stylesheet moves below it, so the brown screen shows with the
      // very first bytes instead of waiting for the store's CSS.
      const sheet = home.match(/\s*<link rel="stylesheet"[^>]*>/)?.[0];
      if (!sheet) throw new Error('index.html has no stylesheet link to move.');
      home = home.replace(sheet, '').replace('<div id="root"></div>', `${sheet.trim()}\n    <div id="root"></div>`);
      if (!home.includes('<div id="root"></div>')) throw new Error('index.html has no empty #root to fill.');
      // What the 3D turntable needs, in order; public/splash.js starts fetching it on the home page only.
      const chunk = (name: string) => Object.values(bundle).filter(file => file.type === 'chunk' && file.name === name).map(file => '/' + file.fileName);
      const lite = (await readdir(resolve(dir, 'models/lite'))).filter(file => products.some(product => product.category === 'honey' && file.replace(/-(wrap|top)\.webp$/, '') === product.id)).sort((a, b) => Number(b.startsWith('sidr')) - Number(a.startsWith('sidr')));
      const warm = [...chunk('honey-carousel3d'), ...chunk('jar-geometry'), ...chunk('three.module'), '/models/models.json', ...lite.map(file => `/models/lite/${file}`)];
      if (warm.length < 10) throw new Error('The turntable files were not found for the opening screen.');
      // Unknown addresses get the app (which shows its own 'page not found') with a real 404 status.
      await writeFile(resolve(dir, '404.html'), home, 'utf8');
      await writeFile(homeFile, home
        .replace('</head>', `  <script type="application/ld+json">${JSON.stringify(storeData()).replace(/</g, '\\u003c')}</script>\n  </head>`)
        .replace('<div id="splash"', `<div id="splash" data-warm="${warm.join(' ')}"`)
        .replace('<div id="root"></div>', `<div id="root">${homeFallback()}</div>`), 'utf8');
      const articleEntries = [`  <url><loc>${site}/faq/</loc></url>`, `  <url><loc>${site}/zarqa/</loc></url>`, `  <url><loc>${site}/delivery/</loc></url>`, `  <url><loc>${site}/articles/</loc></url>`, ...articles.map(article => `  <url><loc>${site + articlePath(article.slug)}</loc><lastmod>${article.updated ?? article.published}</lastmod>${article.image ? `<image:image><image:loc>${articleImage(article)}</image:loc></image:image>` : ''}</url>`)].join('\n');
      const entries = products.map(product => `  <url>
    <loc>${site + productPath(product.id)}</loc>
    <image:image><image:loc>${escapeHtml(site + (studioShots[product.id] ? `/images/spin/${product.id}-main.webp` : product.image))}</image:loc></image:image>
  </url>`).join('\n');
      await writeFile(resolve(dir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url><loc>${site}/</loc></url>
${entries}
${articleEntries}
</urlset>
`, 'utf8');
    },
  }];
}

