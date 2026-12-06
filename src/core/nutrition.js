// Етикетки: поживність на 100 г, штрихкоди, типові значення й Open Food Facts.
// Поля товару: barcode (кілька кодів через кому, різні марки), kcal100, protein100, carbs100, fat100,
// nutritionSource (label | off | typical), gramsPerPiece (вага штуки для штучного, unit = pcs).
// Один штрихкод належить одному товару.

import { iconCategory } from './icons.js';

/**
 * Типові значення для товарів без етикетки (овочі, фрукти, яйця, базова бакалія), за іконкою товару.
 * [ккал, білки, вуглеводи, жири] на 100 г їстівної частини; piece — вага однієї штуки без шкірки, г.
 * Джерело: середні значення USDA FoodData Central, округлені.
 */
const T = (kcal, protein, carbs, fat, piece = null) => ({ kcal, protein, carbs, fat, piece });
export const TYPICAL = {
  egg: T(143, 12.6, 0.7, 9.5, 55),
  zucchini: T(17, 1.2, 3.1, 0.3, 200),
  potato: T(77, 2, 17, 0.1, 150),
  sweet_potato: T(86, 1.6, 20, 0.1, 200),
  tomato: T(18, 0.9, 3.9, 0.2, 120),
  cucumber: T(15, 0.7, 3.6, 0.1, 200),
  carrot: T(41, 0.9, 9.6, 0.2, 70),
  onion: T(40, 1.1, 9.3, 0.1, 110),
  garlic: T(149, 6.4, 33, 0.5, 5),
  avocado: T(160, 2, 8.5, 14.7, 150),
  broccoli: T(34, 2.8, 6.6, 0.4, 300),
  cabbage: T(25, 1.3, 5.8, 0.1, 1000),
  pepper: T(26, 1, 6, 0.3, 150),
  chili: T(40, 1.9, 8.8, 0.4, 15),
  eggplant: T(25, 1, 5.9, 0.2, 300),
  mushroom: T(22, 3.1, 3.3, 0.3, 20),
  corn: T(86, 3.3, 19, 1.4, 150),
  lettuce: T(15, 1.4, 2.9, 0.2, 300),
  herbs: T(36, 2.9, 6.3, 0.8, 30),
  ginger: T(80, 1.8, 18, 0.8, 50),
  apple: T(52, 0.3, 14, 0.2, 180),
  pear: T(57, 0.4, 15, 0.1, 170),
  banana: T(89, 1.1, 23, 0.3, 120),
  orange: T(47, 0.9, 12, 0.1, 150),
  lemon: T(29, 1.1, 9.3, 0.3, 100),
  peach: T(39, 0.9, 10, 0.3, 150),
  kiwi: T(61, 1.1, 15, 0.5, 75),
  mango: T(60, 0.8, 15, 0.4, 300),
  pineapple: T(50, 0.5, 13, 0.1, 1000),
  grapes: T(69, 0.7, 18, 0.2),
  strawberry: T(32, 0.7, 7.7, 0.3),
  blueberries: T(57, 0.7, 14, 0.3),
  cherries: T(63, 1.1, 16, 0.2),
  mixed_berries: T(45, 0.8, 11, 0.3),
  watermelon: T(30, 0.6, 7.6, 0.2),
  melon: T(34, 0.8, 8.2, 0.2),
  // Бакалія, на якій часто немає таблиці
  salt: T(0, 0, 0, 0),
  water: T(0, 0, 0, 0),
  sugar: T(400, 0, 100, 0),
  vanilla_sugar: T(400, 0, 100, 0),
  bouillon_cubes: T(267, 17, 22, 14, 10),
  honey: T(304, 0.3, 82, 0),
  oil: T(884, 0, 0, 100),
  // Сухі крупи, пластівці, макарони, бобові (у сухому вигляді, як на пачці)
  oatmeal: T(375, 13, 60, 7),
  buckwheat: T(343, 13, 68, 3.4),
  rice: T(360, 7, 79, 0.6),
  brown_rice: T(362, 7.5, 76, 2.7),
  pasta: T(355, 12.5, 71, 1.5),
  spaghetti: T(355, 12.5, 71, 1.5),
  flour: T(364, 10, 76, 1),
  couscous: T(376, 12.8, 77, 0.6),
  bulgur: T(342, 12.3, 76, 1.3),
  quinoa: T(368, 14, 64, 6),
  lentils: T(352, 24.6, 63, 1.1),
  chickpeas: T(378, 20.5, 63, 6),
  beans: T(333, 23.6, 60, 0.8),
  nuts: T(567, 25.8, 16, 49),
  mixed_nuts: T(607, 20, 21, 54),
  raisins: T(299, 3.1, 79, 0.5),
  passata: T(32, 1.5, 6, 0.2),
  soy_sauce: T(53, 8, 4.9, 0.6),
};

