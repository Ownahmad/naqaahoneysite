import { text } from './text';

type Localized = ReturnType<typeof text>;
export type FilterKey = 'all' | 'honey' | 'bee' | 'dermoder';
// `short` is the chip text on phones, where the product grid is two columns wide.
// `price` sets a size's price by hand; without it the price is the kilo price times `multiplier` (the size's weight in kilos).
type QuantityOption = { key: string; label: Localized; grams: Localized; multiplier: number; short?: Localized; price?: number };
export type Product = { id: string; name: Localized; description: Localized; price: number; image: string; category: FilterKey; tone: Localized; quantities: QuantityOption[] };

const quantities = {
  kilo: { key: 'kilo', label: text('1 kg', '1 kg'), grams: text('1 kg', '1 kg'), multiplier: 1 },
  half: { key: 'half', label: text('500 g', '500 g'), grams: text('500 g', '500 g'), multiplier: .5 },
  ounce: { key: 'ounce', label: text('وقية (250 g)', '250 g'), grams: text('وقية (250 g)', '250 g'), multiplier: .25, short: text('250 g', '250 g') },
  piece: { key: 'piece', label: text('قطعة', 'Piece'), grams: text('1 قطعة', '1 piece'), multiplier: 1 },
  jar: { key: 'jar', label: text('عبوة', 'Jar'), grams: text('1 عبوة', '1 jar'), multiplier: 1 },
  bottle: { key: 'bottle', label: text('عبوة', 'Bottle'), grams: text('1 عبوة', '1 bottle'), multiplier: 1 },
};
// Only some honeys also come in a 250 g jar (wuqiyya): sidr, jarjeer, citrus, black-seed, marar, white and nuts.
const honeySizes = [quantities.kilo, quantities.half];
const honeySizesWithOunce = [...honeySizes, quantities.ounce];
const q = (key: string, arLabel: string, enLabel: string, arGrams: string, enGrams: string): QuantityOption =>
  ({ key, label: text(arLabel, enLabel), grams: text(arGrams, enGrams), multiplier: 1 });

