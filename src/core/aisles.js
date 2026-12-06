// Відділи магазину: Список групується за ними, щоб іти магазином без повернень.
// Відділ товару — з колонки aisle (ядро 1.9.0), а порожня колонка — за іконкою.
// Порядок відділів — налаштування aisleOrder на телефоні (як ви йдете своїм магазином).

import { iconCategory, SPICE_ICON_IDS } from './icons.js';

export const AISLES = [
  { id: 'produce', name: 'Овочі й фрукти' },
  { id: 'bread', name: 'Хліб і випічка' },
  { id: 'meat', name: 'М’ясо й риба' },
  { id: 'dairy', name: 'Молочне та яйця' },
  { id: 'frozen', name: 'Заморожене й готове' },
  { id: 'grocery', name: 'Бакалія' },
  { id: 'spices', name: 'Спеції й соуси' },
  { id: 'sweet', name: 'Солодке' },
  { id: 'drink', name: 'Напої' },
  { id: 'home', name: 'Побут і гігієна' },
  { id: 'other', name: 'Інше' },
];

const IDS = new Set(AISLES.map((a) => a.id));
const NAME = Object.fromEntries(AISLES.map((a) => [a.id, a.name]));
export const aisleName = (id) => NAME[id] ?? NAME.other;

// Іконки, чий відділ у магазині інший, ніж їхня категорія в словнику.
const BY_ICON = {
  spices: 'spices', dried_herbs: 'spices', cinnamon: 'spices', salt: 'spices', soy_sauce: 'spices',
  canned_tuna: 'grocery', mixed_berries: 'frozen',
};
const BY_CATEGORY = { veg: 'produce', fruit: 'produce', bread: 'bread', meat: 'meat', dairy: 'dairy', ready: 'frozen', grocery: 'grocery', sweet: 'sweet', drink: 'drink', home: 'home' };

/** Відділ за іконкою (коли в товарі не вибрано свого). */
export function autoAisle(icon) {
  if (SPICE_ICON_IDS.has(icon)) return 'spices';
  return BY_ICON[icon] ?? BY_CATEGORY[iconCategory(icon)] ?? 'other';
}

/** Відділ товару: свій вибір або за іконкою. */
export const aisleOf = (p) => (IDS.has(p.aisle) ? p.aisle : autoAisle(p.icon));

/** Порядок відділів з налаштувань: невідомі відкидаються, відсутні (нові) — у кінець у типовому порядку. */
export function aisleOrder(saved) {
  const list = (Array.isArray(saved) ? saved : []).filter((id, i, a) => IDS.has(id) && a.indexOf(id) === i);
  return [...list, ...AISLES.map((a) => a.id).filter((id) => !list.includes(id))];
}

/** Перемістити відділ на крок угору (-1) чи вниз (+1). */
export function moveAisle(order, id, step) {
  const o = aisleOrder(order);
  const i = o.indexOf(id);
  const j = i + step;
  if (i < 0 || j < 0 || j >= o.length) return o;
  [o[i], o[j]] = [o[j], o[i]];
  return o;
}

/** Позиції Списку → [{ id, name, items }] у порядку відділів; порядок усередині відділу зберігається. */
export function groupByAisle(items, saved) {
  const groups = new Map(aisleOrder(saved).map((id) => [id, []]));
  for (const x of items) groups.get(aisleOf(x.product)).push(x);
  return [...groups].filter(([, xs]) => xs.length).map(([id, xs]) => ({ id, name: aisleName(id), items: xs }));
}

/** Ті самі позиції, упорядковані за відділами (без заголовків): для «Запасів». */
export const sortByAisle = (items, saved) => groupByAisle(items, saved).flatMap((g) => g.items);
