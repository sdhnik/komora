// Українські підписи і форматування для інтерфейсу.

import { toDays } from '../core/dates.js';

export const plural = (n, forms) => {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? forms[2] : b === 1 ? forms[0] : b >= 2 && b <= 4 ? forms[1] : forms[2];
};

const PACK = {
  bottle: ['пляшка', 'пляшки', 'пляшок'],
  pack: ['пачка', 'пачки', 'пачок'],
  tray: ['лоток', 'лотки', 'лотків'],
  package: ['упаковка', 'упаковки', 'упаковок'],
  loaf: ['буханка', 'буханки', 'буханок'],
  chunk: ['шматок', 'шматки', 'шматків'],
  jar: ['банка', 'банки', 'банок'],
};
// «1,5 лотка», «2,5 шматка»: дробове число — родовий однини.
const FRACTION = { tray: 'лотка', chunk: 'шматка' };
const UNIT = { g: 'г', kg: 'кг', ml: 'мл', l: 'л', pcs: 'шт' };
export const STORAGE_LABEL = { cupboard: 'Шафа', fridge: 'Холодильник', freezer: 'Морозилка' };

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const num = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

export function amount(n, unit) {
  // менше кілограма чи літра — грамами: план просить «на вагу 350 г», а не «0,35 кг»
  if (unit === 'kg' && n > 0 && n < 1) return `${num(Math.round(n * 1000))} г`;
  if (unit === 'l' && n > 0 && n < 1) return `${num(Math.round(n * 1000))} мл`;
  if (unit === 'g' && n >= 1000) return `${num(n / 1000)} кг`;
  if (unit === 'ml' && n >= 1000) return `${num(n / 1000)} л`;
  return `${num(n)} ${UNIT[unit] ?? unit}`;
}

/** Ліва частина картки: що саме береться. Повертає [жирне, сіре]. */
export function packLabel(p, packs = 1, size = p.packSize) {
  if (p.packType === 'piece') return ['Поштучно', ''];
  if (p.packType === 'weight') return ['На вагу', ` · ${amount(packs * size, p.unit)}`];
  const name = cap((PACK[p.packType] ?? PACK.package)[0]);
  if (p.packType === 'loaf' || (p.unit === 'pcs' && size === 1 && p.packSize === 1)) return [name, ''];
  return [name, ` · ${amount(size, p.unit)}`];
}

/**
 * Скільки вдома за розрахунком Комори: «≈ 1,5 пачки · 300 г», «≈ 4 шт», «≈ 650 г».
 * null — залишок невідомий або вже закінчилось (це й так видно з днів).
 */
export function stockLabel(p, stock) {
  if (stock === null || stock === undefined || !Number.isFinite(stock) || stock <= 1e-9) return null;
  const units = p.unit === 'pcs' ? Math.max(1, Math.round(stock)) : ['g', 'ml'].includes(p.unit) ? (stock >= 100 ? Math.round(stock / 10) * 10 : Math.max(1, Math.round(stock)))
    : ['kg', 'l'].includes(p.unit) && stock < 1 ? Math.max(0.01, Math.round(stock * 100) / 100) : Math.round(stock * 10) / 10;
  if (p.packType === 'weight' || !(p.packSize > 0)) return `≈ ${amount(units, p.unit)}`;
  if (p.packType === 'piece' || (p.unit === 'pcs' && p.packSize === 1 && p.packType !== 'loaf')) return `≈ ${num(Math.max(1, Math.round(stock)))} шт`;
  const forms = PACK[p.packType] ?? PACK.package;
  const ratio = stock / p.packSize;
  const packs = Math.round(ratio * 2) / 2;
  if (ratio < 0.5 && p.unit === 'pcs' && p.packSize === 1) return 'менше половини';
  if (ratio < 0.5) return `≈ ${amount(units, p.unit)}`; // менше пів упаковки — лише кількість
  const word = Number.isInteger(packs) ? plural(packs, forms) : (FRACTION[p.packType] ?? forms[1]);
  const tail = p.unit === 'pcs' && p.packSize === 1 ? '' : ` · ${amount(units, p.unit)}`;
  return `≈ ${num(packs)} ${word}${tail}`;
}

/** Чи можна для товару вибрати інший розмір упаковки при покупці. */
export const sizeEditable = (p) => p.packType !== 'piece' && p.packType !== 'loaf';
export const unitLabel = (u) => UNIT[u] ?? u;