export const products: Product[] = [
  { id: 'jarjeer', name: text('عسل الجرجير', 'Arugula Honey'), description: text("عسل متبلور من زهرة نبات الجرجير، متوفر بالكيلو ونصف الكيلو والوقية.", "Crystallized honey from arugula flowers, in 1 kg, 500 g and 250 g jars."), price: 26, image: '/images/arugula-honey-promo.jpg', category: 'honey', tone: text('متبلور', 'Crystallized'), quantities: [...honeySizes, { ...quantities.ounce, price: 7 }] },
  { id: 'sidr', name: text('عسل سدر بيشاور', 'Peshawar Sidr Honey'), description: text("عسل سدر بيشاور بطعم قوي، متوفر بالكيلو ونصف الكيلو والوقية.", "Bold-tasting Peshawar sidr honey in 1 kg, 500 g and 250 g jars."), price: 24, image: '/images/peshawar-sidr-honey-promo.jpg', category: 'honey', tone: text('داكن', 'Dark'), quantities: honeySizesWithOunce },
  { id: 'marar', name: text('عسل مرار', 'Marar Honey'), description: text("عسل مرار بمذاق بري فريد، متوفر بثلاثة أوزان.", "Marar honey with a distinctive wild taste, in three jar sizes."), price: 22, image: '/images/marar-honey-product.webp', category: 'honey', tone: text('ذهبي', 'Golden'), quantities: honeySizesWithOunce },
  { id: 'kina', name: text('عسل كينا', 'Eucalyptus Honey'), description: text("عسل طبيعي من أزهار شجر الكينا، لونه غامق مائل للحمرة، متوفر بالكيلو ونصف الكيلو.", "Natural honey from eucalyptus blossom, dark with a red tint, in 1 kg and 500 g jars."), price: 22, image: '/images/spin/kina-main.webp', category: 'honey', tone: text('داكن', 'Dark'), quantities: honeySizes },
  { id: 'black-seed', name: text('عسل حبة البركة', 'Black Seed Honey'), description: text("عسل داكن من نبات حبة البركة، المعروف بالقزحة، متوفر بثلاثة أوزان.", "Dark honey from the black seed plant, available in three jar sizes."), price: 12, image: '/images/black-seed-honey-promo.jpg', category: 'honey', tone: text('داكن', 'Dark'), quantities: honeySizesWithOunce },
  { id: 'spring', name: text('عسل أزهار الربيع', 'Spring Blossom Honey'), description: text("عسل ذهبي من رحيق أزهار الربيع الصحراوية، متوفر بالكيلو ونصف الكيلو.", "Golden honey from desert spring blossom nectar, in 1 kg and 500 g jars."), price: 22, image: '/images/spring-honey-product.webp', category: 'honey', tone: text('ذهبي', 'Golden'), quantities: honeySizes },
  { id: 'white', name: text('عسل أبيض', 'White Honey'), description: text("عسل ناصع كالثلج، ناعم كالقشطة، بحلاوة هادئة تذوب في الفم.", "Snow-white honey with a creamy texture and a mellow sweetness that melts in the mouth."), price: 24, image: '/images/IMG-20260916-WA0010_1789507618319.jpg', category: 'honey', tone: text('فاتح', 'Light'), quantities: honeySizesWithOunce },
  { id: 'citrus', name: text('عسل الحمضيات', 'Citrus Honey'), description: text("عسل الحمضيات بمذاق لذيذ وراقٍ، متوفر بالكيلو ونصف الكيلو والوقية.", "Citrus honey with a delicate flavor, in 1 kg, 500 g and 250 g jars."), price: 12, image: '/images/citrus-honey-promo.jpg', category: 'honey', tone: text('ذهبي', 'Golden'), quantities: honeySizesWithOunce },
  { id: 'coriander-parsley', name: text('عسل الكزبرة والبقدونس', 'Coriander & Parsley Honey'), description: text("عسل طبيعي من أزهار الكزبرة والبقدونس، متوفر بالكيلو ونصف الكيلو.", "Natural honey from coriander and parsley flowers, in 1 kg and 500 g jars."), price: 18, image: '/images/spin/coriander-parsley-main.webp', category: 'honey', tone: text('ذهبي', 'Golden'), quantities: [quantities.kilo, quantities.half] },
  { id: 'nuts', name: text('عسل المكسرات', 'Honey with Nuts'), description: text("مزيج غني من العسل الطبيعي والمكسرات الفاخرة، متوفر بثلاثة أوزان.", "A rich blend of natural honey and premium nuts, available in three jar sizes."), price: 14, image: '/images/IMG-20260916-WA0004_1789507618408.jpg', category: 'honey', tone: text('داكن', 'Dark'), quantities: honeySizesWithOunce },
  { id: 'shoukayat', name: text('عسل الشوكيات', 'Thistle Honey'), description: text("عسل الشوكيات بطعم طبيعي وطابع بري قوي، متوفر بالكيلو ونصف الكيلو.", "Thistle honey with a bold, wild flavor, in 1 kg and 500 g jars."), price: 22, image: '/images/IMG-20260916-WA0018_1789507618445.jpg', category: 'honey', tone: text('ذهبي', 'Golden'), quantities: honeySizes },
  // Kept out of the honey category: the year-end gift counts kilos of honey, and the comb is not part of it.
  { id: 'honeycomb', name: text('شمع العسل', 'Honeycomb'), description: text('شهد العسل بشمعه، متوفر بـ 300 و400 و500 غرام.', 'Honey still in its comb, in 300 g, 400 g and 500 g boxes.'), price: 10, image: '/images/honeycomb.jpg', category: 'bee', tone: text('شهد', 'Comb'), quantities: [{ ...quantities.half, price: 10 }, { key: 'g400', label: text('400 g', '400 g'), grams: text('400 g', '400 g'), multiplier: .4, price: 8 }, { key: 'g300', label: text('300 g', '300 g'), grams: text('300 g', '300 g'), multiplier: .3, price: 6 }] },
  { id: 'royal-jelly', name: text('غذاء ملكات النحل', 'Royal Jelly'), description: text("غذاء ملكات النحل من عسل النقاء، في عبوة 10 غرامات.", "Pure Honey royal jelly in a 10 g jar."), price: 6, image: '/images/IMG-20260916-WA0009_1789507618253.jpg', category: 'bee', tone: text('١٠ غ', '10 g'), quantities: [q('jar', '١٠ غ', '10 g', 'عبوة', 'Jar')] },
  { id: 'soap-honey', name: text('صابونة عسل', 'Honey Soap'), description: text("صابونة عسل Bee Protectors لتنظيف البشرة بلطف وترطيبها.", "Bee Protectors honey soap for gentle cleansing and moisturizing."), price: 3, image: '/images/IMG-20260916-WA0012_1789507618229.jpg', category: 'bee', tone: text('قطعة', 'Piece'), quantities: [quantities.piece] },
  { id: 'soap-honey-pollen', name: text('صابونة العسل وحبوب اللقاح', 'Honey & Pollen Soap'), description: text("صابونة Bee Protectors بالعسل وحبوب اللقاح للعناية بالبشرة وترطيبها.", "Bee Protectors honey and pollen soap for skin care and moisturizing."), price: 3, image: '/images/IMG-20260916-WA0003_1789507618428.jpg', category: 'bee', tone: text('قطعة', 'Piece'), quantities: [quantities.piece] },
  { id: 'soap-honey-propolis', name: text('صابونة العسل والعكبر', 'Honey & Propolis Soap'), description: text("صابونة Bee Protectors تجمع العسل وصمغ النحل «العكبر» في قالب واحد.", "A Bee Protectors soap bar made with honey and bee propolis."), price: 3, image: '/images/IMG-20260916-WA0017_1789507618164.jpg', category: 'bee', tone: text('قطعة', 'Piece'), quantities: [quantities.piece] },
  { id: 'soap-royal-propolis', name: text('صابونة ملكية', 'Royal Soap'), description: text("صابونة النحل الملكي بالعسل والعكبر والليف لتنظيف الجسم وتقشيره.", "Royal Bee Soap with honey, propolis and loofah for cleansing and exfoliating the body."), price: 4, image: '/images/royal-bee-soap.jpg', category: 'bee', tone: text('قطعة', 'Piece'), quantities: [quantities.piece] },
  { id: 'pollen', name: text('حبوب اللقاح', 'Bee Pollen'), description: text("حبوب لقاح يجمعها النحل من الأزهار، في عبوة 100 غرام.", "Flower pollen collected by bees, in a 100 g jar."), price: 3, image: '/images/IMG-20260916-WA0008_1789507618298.jpg', category: 'bee', tone: text('١٠٠ غ', '100 g'), quantities: [q('jar', '١٠٠ غ', '100 g', 'عبوة', 'Jar')] },
  { id: 'propolis-powder', name: text('عكبر مطحون نقي', 'Pure Ground Propolis'), description: text("عكبر مطحون من صمغ النحل النقي، متوفر بالعبوة.", "Ground propolis made from pure bee resin, available by the jar."), price: 4, image: '/images/IMG-20260916-WA0005_1789507618342.jpg', category: 'bee', tone: text('عبوة', 'Jar'), quantities: [quantities.jar] },
  { id: 'propolis-liquid', name: text('عكبر صمغ النحل السائل', 'Liquid Bee Propolis'), description: text("صمغ النحل السائل «الذهب السائل للطبيعة»، في عبوة 30 مل بقطّارة.", "Liquid bee propolis, “nature’s liquid gold,” in a 30 ml dropper bottle."), price: 4, image: '/images/IMG-20260916-WA0006_1789507618381.jpg', category: 'bee', tone: text('٣٠ مل', '30 ml'), quantities: [q('bottle', '٣٠ مل', '30 ml', 'عبوة', 'Bottle')] },
  { id: 'dermoder-sunscreen', name: text('كريم Dermosoleil الواقي من الشمس', 'Dermosoleil Sunscreen'), description: text("واقي شمس Dermosoleil للوجه بعامل SPF 50 وحماية من أشعة UVA وUVB.", "Dermosoleil SPF 50 facial sunscreen with UVA and UVB protection."), price: 20, image: '/images/812990724_1383492617096993_3836960517116203646_n_1789665145339.jpg', category: 'dermoder', tone: text('SPF 50', 'SPF 50'), quantities: [q('bottle', 'عبوة', 'Bottle', '٧٥ مل', '75 ml')] },
  { id: 'dermoder-innova-mask', name: text('ماسك Innova', 'Innova Mask'), description: text("ماسك Innova لتنظيف المسام وإزالة الشوائب والزيوت الزائدة، للبشرة العادية والدهنية.", "Innova mask for cleansing pores and removing excess oil and impurities from normal and oily skin."), price: 4, image: '/images/814050130_2139297053656146_4393227939445027234_n_1789665145340.jpg', category: 'dermoder', tone: text('ماسك', 'Mask'), quantities: [q('pack', 'عبوة', 'Pack', 'ماسك', 'Mask')] },
  { id: 'dermoder-hand-cream', name: text('كريم علاجي لليدين والأظافر', 'Therapeutic Hand & Nail Cream'), description: text("كريم ديرمودير لليدين والأظافر بزبدة الشيا واليوريا، سريع الامتصاص وبملمس غير دهني.", "Fast-absorbing Dermoder hand and nail cream with shea butter and urea and a non-greasy finish."), price: 4.75, image: '/images/805997552_1055504580696648_243007979501876567_n_1789665145342.jpg', category: 'dermoder', tone: text('كريم', 'Cream'), quantities: [q('jar', 'عبوة', 'Jar', 'كريم', 'Cream')] },
  { id: 'dermoder-avocado-milk', name: text('حليب الأفوكادو للبشرة الجافة', 'Avocado Milk for Dry Skin'), description: text("حليب ديرمودير الغني بالأفوكادو، لتنظيف البشرة الجافة بلطف وترطيبها.", "Dermoder avocado milk for gentle cleansing and moisturizing of dry skin."), price: 22, image: '/images/797415944_1593355299000210_3864108541652966378_n_1789665145344.jpg', category: 'dermoder', tone: text('بشرة جافة', 'Dry skin'), quantities: [q('bottle', 'عبوة', 'Bottle', 'حليب جسم', 'Body milk')] },
  { id: 'dermoder-men-antiwrinkle', name: text('كريم رجالي مكثف للتجاعيد', "Men's Intensive Anti-Wrinkle Cream"), description: text("كريم ديرمودير دي مين للعناية بمظهر التجاعيد، بتركيبة خفيفة ومرطبة للرجال.", "Dermoder D Men cream for the appearance of wrinkles, with a lightweight moisturizing formula."), price: 18.75, image: '/images/808218460_1468370305115626_7927449223874735277_n_1789665145344.jpg', category: 'dermoder', tone: text('٥٠ مل', '50 ml'), quantities: [q('bottle', 'عبوة', 'Bottle', '٥٠ مل', '50 ml')] },
  { id: 'dermoder-vitamin-c', name: text('سيروم فيتامين C', 'Vitamin C Serum'), description: text("سيروم ديرمودير بفيتامين C المركّز للعناية بنضارة البشرة وإشراقتها.", "Dermoder concentrated vitamin C serum for a brighter-looking complexion."), price: 16.95, image: '/images/808321774_2310134333088039_1455991504232203143_n_1789665145345.jpg', category: 'dermoder', tone: text('سيروم', 'Serum'), quantities: [q('bottle', 'عبوة', 'Bottle', 'سيروم', 'Serum')] },
  { id: 'dermoder-cleansing-gel', name: text('جل مقشر ومنظف Dermoder', 'Dermoder Exfoliating Cleansing Gel'), description: text("جل ديرمودير لتنظيف وتقشير الوجه والجسم وإزالة الشوائب وخلايا الجلد الميتة.", "Dermoder exfoliating gel for cleansing the face and body and removing impurities and dead skin cells."), price: 19.95, image: '/images/809585272_1123856079996861_5395134766329259573_n_1789665145348.jpg', category: 'dermoder', tone: text('٢٥٠ مل', '250 ml'), quantities: [q('bottle', 'عبوة', 'Bottle', '٢٥٠ مل', '250 ml')] },
];

