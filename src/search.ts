// The shop's search: finds what the customer means, however they typed it. No hamza, harakat, ة or «ال» to get right,
// other names people use (قزحة, برتقال, شهد), what it is good for (كحة, طاقة), and small spelling mistakes.
import { bundles, products, type Bundle, type Product } from './products';

export type SearchItem = Product | Bundle;
export type SearchResult = {
  items: SearchItem[];
  /** exact: all of it was understood. near: part of it is not something the shop has, so these are the closest. none: no word of it is; then the list is simply what there is. */
  fit: 'exact' | 'near' | 'none';
};

/** One spelling for every way people type a word: no harakat, one alef, ة = ه, ى and ئ = ي, no hamza, Persian keys too. */
export function fold(value: string): string {
  return value.normalize('NFKC').toLowerCase()
    .replace(/[\u064b-\u065f\u0670\u0640\u200b-\u200f]/g, '')
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
    .replace(/[أإآٱ]/g, 'ا').replace(/[ةەہ]/g, 'ه').replace(/[ىئیے]/g, 'ي').replace(/ؤ/g, 'و').replace(/ء/g, '')
    .replace(/[کگچ]/g, 'ك').replace(/پ/g, 'ب').replace(/ڤ/g, 'ف')
    // «سدررر» is «سدر».
    .replace(/(?<=\p{L})(\p{L})\1{2,}/gu, '$1')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** The word without «ال» and what comes before it: «السدر», «بالمكسرات», «للأطفال», «والبقدونس». */
const bare = (word: string) => word.match(/^[وف]?(?:بال|كال|عال|هال|ال|لل)(.{2,})$/)?.[1] ?? word;
/** The word as it is, and as it may have been meant: without «ال», without a joined letter («وعكبر»), or «عسلسدر» without its space. */
function forms(word: string): string[] {
  const rest = bare(word);
  const other = rest !== word ? rest : word.match(/^عسل(?:ال)?(.{3,})$/)?.[1] ?? word.match(/^[وفبلكع](\p{Script=Arabic}{3,})$/u)?.[1];
  return other ? [word, other] : [word];
}

/** Letters that sound alike or get swapped on the keyboard count as one: «حمظيات», «صدر بيشاور», «كزحة», «كينه». */
const sound = (word: string) => word
  .replace(/ظ/g, 'ض').replace(/ذ/g, 'د').replace(/[ثط]/g, 'ت').replace(/ص/g, 'س').replace(/ق/g, 'ك').replace(/(.)\1+/gu, '$1')
  .replace(/^(.{3,})[اه]$/u, '$1');
/** Only the consonants: «سيدر» and «سدير» are «سدر», «جرجر» is «جرجير». */
const bones = (word: string) => word.replace(/(?<=.)[اويeiou]/gu, '');

/** How many letters differ, two letters in the wrong order counting as one. Stops caring above `limit`. */
function differ(a: string, b: string, limit: number): number {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let before: number[] = [], last = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(last[j] + 1, row[j - 1] + 1, last[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last; last = row;
  }
  return last[b.length];
}

/** The word itself, or a part of it: also while the customer is still typing. */
function same(typed: string, word: string): number {
  if (typed === word) return 1;
  if (word.startsWith(typed)) return typed.length > 1 ? .92 : .8;
  if (word.length > 2 && typed.startsWith(word) && typed.length - word.length < 4) return .8;
  return typed.length > 2 && word.includes(typed) || word.length > 3 && typed.includes(word) ? .6 : 0;
}

/** A spelling mistake. Asked only about words that nothing in the shop answers to as they are. */
function misspelt(typed: string, word: string): number {
  const a = sound(typed), b = sound(bare(word)), short = Math.min(a.length, b.length), long = Math.max(a.length, b.length);
  if (short < 3) return 0;
  if (a === b) return .75;
  if (bones(a).length > 2 && bones(a) === bones(b)) return .65;
  if (short < 4) return 0;
  const limit = long > 6 ? 2 : 1, off = differ(a, b, limit);
  if (off <= limit) return .7 - off * .1;
  return a.length > 4 && b.length > a.length && differ(a, b.slice(0, a.length), 1) < 2 ? .45 : 0;
}

/** Other names, and in Latin letters; and what the product's own page says it is good for. */
const also: Record<string, { names?: string; good?: string }> = {
  jarjeer: { names: 'روكا كريمي مجمد جامد jarjir jarjer gargir rocca rocket', good: 'طاقه نشاط تعب ارهاق تحمل هرمون' },
  sidr: { names: 'سدره نبق بشاور sider seder', good: 'طاقه نشاط تعب ارهاق رياضه' },
  marar: { names: 'مر murar bitter', good: 'هضم معده اكسده' },
  'black-seed': { names: 'سودا اسود قزحه حبت nigella habbet baraka', good: 'مناعه صدر' },
  spring: { names: 'زهور زهر زهره ورد rabee flower', good: 'حلق كحه سعال زكام رشح' },
  white: { names: 'بيضا ثلج قشطه كريمي مجمد جامد abyad' },
  citrus: { names: 'برتقال ليمون حمضي حوامض orange lemon hamdiyat 7amdiyat', good: 'كحه سعال زكام رشح اطفال ولاد طفل' },
  'coriander-parsley': { names: 'كسبره kuzbara' },
  nuts: { names: 'لوز جوز كاجو mukassarat', good: 'طاقه بروتين فطور رياضه' },
  shoukayat: { names: 'شوك شوكه shokiyat', good: 'طاقه اكسده' },
  kina: { names: 'كيناوي كينيا يوكاليبتوس اوكالبتوس keena eucalyptus', good: 'حلق كحه سعال زكام رشح نوم اكسده' },
  honeycomb: { names: 'شهد اقراص قرص خليه نخاريب shahd sham3 comb wax', good: 'جيوب حلق لثه فم' },
  'royal-jelly': { names: 'ملكه ملكات رويال جيلي جلي بودره', good: 'نشاط حيويه طاقه بروتين' },
  pollen: { names: 'طلع غبار لقاح', good: 'بروتين طاقه نشاط' },
  'propolis-powder': { names: 'عكبير بروبوليس بودره ناعم akbar ekber', good: 'مناعه مضاد' },
  'propolis-liquid': { names: 'عكبير بروبوليس قطره قطاره نقط akbar ekber', good: 'مناعه مضاد' },
  'soap-honey': { names: 'saboon', good: 'بشره وجه' },
  'soap-honey-pollen': { names: 'saboon', good: 'بشره وجه' },
  'soap-honey-propolis': { names: 'saboon', good: 'بشره وجه' },
  'soap-royal-propolis': { names: 'ليفه saboon', good: 'بشره جسم' },
  'dermoder-sunscreen': { names: 'صن بلوك sunblock' },
  'dermoder-innova-mask': { names: 'انوفا مسك قناع' },
  'dermoder-hand-cream': { names: 'ايدين يد' },
  'dermoder-men-antiwrinkle': { names: 'رجال' },
  'dermoder-vitamin-c': { names: 'سي سيرم' },
  'dermoder-cleansing-gel': { names: 'غسول' },
  'bundle-winter': { names: 'بكجات باكج باكيج بوكس عرض عروض خصم هديه' },
  'bundle-power': { names: 'بكجات باكج باكيج بوكس عرض عروض خصم هديه', good: 'طاقه نشاط' },
};

/** Words that say nothing about which product: they are left out while there is anything else to go by. */
const small = new Set(('بدي بدنا بدك اريد ابي عايز اعطيني شو كم قديش بكم سعر اسعار سعره حق ثمن طلب اطلب اشتري شرا في فيه من عن على مع او يا هل هاد هاي عندكم عنا عندك موجود متوفر وين كيف كل '
  + 'كيلو كيلوين نص نصف ربع وقيه اوقيه غرام جرام غم مرطبان مرطبانات علبه عبوه حبه1 طبيعي طبيعيه اصلي اصليه بلدي صافي خام حر حره اردني مضمون جيد افضل احسن نوع انواع منتج منتجات شي اشي '
  + 'فوايد فايده فوائد نقا النقا توصيل مفيد منيح يفيد لل the of and with for a price buy pure natural kg g gram best').split(' '));
/** «عسل» only helps to choose between products; on its own it is a search like any other. */
const honey = new Set(['عسل', 'عصل', 'عسلل', 'honey', 'asal', '3asal', 'assal']);

type Word = { forms: string[]; weight: number };
/** One thing on the shelf: its words with how much each says about it, and how many words its name has besides «عسل». */
type Entry = { item: SearchItem; words: Word[]; own: number; honey: boolean };
const list = (value: string) => fold(value).split(' ').filter(Boolean);
const isHoney = (word: string) => forms(word).some(form => honey.has(form));
let shelf: Entry[] | undefined;
const entries = () => shelf ??= [...products, ...bundles].map(item => {
  const more = also[item.id] ?? {}, bundle = !('category' in item), brand = !bundle && item.category === 'dermoder' ? 'ديرمودير' : '';
  const named = list(item.name.ar), own = named.filter(word => !isHoney(word));
  const words: Word[] = [];
  const add = (value: string, weight: number) => list(value).forEach(word => words.push({ forms: forms(word), weight }));
  add(own[0] ?? '', 11); add(`${item.name.ar} ${item.name.en}`, 10); add(`${more.names ?? ''} ${brand} ${item.id}`, 9); add(more.good ?? '', 5);
  add(`${item.description.ar} ${item.description.en}`, bundle ? 5 : 3); // a bundle's description is what is inside it
  return { item, words, own: Math.max(1, own.length), honey: own.length < named.length };
});

/** The best this entry can say to one typed word. `least`: leave out the words that say no more than this about it. */
function answer(typed: string, entry: Entry, like: (typed: string, word: string) => number, least = 0): number {
  let best = 0;
  for (const { forms: known, weight } of entry.words) {
    if (weight <= least) continue;
    forms(typed).forEach((one, cut) => (like === misspelt ? known.slice(0, 1) : known).forEach(word => {
      const value = like(one, word);
      // A word cut down to three letters («لقاح» without its ل) is too little to look for inside other words.
      if (value === 1 || value && !(cut && one.length < 4)) best = Math.max(best, value * weight - cut * .2);
    }));
  }
  return best;
}

/** How well each thing on the shelf answers to one typed word. */
function hear(typed: string, all: Entry[]): number[] {
  const whole = all.map(entry => answer(typed, entry, (one, word) => one === word ? 1 : 0)), known = whole.some(value => value > 8);
  // Once the word is a name in the shop («كريم»), words that only begin with it («كريمي») hardly count.
  const parts = all.map((entry, index) => Math.max(whole[index], answer(typed, entry, same) * (known ? .3 : 1)));
  return parts.some(Boolean) ? parts : all.map(entry => answer(typed, entry, misspelt, 3));
}

export function search(query: string): SearchResult {
  const typed = list(query);
  if (!typed.length) return { items: products, fit: 'exact' };
  const wantsHoney = typed.some(isHoney);
  let words = typed.filter(word => !isHoney(word) && !forms(word).some(form => small.has(form)));
  const onlyHoney = !words.length && wantsHoney;
  if (!words.length) words = onlyHoney ? ['عسل'] : typed;

  const all = entries();
  const heard = words.map(word => hear(word, all));
  const ranked = all.map((entry, index) => {
    const each = heard.map(scores => scores[index]).filter(Boolean);
    let points = each.reduce((sum, value) => sum + value, 0);
    // Of two equal answers, the one whose name says little else comes first: «صابونة عسل» before «صابونة العسل والعكبر».
    if (points && !onlyHoney) points += 2 * each.filter(value => value > 8).length / entry.own + (wantsHoney && entry.honey ? 2 : 0);
    return { index, item: entry.item, points, words: each.length };
  }).filter(entry => entry.points > 0).sort((a, b) => b.points - a.points);
  if (!ranked.length) return { items: wantsHoney ? products.filter(product => product.category === 'honey') : products, fit: 'none' };

  // Everything that answers to all the words, best first; and what answers to some of them nearly as well («سدر ومرار»).
  const top = ranked[0].points, most = Math.max(...ranked.map(entry => entry.words));
  const kept = ranked.filter(entry => entry.points >= top * (entry.words === most ? .24 : .6));
  const understood = heard.every(scores => kept.some(entry => scores[entry.index]));
  return { items: kept.map(entry => entry.item), fit: understood ? 'exact' : 'near' };
}
