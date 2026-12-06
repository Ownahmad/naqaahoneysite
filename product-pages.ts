import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { OutputBundle } from 'rollup';
import type { Plugin } from 'vite';
import { products, productPath, studioShots, type Product } from './src/products';
import { productDetails } from './src/product-details';
import { articles, articlePath, type Article } from './src/articles';

const site = 'https://honeynaqaa.com';
const phone = '0782307118';
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]!));
// The page shows the light webp copy; og:image and the sitemap keep the original jpg for link previews.
const largeImage = (src: string) => src.replace(/\.(jpe?g|png)$/i, '-large.webp');

type ModelEntry = { height: number; radius: number; profile: [number, number][]; top: boolean };

function renderProduct(product: Product, script: string, model: ModelEntry | undefined) {
  const url = site + productPath(product.id);
  const details = productDetails[product.id];
  const shot = studioShots[product.id];
  const photo = shot ? `/images/spin/${product.id}-main.webp` : largeImage(product.image);
  const image = site + (shot ? photo : product.image);
  const name = escapeHtml(product.name.ar);
  const title = details ? `${name} | فوائده وسعره | عسل النقاء` : `${name} | عسل النقاء`;
  const summary = details ? `${product.description.ar} ${details.benefits.join('، ')}.` : product.description.ar;
  const description = escapeHtml(summary);
  const options = product.quantities.map(quantity => ({
    key: quantity.key,
    label: quantity.grams.ar === quantity.label.ar ? quantity.label.ar : `${quantity.label.ar} (${quantity.grams.ar})`,
    price: Number((product.price * quantity.multiplier).toFixed(2)),
  }));
  const defaultKey = product.quantities.find(quantity => quantity.key === 'half')?.key ?? product.quantities[0].key;
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name.ar,
    alternateName: product.name.en,
    description: details ? `${details.about} ${details.benefits.join('، ')}.` : product.description.ar,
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
      url,
      seller: { '@type': 'Organization', name: 'عسل النقاء' },
    })),
  };
  const sizes = options.map(option => `<label class="size"><input type="radio" name="size" value="${escapeHtml(option.key)}" data-label="${escapeHtml(option.label)}"${option.key === defaultKey ? ' checked' : ''}><span><bdi>${escapeHtml(option.label)}</bdi><strong><bdi>${option.price}</bdi> د.أ</strong></span></label>`).join('\n          ');
  const modelJson = model ? JSON.stringify({
    height: model.height, radius: model.radius, profile: model.profile,
    wrap: `/models/${product.id}-wrap.webp`, ...(model.top ? { top: `/models/${product.id}-top.webp` } : {}),
  }) : '';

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
        <p>${escapeHtml(details.about)}</p>
      </section>` : '';
  const reading = articles.filter(article => article.products.includes(product.id));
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
  <script type="module" src="${script}"></script>
</head>
<body>
  <header>
    <a href="/"><img src="/images/brand-logo.webp" alt="" width="48" height="48">عسل النقاء</a>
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
      </form>${benefits}${related}${original}
    </div>
  </main>
  <footer>
    <p><strong>عسل النقاء</strong>، محل عسل أردني. للتواصل والاستفسار: <a href="tel:+962${phone.slice(1)}" dir="ltr">${phone}</a></p>
    <p><a href="/#products">تصفّح كل المنتجات</a> · <a href="/articles/">مقالات عن العسل ومنتجات النحل</a></p>
  </footer>
</body>
</html>`;
}

