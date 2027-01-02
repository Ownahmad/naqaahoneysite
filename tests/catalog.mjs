// Run with node --test tests/catalog.mjs after npm run build.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const origin = 'https://honeynaqaa.com';
const read = path => readFileSync('dist' + path, 'utf8');
const feed = read('/feeds/products.jsonl').trim().split('\n').map(line => JSON.parse(line));
const sitemap = [...read('/sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
const index = read('/products/index.html');

test('a canonical page and valid JSON-LD for every sitemap entry', () => {
  assert.equal(new Set(sitemap).size, sitemap.length);
  for (const href of sitemap) {
    const page = read(new URL(href).pathname + 'index.html');
    assert.equal(new URL(page.match(/<link rel="canonical" href="([^"]+)"/)[1]).href, href);
    const scripts = [...page.matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g)];
    for (const [, raw] of scripts) JSON.parse(raw);
    assert.doesNotMatch(page, /<meta name="robots"[^>]*noindex/);
  }
});

test('every size has the same SKU, URL and price in the feeds, catalog and product markup', () => {
  const merchant = read('/feeds/merchant.tsv').replace(/\n$/, '').split('\n').slice(1);
  const meta = read('/feeds/meta.csv').trimEnd().split('\r\n').slice(1);
  const ids = new Set();
  const pages = new Set();
  assert.ok(feed.length);
  assert.equal(merchant.length, feed.length);
  assert.equal(meta.length, feed.length);
  for (const [i, record] of feed.entries()) {
    assert(!ids.has(record.item_id));
    ids.add(record.item_id);
    assert.deepEqual(record.target_countries, ['JO']);
    assert.equal(record.seller_url, origin + '/');
    assert.match(record.price, /^\d+\.\d{2} JOD$/);
    const url = new URL(record.url);
    pages.add(url.origin + url.pathname);
    assert.equal(url.origin, origin);
    assert(index.includes(`href="${url.pathname}${url.search}"`), record.url);
    assert(existsSync('dist' + new URL(record.image_url).pathname), record.image_url);
    const product = read(url.pathname + 'index.html');
    const markup = JSON.parse(product.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1]);
    const selected = (markup.hasVariant ?? [markup]).find(p => p.sku === record.item_id);
    assert.equal(selected.offers.url, record.url);
    assert.equal(selected.offers.price.toFixed(2) + ' JOD', record.price);
    const size = url.searchParams.get('size');
    if (size) assert(product.includes(`name="size" value="${size}"`));
    const row = merchant[i].split('\t');
    assert.equal(row[0], record.item_id);
    assert.equal(row[5], record.price);
    assert.equal(row[6], record.url);
    const metaImage = meta[i].match(/https:\/\/[^"]+\.(?:jpe?g|png)"/)?.[0].slice(0, -1);
    assert(metaImage && existsSync('dist' + new URL(metaImage).pathname), meta[i]);
    assert(existsSync('dist' + new URL(row[7]).pathname), row[7]);
    assert.equal(row[12], String(selected.offers.shippingDetails.shippingRate.value) === '0' ? 'JO:0 JOD' : '');
    row[7] = metaImage;
    assert.equal(meta[i], row.slice(0, 11).map(v => '"' + v.replaceAll('"','""') + '"').join(','));
  }
  assert.deepEqual(pages, new Set(sitemap.filter(href => href.startsWith(origin + '/products/') && href !== origin + '/products/')));
});
