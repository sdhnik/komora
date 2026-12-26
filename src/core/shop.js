// Коли найближчі закупи: одне правило з Піччю й автоменю — у ядрі (hospoda-core/shopping).
// Звичний день і разові дати тижнів лежать у вкладці settings; тут — їхня копія на телефоні (meta 'shopRows').

import { shopSettings, nextTrip, tripFor, usualTrip, shopDatesOf, SHOP_DAY_ID, SHOP_DATE_PREFIX, SEED_AT } from 'hospoda-core/shopping';
import { addDays } from './dates.js';

const isShop = (id) => id === SHOP_DAY_ID || id.startsWith(SHOP_DATE_PREFIX);

/** Рядки settings про закупи: з кількох копій одного рядка (таблиця, телефон) лишається пізніша. */
export function mergeShopRows(...lists) {
  const byId = new Map();
  for (const r of lists.flat()) {
    const id = String(r?.id ?? '').trim();
    if (!isShop(id)) continue;
    const row = { id, value: String(r.value ?? '').trim(), updatedAt: String(r.updatedAt ?? '') };
    if (!byId.has(id) || byId.get(id).updatedAt < row.updatedAt) byId.set(id, row);
  }
  return [...byId.values()];
}

/** Рядки телефона, пізніші за ті самі рядки в таблиці (або відсутні там): таблиця відстала. SEED_AT — не вибір людини. */
export function shopRowsBehind(local, remote) {
  const there = new Map(mergeShopRows(remote).map((r) => [r.id, r.updatedAt]));
  return local.filter((r) => r.updatedAt > SEED_AT && r.updatedAt > (there.get(r.id) ?? ''));
}

/** settings Комори → правило закупів: спільне (settings.shop) або лише звичний день цього телефона. */
export const shopOf = (settings) => settings.shop ?? shopSettings([], settings.shoppingDay);

/** Найближчі закупи: { trip, week, usual, changed, next } — next: закупи після них. */
export function shopTrip(today, settings) {
  const shop = shopOf(settings);
  const t = nextTrip(today, shop);
  return { ...t, next: tripFor(addDays(t.week, 7), shop) };
}

/**
 * Що можна обрати, торкнувшись дати в Списку: { week, trip, usual, options: [дати від сьогодні], missed }.
 * missed — закупи попереднього тижня, які перенесли раніше за звичний день, а той ще не минув:
 * якщо поїхати не вийшло, їх можна повернути { week, trip, usual }.
 */
export function shopChoice(today, settings) {
  const shop = shopOf(settings);
  const { trip, week, usual } = nextTrip(today, shop);
  const prev = addDays(week, -7);
  const was = tripFor(prev, shop);
  const back = usualTrip(prev, shop.day);
  return {
    week, trip, usual,
    options: shopDatesOf(week).filter((d) => d >= today),
    missed: was < today && back >= today ? { week: prev, trip: was, usual: back } : null,
  };
}

/**
 * Два тижні для календаря дати закупів: тиждень перед планом і сам тиждень плану (week — понеділок).
 * Клітинка: { date, day, ok — можна обрати, on — обрана дата, today, usual — звичний день }.
 */
export function shopCalendar(week, today, { trip, usual, options }) {
  const can = new Set(options);
  const row = (from) => Array.from({ length: 7 }, (_, i) => {
    const date = addDays(from, i);
    return { date, day: Number(date.slice(8)), ok: can.has(date), on: date === trip, today: date === today, usual: date === usual };
  });
  return [row(addDays(week, -7)), row(week)];
}