// Спеції й сухі трави: одна іконка на всі, тож значення шукаємо за назвою. Сухі, на 100 г (USDA, округлено).
export const SPICES = [
  ['паприк', 'Паприка', T(282, 14, 54, 13)],
  ['чилі кайєн', 'Чилі мелений', T(282, 13.5, 50, 14)],
  ['перець', 'Перець чорний', T(251, 10, 64, 3.3)],
  ['кмин зір кумин', 'Кмин (зіра)', T(375, 18, 44, 22)],
  ['куркум', 'Куркума', T(312, 9.7, 67, 3.3)],
  ['кориц', 'Кориця', T(247, 4, 81, 1.2)],
  ['каррі карі', 'Каррі', T(325, 14, 56, 14)],
  ['коріандр кінз', 'Коріандр', T(298, 12, 55, 18)],
  ['імбир', 'Імбир мелений', T(335, 9, 72, 4.2)],
  ['часник', 'Часник сушений', T(331, 17, 73, 0.7)],
  ['цибул', 'Цибуля сушена', T(341, 10, 79, 1)],
  ['орегано', 'Орегано', T(265, 9, 69, 4.3)],
  ['базилік', 'Базилік сушений', T(233, 23, 48, 4)],
  ['чебрец тим\'ян тимьян', 'Чебрець', T(276, 9, 64, 7.4)],
  ['розмарин', 'Розмарин', T(331, 4.9, 64, 15)],
  ['лавр', 'Лавровий лист', T(313, 7.6, 75, 8.4)],
  ['кріп', 'Кріп сушений', T(253, 20, 56, 4.4)],
  ['мускат', 'Мускатний горіх', T(525, 5.8, 49, 36)],
  ['гвоздик', 'Гвоздика', T(274, 6, 66, 13)],
  ['гірчиц', 'Гірчиця (насіння)', T(508, 26, 28, 36)],
  ['хмел сунел', 'Хмелі-сунелі', T(290, 12, 55, 9)],
  ['прованс італійськ трав', 'Прованські трави', T(270, 10, 62, 6)],
  ['кардамон', 'Кардамон', T(311, 11, 68, 6.7)],
  ['ваніл', 'Ваніль', T(288, 0.1, 13, 0.1)],
  ['м’ят мят', 'М’ята сушена', T(285, 20, 52, 6)],
];
// Ключі — початки слів, через пробіл; перший збіг виграє.
const SPICE_ICONS = new Set(['spices', 'dried_herbs', 'cinnamon', 'paprika', 'chili_flakes', 'turmeric', 'curry', 'black_pepper_ground', 'cumin', 'ground_coriander', 'nutmeg', 'ground_ginger', 'oregano', 'dried_basil', 'thyme', 'rosemary', 'dried_mint', 'bay_leaf', 'mixed_herbs']);
const GENERIC_SPICE = T(290, 12, 58, 8);
function spiceFor(name) {
  const n = String(name ?? '').toLowerCase();
  const hit = SPICES.find(([keys]) => keys.split(' ').some((k) => k.length >= 3 && n.includes(k)));
  return hit ? hit[2] : null;
}

export const typicalFor = (p) => TYPICAL[p.icon] ?? (SPICE_ICONS.has(p.icon) ? spiceFor(p.name) ?? GENERIC_SPICE : null);

/** Поля товару з типових значень. */
export function typicalFields(p) {
  const t = typicalFor(p);
  if (!t) return null;
  const out = { kcal100: t.kcal, protein100: t.protein, carbs100: t.carbs, fat100: t.fat, nutritionSource: 'typical' };
  if (p.unit === 'pcs' && t.piece && !p.gramsPerPiece) out.gramsPerPiece = t.piece;
  return out;
}

