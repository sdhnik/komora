// Ядро Komora: із залишку, норми й статусу навчання (облік — у hospoda-core/stock) виводить
// групу товару, кількість до купівлі і потребу в перевірці.
// Усі функції чисті: на вході товар, події, налаштування і дата, на виході дані.

import { PERISHABLE_DAYS, replay as coreReplay } from 'hospoda-core/stock';
import { OVERDUE_DAYS } from './constants.js';
import { daysBetween, addDays, isoWeekday } from './dates.js';
import { shopTrip } from './shop.js';
import { bestPack, shopWeekOf } from './plan.js';
import { usesOf, lackOf, packsFor } from './planStock.js';
import { menuFilter } from './menu.js';
import { deductMode } from './cooklog.js';

// Облік запасів (журнал → залишок, швидкість, партії, упаковки) спільний з Піччю — у ядрі.
export { NEVER, initialRate, parseBought, bucketOf, activeEvents } from 'hospoda-core/stock';

/** Стан товару на дату today: завжди з термінами придатності й обліком упаковок (див. replay ядра). */
export const replay = (product, events, today, cook = null, mode = null) => coreReplay(product, events, today, cook, mode, { packs: true });

/**
 * Значення покупки «кількість@розмір упаковки». Розмір пишемо завжди, навіть коли він як у картці: інакше після зміни
 * картки (інша пачка чи марка) стара покупка стала б іншою кількістю. Записи без розміру (до 0.37) — за карткою.
 */
export const boughtValue = (packs, size, product) => `${packs}@${size > 0 ? size : product.packSize || 1}`;

/** На вагу: потреба плану вгору до 50 г (0,05 кг / л), а не до цілого кілограма. */
export const weighed = (need, unit) => {
  const step = unit === 'kg' || unit === 'l' ? 0.05 : unit === 'g' || unit === 'ml' ? 50 : 1;
  return Math.max(step, Math.round(Math.ceil(need / step - 1e-9) * step * 1000) / 1000);
};

/** Горизонт: днів до закупів, наступних після найближчих (звичайно ще 7), + запас. */
export function horizon(today, settings) {
  const { trip, next } = shopTrip(today, settings);
  return { trip, H: daysBetween(today, next) + settings.bufferDays };
}

/** Прогноз для одного товару. */
export function forecast(product, state, settings, today) {
  const { H } = horizon(today, settings);
  const r = state.rate;
  const S = state.stock;
  const days = S === null ? null : S / r;

  let group = 'unknown';
  if (days !== null) group = days < H ? 'now' : days < H + 7 ? 'next' : 'stock';

  let packs = 1;
  if (S !== null || group === 'unknown') {
    const need = r * H - (S ?? 0);
    packs = Math.max(1, Math.ceil(need / product.packSize - 1e-9));
    if (product.shelfLifeDays) {
      packs = Math.min(packs, Math.max(1, Math.floor((r * product.shelfLifeDays) / product.packSize)));
    }
  }

  const checkedToday = state.lastCheck === today;
  let checkReason = null;
  // Готували із залишку на кілька упаковок і відтоді не перевіряли: скільки з них відкрито, невідомо.
  const cooked = state.history.reduce((m, e) => (e.type === 'cooked' && e.date > m ? e.date : m), '');
  if (!checkedToday) {
    if (S === null) checkReason = 'unknown';
    else if (state.status === 'learning' && days < H + 7) checkReason = 'learning';
    else if (state.status === 'known' && state.zeroAt && daysBetween(state.zeroAt, today) > OVERDUE_DAYS) checkReason = 'overdue';
    else if (state.packs?.unsure > 0 && cooked >= (state.lastCheck ?? '')) checkReason = 'unsure';
  }

  const need = S === null ? null : Math.max(0, r * H - S);
  return { days, group, packs, need, checkReason };
}

/** Частина журналу готування для одного товару (див. cookUsage у cooklog.js). */
export const cookOf = (usage, productId) =>
  (usage?.start && usage.byProduct?.has(productId) ? { start: usage.start, items: usage.byProduct.get(productId) } : null);

/**
 * «Купую й одразу з'їдаю» (сінабон): дні тижня ISO, коли товар з'являється у Списку. [] — звичайний запас.
 * Такий товар не має залишку, не вчиться й не йде в перевірку.
 */
export const buyDaysOf = (p) => String(p.buyDays ?? '').split(/[,\s]+/).map(Number).filter((d) => d >= 1 && d <= 7);
export const isEatNow = (p) => buyDaysOf(p).length > 0;

/** Товар «одразу з'їдаю» у Списку: сьогодні його день і сьогодні його ще не купили. */
export function eatNowDue(product, history, today) {
  if (!buyDaysOf(product).includes(isoWeekday(today))) return false;
  return !history.some((e) => e.type === 'bought' && e.date === today);
}

const STORAGE_ORDER = { cupboard: 0, fridge: 1, freezer: 2 };

/**
 * Усе, що потрібно головним екранам: стан кожного товару, список на тиждень і перевірка.
 * menu — меню тижня з Печі (menuUseOf): товари страв без дня не йдуть у список і перевірку,
 * а лежать окремо в offMenu.
 * dishes — страви плану від сьогодні до кінця тижня закупів (weekPlanUse): за ними видно, що з запасу доживе.
 */
