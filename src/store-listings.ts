// The same stock, prices, pictures and cart keys on the storefront, in search and in catalog feeds.
import { bundles, BUNDLE_KEY, products, productPath, sizePrice, studioShots, type Product } from './products';
import { origins } from './seo';
import { text } from './text';

export const site = 'https://honeynaqaa.com';
export const shopName = 'عسل النقاء';
export const facebookPage = 'https://www.facebook.com/61594460062194/';
export const reviewLink = 'https://search.google.com/local/writereview?placeid=ChIJp1teDAB7GxUR6s9ks6ICzZw';

// Bundles keep their checkout key and stay separate from the honey sold by weight.
const bundleSize = text('بكج', 'Bundle');
export const listings: Product[] = [...products, ...bundles.map(item => ({
  ...item, category: 'all' as const, tone: bundleSize,
  quantities: [{ key: BUNDLE_KEY, label: bundleSize, grams: bundleSize, multiplier: 1 }],
}))];
export const isBundle = (product: Product) => product.quantities[0].key === BUNDLE_KEY;

export function brandOf(p: Product) {
  if (p.category === 'dermoder') return 'Dermoder';
  if (p.id === 'soap-royal-propolis') return 'النحل الملكي';
  if (p.id.startsWith('soap-')) return 'Bee Protectors';
  return shopName;
}

export const groups = [
  { id: 'honey', title: 'العسل الطبيعي وخلطات العسل', short: 'العسل', guide: '/articles/honey-types/', link: 'قارن النكهة واللون بين الأنواع' },
  { id: 'bee', title: 'شمع العسل ومنتجات خلية النحل', short: 'منتجات النحل', guide: '/articles/bee-products/', link: 'ما الفرق بين العكبر وحبوب اللقاح وغذاء الملكات؟' },
  { id: 'bundles', title: 'بكجات العسل', short: 'البكجات', guide: '/delivery/', link: 'طريقة الطلب والتوصيل' },
  { id: 'soap', title: 'صابون العسل والعكبر', short: 'الصابون', guide: '/articles/honey-soap/', link: 'كيف تختار صابونة العسل؟' },
  { id: 'dermoder', title: 'ديرمودير للعناية بالبشرة', short: 'ديرمودير', guide: '/articles/dermoder-skin-care/', link: 'دليل منتجات ديرمودير' },
].map(group => ({ ...group, items: listings.filter(p =>
  (isBundle(p) ? 'bundles' : p.id.startsWith('soap-') ? 'soap' : p.category) === group.id) }));

export const listingPhoto = (p: Product) => studioShots[p.id] ? `/images/spin/${p.id}-main.webp`
  : p.id === 'bundle-winter' ? '/images/winter-bundle.webp' : p.image;

/** Meta's catalog takes only JPEG or PNG pictures of at least 500 x 500, so its file points to copies in /images/feed/. */
const metaPhoto = (p: Product) => p.id === 'dermoder-sunscreen' || listingPhoto(p).endsWith('.webp') ? `/images/feed/${p.id}.jpg` : listingPhoto(p);

/** Google refuses pictures with prices or writing added on top, and from 31 January 2027 any under 500 x 500,
 * so products that only have a poster use the clean picture of the product itself. The site keeps its posters. */
export const googlePhoto = (p: Product) => studioShots[p.id] ? listingPhoto(p) : `/images/feed/clean/${p.id}.jpg`;

export function choices(p: Product) {
  const multiple = p.quantities.length > 1;
  const url = site + productPath(p.id);
  return p.quantities.map(q => {
    const label = q.grams.ar === q.label.ar ? q.label.ar : `${q.label.ar} (${q.grams.ar})`;
    return {
      key: q.key, label, size: q.label.en,
      sku: multiple ? `${p.id}-${q.key}` : p.id,
      title: multiple ? `${p.name.ar} – ${label}` : p.name.ar,
      price: sizePrice(p, q), url: multiple ? `${url}?size=${encodeURIComponent(q.key)}` : url,
    };
  });
}

// Export plain public product facts only. No customer data or tracking identifiers.
export function catalogFiles() {
  const items = listings.flatMap(p => choices(p).map(v => ({
    item_id: v.sku, title: v.title, url: v.url, price: `${v.price.toFixed(2)} JOD`,
    description: [p.description.ar, origins[p.id]].filter(Boolean).join(' '),
    brand: brandOf(p), seller_name: shopName, seller_url: site + '/', image_url: site + listingPhoto(p),
    // Jordan only. Do not submit to a platform defaulting to US until JO/JOD is enabled there.
    target_countries: ['JO'],
    availability: 'in_stock', condition: 'new', offer_id: `naqaa-${v.sku}`,
    ...(p.quantities.length > 1 ? { group_id: p.id, listing_has_variations: true, variant_dict: { size: v.size } } : {}),
  })));
  const headers = ['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'brand', 'item_group_id', 'size'];
  const rows = items.map(v => [v.item_id, v.title, v.description, 'in stock', v.condition, v.price, v.url,
    v.image_url, v.brand, v.group_id ?? '', v.variant_dict?.size ?? '']);
  const metaPhotos = listings.flatMap(p => choices(p).map(() => site + metaPhoto(p)));
  const metaRows = rows.map((row, i) => row.map((value, column) => headers[column] === 'image_link' ? metaPhotos[i] : value));
  const googlePhotos = listings.flatMap(p => choices(p).map(() => site + googlePhoto(p)));
  // The shop packs its own honey, so it has no barcode. Other brands are left blank rather than guessed.
  const googleRows = rows.map((row, i) => [...row.map((value, column) => headers[column] === 'image_link' ? googlePhotos[i] : value),
    items[i].brand === shopName ? 'no' : '',
    // Delivery is in this bundle's price. Every other row follows the delivery rule set in Merchant Center.
    items[i].item_id === 'bundle-power' ? 'JO:0 JOD' : '']);
  const quote = (s: string) => '"' + s.replace(/"/g, '""') + '"';
  return {
    'products.jsonl': items.map(v => JSON.stringify(v)).join('\n') + '\n',
    'meta.csv': [headers, ...metaRows].map(row => row.map(quote).join(',')).join('\r\n') + '\r\n',
    'merchant.tsv': [[...headers, 'identifier_exists', 'shipping(country:price)'], ...googleRows].map(row => row.map(s => s.replace(/[\t\r\n]/g, ' ')).join('\t')).join('\n') + '\n',
  };
}