export const hasNutrition = (p) => typeof p.kcal100 === 'number' && Number.isFinite(p.kcal100);
export const isLive = (p) => !p.deleted && !p.archived;
/** Їжа: побутові товари (мило, папір, засоби) етикетки не потребують. */
export const isFood = (p) => iconCategory(p.icon) !== 'home';

/** Коди товару. */
export const codesOf = (p) => String(p.barcode ?? '').split(/[,\s]+/).map((c) => c.trim()).filter(Boolean);
export const normCode = (code) => String(code ?? '').replace(/\D/g, '');

/** Товар, якому належить код (видалені не рахуються, архівні — так: код за ними лишається). */
export function findByCode(products, code) {
  const c = normCode(code);
  if (!c) return null;
  return products.find((p) => !p.deleted && codesOf(p).includes(c)) ?? null;
}

export const withCode = (p, code) => {
  const c = normCode(code);
  const codes = codesOf(p);
  return codes.includes(c) ? p.barcode ?? '' : [...codes, c].join(',');
};
export const withoutCode = (p, code) => codesOf(p).filter((c) => c !== normCode(code)).join(',');

// ---------- етикетка кожного штрихкоду (ядро 1.8) ----------
// codeLabels — JSON { код: { name, kcal100, protein100, carbs100, fat100, packSize } }, codeNow — марка, куплена останньою.
// Цифри codeNow стоять у kcal100…fat100 самого товару: Піч і Безмін читають лише їх.
// Товари до 1.8 мають цифри без прив'язки: вони належать першому коду, доки codeLabels порожнє.

const NUTR = ['kcal100', 'protein100', 'carbs100', 'fat100'];
const pickNutr = (o) => Object.fromEntries(NUTR.filter((k) => typeof o[k] === 'number' && Number.isFinite(o[k])).map((k) => [k, o[k]]));

function storedLabels(p) {
  try {
    const m = JSON.parse(p.codeLabels || '{}');
    return m && typeof m === 'object' && !Array.isArray(m) ? m : {};
  } catch {
    return {};
  }
}

/** Код, чиї цифри зараз у товарі, або null. */
export function currentCode(p) {
  const codes = codesOf(p);
  if (p.codeNow && codes.includes(p.codeNow)) return p.codeNow;
  if (!p.codeNow && Object.keys(storedLabels(p)).length === 0 && hasNutrition(p)) return codes[0] ?? null;
  return null;
}

/** Етикетки всіх кодів товару, разом з неявною етикеткою поточного коду. */
export function labelMap(p) {
  const m = storedLabels(p);
  const codes = new Set(codesOf(p));
  const out = Object.fromEntries(Object.entries(m).filter(([c]) => codes.has(c)));
  const cur = currentCode(p);
  if (cur && !out[cur] && hasNutrition(p)) out[cur] = pickNutr(p);
  return out;
}

/** Етикетка коду або null. */
export const labelOf = (p, code) => labelMap(p)[normCode(code)] ?? null;

const json = (m) => (Object.keys(m).length ? JSON.stringify(m) : '');

/**
 * Зміни товару: етикетка коду code (name, kcal100…, packSize). makeCurrent — цифри стають цифрами товару.
 * Без коду — правка поточних цифр товару (і етикетки поточного коду, якщо він є).
 */
export function withLabel(p, code, fields, { name, packSize, makeCurrent = true } = {}) {
  const c = normCode(code);
  const m = labelMap(p);
  const nutr = pickNutr(fields);
  if (!c) {
    const cur = currentCode(p);
    if (cur) m[cur] = { ...m[cur], ...nutr };
    return { ...fields, codeLabels: json(m), ...(cur ? { codeNow: cur } : {}) };
  }
  const prev = m[c] ?? {};
  const label = { ...nutr };
  const nm = name ?? prev.name;
  if (nm) label.name = nm;
  const size = packSize ?? prev.packSize;
  if (size) label.packSize = size;
  m[c] = label;
  const patch = { barcode: withCode(p, c), codeLabels: json(m) };
  if (makeCurrent || c === currentCode(p)) Object.assign(patch, fields, { codeNow: c });
  else { const cur = currentCode(p); if (cur) patch.codeNow = cur; }
  return patch;
}

