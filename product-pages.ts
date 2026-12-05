import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { products, productPath, studioShots, type Product } from './src/products';

const site = 'https://honeynaqaa.com';
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]!));
// The page shows the light webp copy; og:image and the sitemap keep the original jpg for link previews.
const largeImage = (src: string) => src.replace(/\.(jpe?g|png)$/i, '-large.webp');

// Spin order of the sheet views: front, side, back, other side (indexes into <id>-0..5.webp).
const spinOrder = [0, 1, 3, 2];

function renderViewer(product: Product, name: string) {
  const shot = studioShots[product.id];
  if (!shot) return `<img class="product-photo" src="${escapeHtml(largeImage(product.image))}" decoding="async" alt="${name} من عسل النقاء">`;
  if (!shot.spin) return `<img class="product-photo is-studio" src="/images/spin/${product.id}-main.webp" decoding="async" alt="${name} من عسل النقاء">`;
  const frames = spinOrder.map((view, index) => `<img src="/images/spin/${product.id}-${view}.webp" alt="${index ? '' : name + ' من عسل النقاء'}" decoding="async" draggable="false"${index ? ' aria-hidden="true"' : ''}>`).join('');
  return `<figure class="viewer" data-viewer>
      <div class="viewer-stage" tabindex="0" role="img" aria-label="${name}: اسحب يمين أو شمال لتلف العبوة">
        <div class="viewer-spin">${frames}</div>
        <img class="viewer-still" alt="" hidden>
        <span class="viewer-hint" aria-hidden="true">↔ اسحب لتلف العبوة</span>
      </div>
      <div class="viewer-views" role="group" aria-label="زوايا المنتج">
        <button type="button" aria-pressed="true" data-view="spin"><img src="/images/spin/${product.id}-0.webp" alt="">٣٦٠°</button>
        <button type="button" aria-pressed="false" data-view="/images/spin/${product.id}-5.webp"><img src="/images/spin/${product.id}-5.webp" alt="">مائل</button>
        <button type="button" aria-pressed="false" data-view="/images/spin/${product.id}-4.webp"><img src="/images/spin/${product.id}-4.webp" alt="">من فوق</button>
      </div>
    </figure>`;
}

function renderProduct(product: Product) {
  const url = site + productPath(product.id);
  const image = site + product.image;
  const name = escapeHtml(product.name.ar);
  const title = name + ' | عسل النقاء';
  const description = escapeHtml(product.description.ar);
  const options = product.quantities.map(quantity => ({
    label: quantity.grams.ar,
    price: Number((product.price * quantity.multiplier).toFixed(2)),
  }));
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name.ar,
    description: product.description.ar,
    image: [image],
    sku: product.id,
    url,
    offers: options.map(option => ({
      '@type': 'Offer',
      name: option.label,
      price: option.price,
      priceCurrency: 'JOD',
      url,
    })),
  };
  const orderOptions = options.map(option => {
    const message = encodeURIComponent(`السلام عليكم، أرغب بطلب ${product.name.ar} بكمية ${option.label} بسعر ${option.price} دينار أردني.`);
    return `<li><span><bdi>${escapeHtml(option.label)}</bdi> · <bdi>${option.price}</bdi> د.أ</span><a href="https://wa.me/962782307118?text=${message}">اطلب عبر واتساب</a></li>`;
  }).join('\n');

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <link rel="canonical" href="${url}">
  <link rel="icon" href="/favicon.ico">
  <link rel="preload" as="image" href="${studioShots[product.id] ? (studioShots[product.id].spin ? `/images/spin/${product.id}-0.webp` : `/images/spin/${product.id}-main.webp`) : escapeHtml(largeImage(product.image))}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:image" content="${image}">
  <meta property="og:url" content="${url}">
  <script type="application/ld+json">${JSON.stringify(structuredData).replace(/</g, '\\u003c')}</script>
  <link rel="stylesheet" href="/product-page.css">${studioShots[product.id]?.spin ? '\n  <script src="/product-viewer.js" defer></script>' : ''}
</head>
<body>
  <header><a href="/"><img src="/images/brand-logo.webp" alt="" width="48" height="48">عسل النقاء</a></header>
  <main>
    ${renderViewer(product, name)}
    <div>
      <a href="/#products">جميع المنتجات</a>
      <h1>${name}</h1>
      <p>${description}</p>
      <ul>${orderOptions}</ul>
      ${studioShots[product.id] ? `<figure class="shop-photo"><img src="${escapeHtml(largeImage(product.image))}" loading="lazy" decoding="async" alt="${name} في محل عسل النقاء"><figcaption>${name} من محل عسل النقاء</figcaption></figure>` : ''}
    </div>
  </main>
</body>
</html>`;
}

export function productPages(): Plugin {
  return {
    name: 'product-pages',
    apply: 'build',
    async writeBundle({ dir }) {
      if (!dir) throw new Error('Product pages require a build output directory.');
      await Promise.all(products.map(async product => {
        const directory = resolve(dir, 'products', product.id);
        await mkdir(directory, { recursive: true });
        await writeFile(resolve(directory, 'index.html'), renderProduct(product), 'utf8');
      }));
      const entries = products.map(product => `  <url>
    <loc>${site + productPath(product.id)}</loc>
    <image:image><image:loc>${escapeHtml(site + product.image)}</image:loc></image:image>
  </url>`).join('\n');
      await writeFile(resolve(dir, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url><loc>${site}/</loc></url>
${entries}
</urlset>
`, 'utf8');
    },
  };
}