export const sizePrice = (product: Product, size: QuantityOption) => size.price ?? Number((product.price * size.multiplier).toFixed(2));
export const productPath = (id: string) => `/products/${id}/`;
export const productThumbnail = (id: string) => `/catalog-thumbnails/${id}.webp`;

// Products with new studio shots on white: a clean main photo (/images/spin/<id>-main.webp).
// Only the presence of a key matters; the `spin` values are leftovers from the old six-frame spin and are not read.
// The 3D jar on product pages comes from public/models/ (models.json + <id>-wrap/-top.webp).
export const studioShots: Record<string, { spin: boolean }> = {
  sidr: { spin: true }, white: { spin: false }, citrus: { spin: true }, marar: { spin: true }, kina: { spin: true }, 'black-seed': { spin: true },
  jarjeer: { spin: true }, spring: { spin: true }, 'propolis-liquid': { spin: true }, 'propolis-powder': { spin: true },
  pollen: { spin: true }, nuts: { spin: true }, 'royal-jelly': { spin: true }, 'coriander-parsley': { spin: true },
};

// Bundles from the "offers" section. They go in the cart like products (quantity key "bundle").
export type Bundle = { id: string; name: Localized; description: Localized; image: string; artworkClass: string; price: number };
export const bundles: Bundle[] = [
  { id: 'bundle-winter', name: text('بكج الشتاء', 'Winter Bundle'), description: text('كيلو عسل حمضيات، وعكبر، وقزحة سائلة.', '1 kg of citrus honey, propolis, and liquid black seed paste.'), image: '/images/winter-bundle-title.svg', artworkClass: '', price: 15 },
  { id: 'bundle-power', name: text('بكج القوة', 'Power Bundle'), description: text('عسل جرجير مع 10 غرامات من غذاء ملكات النحل البودرة. السعر شامل التوصيل لكل المملكة.', 'Arugula honey with 10 g of powdered royal jelly. Includes delivery throughout Jordan.'), image: '/images/power-bundle.webp', artworkClass: 'bundle-photo-cropped', price: 15 },
];
export const BUNDLE_KEY = 'bundle';