/** Купили (відсканували) марку code: її етикетка стає цифрами товару. null — нічого не змінюється. */
export function useCode(p, code) {
  const c = normCode(code);
  const m = labelMap(p);
  if (!m[c] || c === currentCode(p)) return null;
  return { ...pickNutr(m[c]), codeLabels: json(m), codeNow: c, nutritionSource: p.nutritionSource ?? 'label' };
}

/** Прибрати код з товару разом з його етикеткою. Цифри товару лишаються. */
export function dropCode(p, code) {
  const c = normCode(code);
  const m = labelMap(p);
  const cur = currentCode(p);
  delete m[c];
  return { barcode: withoutCode(p, c), codeLabels: json(m), codeNow: cur && cur !== c ? cur : '-' };
}

/** Рядок картки для коду: «Lidl · 250 ккал» або «без етикетки». */
export function codeLine(p, code) {
  const l = labelOf(p, code);
  if (!l) return 'без етикетки';
  return [l.name, typeof l.kcal100 === 'number' ? `${String(Math.round(l.kcal100 * 10) / 10).replace('.', ',')} ккал` : null].filter(Boolean).join(' · ') || 'етикетка є';
}

/** Короткий рядок для картки: «73 ккал · Б 8 · В 3,6 · Ж 2». */
export function nutritionLine(p) {
  if (!hasNutrition(p)) return null;
  const n = (v) => (typeof v === 'number' ? String(Math.round(v * 10) / 10).replace('.', ',') : '—');
  return `${n(p.kcal100)} ккал · Б ${n(p.protein100)} · В ${n(p.carbs100)} · Ж ${n(p.fat100)}`;
}

/** Що заповнити: товари без поживності, поділені на «типові» і «потрібна етикетка». */
export function labelTodo(products, recipeUse = {}) {
  const live = products.filter((p) => isLive(p) && isFood(p));
  const missing = live.filter((p) => !hasNutrition(p));
  const typical = missing.filter((p) => typicalFor(p));
  const need = missing
    .filter((p) => !typicalFor(p))
    .map((p) => ({ product: p, recipes: recipeUse[p.id] ?? 0 }))
    .sort((a, b) => b.recipes - a.recipes || a.product.name.localeCompare(b.product.name, 'uk'));
  return { total: live.length, done: live.length - missing.length, typical, need };
}

/** Скільки рецептів Печі використовують кожен товар (з аркуша ingredients). */
export function recipeUseOf(rows = []) {
  const sets = new Map();
  for (const r of rows) {
    const pid = String(r.productId ?? '').trim();
    if (!pid) continue;
    if (!sets.has(pid)) sets.set(pid, new Set());
    sets.get(pid).add(String(r.recipeId));
  }
  return Object.fromEntries([...sets].map(([k, v]) => [k, v.size]));
}

// ---------- Open Food Facts ----------

// Категорія OFF (en:ground-coffees) → іконка Комори, щоб упізнати наявний товар з іншою назвою.
// Порядок важливий: конкретніше раніше.
const OFF_ICONS = [
  ['coffee', 'coffee'], ['tea', 'tea'], ['cocoa', 'coffee'],
  ['oat', 'oatmeal'], ['buckwheat', 'buckwheat'], ['brown-rice', 'brown_rice'], ['rice', 'rice'], ['couscous', 'couscous'], ['bulgur', 'bulgur'], ['quinoa', 'quinoa'],
  ['spaghetti', 'spaghetti'], ['pasta', 'pasta'], ['flour', 'flour'], ['sugar', 'sugar'], ['salt', 'salt'], ['honey', 'honey'],
  ['lentil', 'lentils'], ['chickpea', 'chickpeas'], ['bean', 'beans'], ['nut', 'nuts'], ['raisin', 'raisins'],
  ['olive-oil', 'oil'], ['vegetable-oil', 'oil'], ['oils', 'oil'], ['butter', 'butter'],
  ['quark', 'cottage_cheese'], ['cottage-cheese', 'cottage_cheese'], ['sour-cream', 'sour_cream'], ['kefir', 'kefir'], ['yogurt', 'yogurt'], ['cheese', 'cheese'], ['milk', 'milk'],
  ['egg', 'egg'], ['bread', 'bread'], ['juice', 'juice'], ['water', 'water'], ['chocolate', 'choco'], ['biscuit', 'cookie'], ['jam', 'jam'],
  ['tuna', 'canned_tuna'], ['salmon', 'salmon'], ['fish', 'fish'], ['chicken', 'chicken'], ['sausage', 'sausage'], ['tomato-sauce', 'passata'], ['soy-sauce', 'soy_sauce'],
];
export function offIcon(tags = []) {
  const list = (Array.isArray(tags) ? tags : []).map((t) => String(t).replace(/^[a-z]{2}:/, '')).reverse(); // найконкретніша категорія — остання
  for (const t of list) for (const [k, icon] of OFF_ICONS) if (t === k || t.startsWith(`${k}`) && /^(-|s\b|s-|es\b|$)/.test(t.slice(k.length)) || t.includes(`-${k}`)) return icon;
  return null;
}