// Shared page shell for the articles: same header, footer and stylesheet as the product pages.
function articleShell({ title, description, url, keywords, head = '', body }: { title: string; description: string; url: string; keywords?: string[]; head?: string; body: string }) {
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
  <meta property="og:image" content="${site}/images/brand-logo.webp">
  <meta property="og:locale" content="ar_JO">
  ${head}
  <link rel="stylesheet" href="/product-page.css">
</head>
<body>
  <header>
    <a href="/"><img src="/images/brand-logo.webp" alt="" width="48" height="48">عسل النقاء</a>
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

function productCard(id: string) {
  const product = products.find(item => item.id === id);
  if (!product) return '';
  const image = studioShots[id] ? `/catalog-thumbnails/${id}.webp` : largeImage(product.image);
  return `<li><a href="${productPath(id)}"><img src="${escapeHtml(image)}" alt="" loading="lazy" decoding="async"><span>${escapeHtml(product.name.ar)}</span><strong><bdi>${product.price}</bdi> د.أ</strong></a></li>`;
}

function renderArticle(article: Article) {
  const url = site + articlePath(article.slug);
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.description,
    keywords: article.keywords.join('، '),
    inLanguage: 'ar',
    datePublished: article.published,
    dateModified: article.published,
    mainEntityOfPage: url,
    image: `${site}/images/brand-logo.webp`,
    author: { '@type': 'Organization', name: 'عسل النقاء', url: site },
    publisher: { '@type': 'Organization', name: 'عسل النقاء', logo: { '@type': 'ImageObject', url: `${site}/images/brand-logo.webp` } },
  };
  const sections = article.sections.map(section => `
      <h2>${escapeHtml(section.heading)}</h2>
      ${section.paragraphs.map(paragraph => `<p>${escapeHtml(paragraph)}</p>`).join('\n      ')}
      ${section.list ? `<ul>${section.list.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : ''}`).join('');
  const others = articles.filter(other => other.slug !== article.slug);
  return articleShell({
    title: `${article.title} | عسل النقاء`,
    description: article.description,
    url,
    keywords: article.keywords,
    head: `<script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>`,
    body: `<main class="article">
    <article>
      <nav aria-label="مسار الصفحة"><a href="/">الرئيسية</a> / <a href="/articles/">المقالات</a></nav>
      <h1>${escapeHtml(article.title)}</h1>
      <p class="lead">${escapeHtml(article.intro)}</p>${sections}
      <section class="article-products" aria-labelledby="products-title">
        <h2 id="products-title">منتجات من عسل النقاء</h2>
        <ul>${article.products.map(productCard).join('')}</ul>
      </section>
      <section class="read-more" aria-labelledby="more-title">
        <h2 id="more-title">مقالات أخرى</h2>
        <ul>${others.map(other => `<li><a href="${articlePath(other.slug)}">${escapeHtml(other.title)}</a></li>`).join('')}</ul>
      </section>
    </article>
  </main>`,
  });
}

function renderArticleIndex() {
  return articleShell({
    title: 'مقالات عن العسل ومنتجات النحل | عسل النقاء',
    description: 'مقالات عسل النقاء: فوائد أنواع العسل، كيف تعرف العسل الأصلي، منتجات النحل، صابون العسل، والعناية بالبشرة.',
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

export function productPages(): Plugin {
  return {
    name: 'product-pages',
    apply: 'build',
    async writeBundle({ dir }, bundle: OutputBundle) {
      if (!dir) throw new Error('Product pages require a build output directory.');
      const entry = Object.values(bundle).find(chunk => chunk.type === 'chunk' && chunk.isEntry && chunk.name === 'product-page');
      if (!entry) throw new Error('The product-page script was not built.');
      const script = '/' + entry.fileName;
      const models: Record<string, ModelEntry> = JSON.parse(await readFile(resolve(import.meta.dirname, 'public/models/models.json'), 'utf8'));
      await Promise.all(products.map(async product => {
        const directory = resolve(dir, 'products', product.id);
        await mkdir(directory, { recursive: true });
        await writeFile(resolve(directory, 'index.html'), renderProduct(product, script, models[product.id]), 'utf8');
      }));
      await mkdir(resolve(dir, 'articles'), { recursive: true });
      await writeFile(resolve(dir, 'articles', 'index.html'), renderArticleIndex(), 'utf8');
      await Promise.all(articles.map(async article => {
        const directory = resolve(dir, 'articles', article.slug);
        await mkdir(directory, { recursive: true });
        await writeFile(resolve(directory, 'index.html'), renderArticle(article), 'utf8');
      }));
      const articleEntries = [`  <url><loc>${site}/articles/</loc></url>`, ...articles.map(article => `  <url><loc>${site + articlePath(article.slug)}</loc><lastmod>${article.published}</lastmod></url>`)].join('\n');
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
  };
}