/** «3 пляшки · 1 л», «6 шт», «На вагу 1 кг». */
export function boughtLabel(p, packs, size = p.packSize) {
  if (p.packType === 'piece') return `${packs} шт`;
  if (p.packType === 'weight') return `на вагу ${amount(packs * size, p.unit)}`;
  const forms = PACK[p.packType] ?? PACK.package;
  const tail = p.packType === 'loaf' || (p.unit === 'pcs' && size === 1) ? '' : ` · ${amount(size, p.unit)}`;
  return `${packs} ${plural(packs, forms)}${tail}`;
}

/** «вистачить ~5 днів», «закінчиться завтра». */
export function daysLabel(days) {
  if (days === null || days === undefined) return 'залишок невідомий';
  if (days < 1) return days <= 0.05 ? 'закінчилось' : 'закінчиться сьогодні';
  if (days < 2) return 'закінчиться завтра';
  const d = Math.round(days);
  if (d >= 60) {
    const m = Math.round(d / 30);
    return `вистачить ~${m} ${plural(m, ['місяць', 'місяці', 'місяців'])}`;
  }
  return `вистачить ~${d} ${plural(d, ['день', 'дні', 'днів'])}`;
}

export const isUrgent = (days) => days !== null && days < 2;

/** Скільки вистачає однієї упаковки, з поточної швидкості. */
export function rateLabel(p, rate) {
  if (p.packType === 'piece') return `~${num(Math.round(rate * 7 * 10) / 10)} шт на тиждень`;
  const days = p.packSize / rate;
  const what = p.packType === 'weight' ? amount(p.packSize, p.unit) : `1 ${(PACK[p.packType] ?? PACK.package)[0]}`;
  if (days >= 13 && days < 60) {
    const w = Math.round(days / 7);
    return `${what} ≈ на ${w} ${plural(w, ['тиждень', 'тижні', 'тижнів'])}`;
  }
  if (days >= 60) return `${what} ≈ на ${Math.round(days / 30)} міс.`;
  const d = Math.max(1, Math.round(days));
  return `${what} ≈ на ${d} ${plural(d, ['день', 'дні', 'днів'])}`;
}

const MONTHS = ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'];
const WEEKDAYS = ['Неділя', 'Понеділок', 'Вівторок', 'Середа', 'Четвер', 'Пʼятниця', 'Субота'];
const WD_SHORT = ['нд', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

const parts = (iso) => {
  const d = new Date(toDays(iso) * 86400000);
  return { day: d.getUTCDate(), month: d.getUTCMonth(), wd: d.getUTCDay() };
};
export const dayMonth = (iso) => { const p = parts(iso); return `${p.day} ${MONTHS[p.month]}`; };
export const longDate = (iso) => { const p = parts(iso); return `${WEEKDAYS[p.wd]}, ${p.day} ${MONTHS[p.month]}`; };
export const shortDate = (iso) => { const p = parts(iso); return `${WD_SHORT[p.wd]}, ${p.day} ${MONTHS[p.month]}`; };
/** «13.12» та «нд, 13.12.2026» — для заголовка Списку, що має влазити в один рядок. */
export const dayNum = (iso) => { const p = parts(iso); return `${p.day}.${String(p.month + 1).padStart(2, '0')}`; };
export const numDate = (iso) => { const p = parts(iso); return `${WD_SHORT[p.wd]}, ${p.day}.${String(p.month + 1).padStart(2, '0')}.${iso.slice(0, 4)}`; };
export const shortDay = (iso) => { const p = parts(iso); return `${p.day} ${MONTHS[p.month].slice(0, 3)}`; };

export const CHECK_OPTIONS = [
  { id: 'none', label: 'Вже нема', hint: 'додам у список' },
  { id: 'week', label: 'До тижня', hint: 'додам у список' },
  { id: 'twoWeeks', label: '1–2 тижні', hint: 'наступної неділі' },
  { id: 'more', label: 'Більше двох тижнів', hint: 'поки не потрібно' },
];
export const CHECK_LABEL = { none: '«Вже нема»', week: '«До тижня»', twoWeeks: '«1–2 тижні»', more: '«Більше двох тижнів»', unknown: '«Не знаю»' };

// «Купую й одразу з'їдаю»: дні тижня ISO (1 = понеділок).
export const WEEKDAY_SHORT = ['', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'];
const EVERY = ['', 'щопонеділка', 'щовівторка', 'щосереди', 'щочетверга', 'щоп’ятниці', 'щосуботи', 'щонеділі'];
/** «щосуботи» або «Сб, Нд». */
export const buyDaysLabel = (days) => (days.length === 1 ? EVERY[days[0]] : [...days].sort().map((d) => WEEKDAY_SHORT[d]).join(', '));