const OFF_FIELDS = 'categories_tags,product_name,product_name_uk,generic_name,brands,nutriments,product_quantity,product_quantity_unit,quantity';
export const offUrl = (code) => `https://world.openfoodfacts.org/api/v2/product/${normCode(code)}.json?fields=${OFF_FIELDS}`;

const num = (v) => {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const round1 = (v) => (v === null ? null : Math.round(v * 10) / 10);

/** Відповідь OFF → { name, kcal100, protein100, carbs100, fat100, size, unit } або null, якщо товару немає. */
export function parseOff(json) {
  if (!json || json.status !== 1 || !json.product) return null;
  const pr = json.product;
  const n = pr.nutriments || {};
  // ккал на 100 г; якщо є лише кДж — переводимо; якщо лише «приготоване» (кава, супи з пакета) — беремо його
  const kcalOf = (sfx) => {
    const kcal = num(n[`energy-kcal${sfx}`]);
    if (kcal !== null) return kcal;
    const kj = num(n[`energy-kj${sfx}`]) ?? num(n[`energy${sfx}`]);
    return kj === null ? null : kj / 4.184;
  };
  const prepared = kcalOf('_100g') === null && kcalOf('_prepared_100g') !== null;
  const sfx = prepared ? '_prepared_100g' : '_100g';
  const kcal = kcalOf(sfx);
  const name = [pr.product_name_uk || pr.product_name || pr.generic_name, pr.brands?.split(',')[0]?.trim()]
    .filter(Boolean).join(' · ');
  let size = num(pr.product_quantity);
  let unit = String(pr.product_quantity_unit || '').toLowerCase();
  if (!['g', 'ml'].includes(unit)) { size = null; unit = null; }
  return {
    name: name || 'Без назви',
    kcal100: kcal === null ? null : Math.round(kcal),
    protein100: round1(num(n[`proteins${sfx}`])),
    carbs100: round1(num(n[`carbohydrates${sfx}`])),
    fat100: round1(num(n[`fat${sfx}`])),
    prepared,
    icon: offIcon(pr.categories_tags),
    size,
    unit,
  };
}

/** Запит до OFF. null — товару в базі немає; помилка мережі кидається далі. */
export async function fetchOff(code, fetcher = globalThis.fetch) {
  const res = await fetcher(offUrl(code), { headers: { Accept: 'application/json' } });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Food Facts: ${res.status}`);
  return parseOff(await res.json());
}

/** Розмір з етикетки в одиницях товару (г/кг/мл/л) або null, якщо не порівнюється. */
export function sizeInUnit(off, p) {
  if (!off?.size || !off.unit) return null;
  const base = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000] }[p.unit];
  if (!base || base[0] !== off.unit) return null;
  return Math.round((off.size / base[1]) * 1000) / 1000;
}

/** Найімовірніші товари для назви з етикетки: спільні основи слів, спершу без поживності. */
export function suggestProducts(products, name, limit = 2, icon = null) {
  const words = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3).map((w) => w.slice(0, 5));
  const target = new Set(words(name));
  return products
    .filter(isLive)
    .map((p) => ({ p, score: words(p.name).filter((w) => target.has(w)).length + (icon && p.icon === icon ? 0.5 : 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || Number(hasNutrition(a.p)) - Number(hasNutrition(b.p)))
    .slice(0, limit)
    .map((x) => x.p);
}