export function buildWeek(products, events, settings, today, usage = null, menu = null, requests = null, counted = null, dishes = null) {
  const { trip, H } = horizon(today, settings);
  const off = menuFilter(menu);
  // План тижня з Печі (requests ≠ null): товари лише для страв купуються рівно під план (buyRequests).
  const inRecipes = new Set(menu?.inRecipes || []);
  const recipeOnly = (p) => !!requests && (menu?.inRecipes || []).includes(p.id) && !p.outsideRecipes;
  const items = products
    .filter((p) => !p.archived)
    .map((p) => {
      if (isEatNow(p)) {
        const state = { ...replay(p, events, today), status: 'eat', stock: null, zeroAt: null };
        return { product: p, state, eat: true, due: eatNowDue(p, state.history, today), days: null, group: 'eat', packs: 1, need: null, checkReason: null, offMenu: false };
      }
      const state = replay(p, events, today, cookOf(usage, p.id), deductMode(p, inRecipes));
      const fc = forecast(p, state, settings, today);
      let req = requests?.get(p.id);
      let fit = null; // упаковки з урахуванням термінів
      // Довге зберігання (олія, соуси, крупи): Піч рахувала від свого знімка запасу, а тут запас живий —
      // докупити = потреба плану − те, що доживе до своєї страви (після «Уточнити залишок» це вже точно).
      // Страви до початку тижня (недільні, коли закупи в суботу) беруть із запасу першими.
      // Швидкопсувне (до 10 днів) — рівно на тиждень, як порахувала Піч.
      if (req && req.need !== null && req.need !== undefined && !(p.shelfLifeDays > 0 && p.shelfLifeDays <= PERISHABLE_DAYS) && state.stock !== null) {
        const cook = cookOf(usage, p.id);
        const mode = deductMode(p, inRecipes);
        const uses = mode === 'recipe' && dishes ? usesOf(p, dishes, { week: shopWeekOf(trip), need: req.need, today, cooked: cook?.items }) : null;
        let qty;
        if (uses) {
          const x = { product: p, events, uses, cook, buyDate: trip };
          qty = lackOf(x);
          if (qty > 1e-9 && p.packType !== 'weight') fit = packsFor(x, qty);
        } else qty = req.need - Math.max(0, state.stock - state.rate * Math.max(0, daysBetween(today, trip)));
        req = qty > 1e-9 ? { ...req, qty } : null;
      }
      // Товар страв плану, якого Піч не порахувала (немає грамів чи ваги штуки): рядка запиту немає —
      // купуємо за звичним споживанням, як без плану, а не ховаємо (ревю 10 грудня).
      if (!req && recipeOnly(p) && !off(p) && !counted?.has(p.id)) return { product: p, state, ...fc, offMenu: false };
      // Пораховано, і вдома вистачає (qty 0, а для довгого зберігання — після звірки з живим запасом).
      if (req && !(req.qty > 1e-9)) req = null;
      if (req) {
        // Під план: те, чого бракує на страви (+ звичне споживання, якщо товар купується й поза рецептами).
        const need = recipeOnly(p) ? req.qty : req.qty + (fc.group === 'now' ? fc.need ?? 0 : 0);
        const pack = p.packType === 'weight' ? { size: weighed(need, p.unit), packs: 1, name: null, code: null } : fit?.pack ?? bestPack(p, need);
        return { product: p, state, ...fc, group: 'now', need, packs: pack.packs, plan: { qty: req.qty, pack, ...(fit ? { sizes: fit.sizes } : {}), week: shopWeekOf(trip), ids: req.ids || [] }, offMenu: false };
      }
      // Товар лише для страв, на які вистачає запасу: під план купувати не треба.
      if (recipeOnly(p) && !off(p)) return { product: p, state, ...fc, covered: true, offMenu: false };
      return { product: p, state, ...fc, offMenu: off(p) };
    });

  const byDays = (a, b) => (a.days ?? -1) - (b.days ?? -1);
  const list = items.filter((x) => x.group === 'now' && !x.offMenu && !x.covered).sort(byDays)
    .concat(items.filter((x) => x.eat && x.due));
  const offMenu = items.filter((x) => x.group === 'now' && x.offMenu).sort(byDays);
  const check = items
    .filter((x) => x.checkReason && !x.offMenu)
    .sort((a, b) => STORAGE_ORDER[a.product.storage] - STORAGE_ORDER[b.product.storage] || byDays(a, b));
  const groups = {
    now: items.filter((x) => x.group === 'now').sort(byDays), // «Запаси» показують усе, і поза меню
    next: items.filter((x) => x.group === 'next').sort(byDays),
    stock: items.filter((x) => x.group === 'stock').sort(byDays),
    unknown: items.filter((x) => x.group === 'unknown'),
    eat: items.filter((x) => x.eat),
  };
  const known = items.filter((x) => x.state.status === 'known' || x.eat).length;

  return { today, trip, H, planWeek: requests ? shopWeekOf(trip) : null, items, list, offMenu, check, groups, known, total: items.length };
}