/**
 * Delivery in JOD: 2 anywhere in Jordan, free in New Zarqa (the only free area) and on orders of 30 JOD or more, counted
 * before delivery. The power bundle's price already includes delivery. While no city is chosen the 2 JOD is counted, so the
 * total a customer sees never goes up later. Shared by the cart, the checkout and the Worker, like the prices.
 */
export const FREE_DELIVERY_CITY = 'الزرقاء الجديدة';
export const DELIVERY_FEE = 2;
export const FREE_DELIVERY_FROM = 30;
/** The same rule in words, for the checkout and the pages. */
export const deliveryRule = text('التوصيل دينارين لجميع أنحاء المملكة، ومجاني للزرقاء الجديدة وللطلبات من 30 دينار وفوق.', 'Delivery is 2 JOD anywhere in Jordan, and free in New Zarqa and on orders of 30 JOD or more.');
export function deliveryFee(city: string | null | undefined, productIds: string[], goods: number): number {
  if (productIds.includes('bundle-power') || city === FREE_DELIVERY_CITY) return 0;
  return Math.round(goods * 100) >= FREE_DELIVERY_FROM * 100 ? 0 : DELIVERY_FEE;
}

/**
 * One cart line, resolved from the catalog: the name, the size label and the unit price.
 * Shared by the cart in the browser and by the Worker, which recomputes every price on its side.
 */
export function orderLine(productId: string, quantityKey: string): { name: Localized; size: Localized; unitPrice: number; thumb: string } | null {
  if (quantityKey === BUNDLE_KEY) {
    const bundle = bundles.find(entry => entry.id === productId);
    return bundle ? { name: bundle.name, size: text('بكج', 'Bundle'), unitPrice: bundle.price, thumb: bundle.image } : null;
  }
  const product = products.find(entry => entry.id === productId);
  const quantity = product?.quantities.find(entry => entry.key === quantityKey);
  if (!product || !quantity) return null;
  return { name: product.name, size: quantity.label, unitPrice: sizePrice(product, quantity), thumb: productThumbnail(product.id) };
}
