// Синхронізація з таблицею «Господа» через ядро (hospoda-core).
// Телефон — робоча копія. Спершу локальна черга змін переходить у чергу ядра й відправляється,
// потім забираємо з таблиці товари, події й журнал готування Печі.

import { readOutbox, clearOutbox, mergeRemote, getMeta, setMeta, addCookEvents, loadProducts, resendFields } from './db.js';
import { parseCooklog } from './core/cooklog.js';
import { recipeUseOf, normCode } from './core/nutrition.js';
import { menuUseOf, unlinkedOf } from './core/menu.js';
import { planUseOf } from './core/plan.js';
import { AuthNeeded } from 'hospoda-core';

const NUM = (v) => (v === '' || v === null || v === undefined ? undefined : Number(String(v).replace(',', '.')));
const pick = (obj, keys) => Object.fromEntries(keys.map((k) => [k, obj[k] ?? '']));
const BOOL = (v) => v === true || String(v).toLowerCase() === 'true';

/** Рядок таблиці (усе текстом) → товар. */
export function parseProduct(r) {
  return {
    id: String(r.id),
    name: String(r.name ?? ''),
    icon: r.icon || 'cart',
    packType: r.packType || 'package',
    packSize: NUM(r.packSize) ?? 1,
    unit: r.unit || 'pcs',
    daysPerPack: NUM(r.daysPerPack),
    perWeek: NUM(r.perWeek),
    storage: r.storage || 'cupboard',
    shelfLifeDays: NUM(r.shelfLifeDays) ?? null,
    // ядро 1.10: для генератора меню — відкрита упаковка живе N днів; залишок можна заморозити
    openDays: NUM(r.openDays) || undefined,
    freezable: r.freezable === '' || r.freezable === undefined || r.freezable === null ? undefined : BOOL(r.freezable),
    archived: BOOL(r.archived),
    deleted: BOOL(r.deleted),
    updatedAt: String(r.updatedAt || ''),
    pantry: BOOL(r.pantry),
    outsideRecipes: BOOL(r.outsideRecipes), // купую й поза рецептами: лишається в списку, навіть коли страв немає в меню
    // етикетки (етап 3)
    barcode: String(r.barcode ?? '').split(/[,\s]+/).map(normCode).filter(Boolean).join(','),
    kcal100: NUM(r.kcal100),
    protein100: NUM(r.protein100),
    carbs100: NUM(r.carbs100),
    fat100: NUM(r.fat100),
    nutritionSource: r.nutritionSource ? String(r.nutritionSource) : undefined,
    gramsPerPiece: NUM(r.gramsPerPiece),
    // ядро 1.8: етикетка кожного штрихкоду й марка, куплена останньою
    codeLabels: r.codeLabels ? String(r.codeLabels) : '',
    codeNow: r.codeNow ? String(r.codeNow) : '',
    // ядро 1.8: «купую й одразу з'їдаю» — дні тижня ISO через кому
    buyDays: String(r.buyDays ?? '').split(/[,\s]+/).map(Number).filter((d) => d >= 1 && d <= 7).join(','),
    // ядро 1.9: відділ магазину; порожньо — за іконкою
    aisle: r.aisle ? String(r.aisle) : '',
    // назви для магазину (ядро 1.4.0)
    nameEn: r.nameEn ? String(r.nameEn) : undefined,
    nameEl: r.nameEl ? String(r.nameEl) : undefined,
  };
}

/** Рядок таблиці → подія. */
export function parseEvent(r) {
  return {
    id: String(r.id),
    date: String(r.date),
    productId: String(r.productId),
    type: String(r.type),
    value: r.value === '' || r.value === undefined ? null : String(r.value),
    createdAt: String(r.createdAt || ''),
    seq: NUM(r.seq) ?? 0,
  };
}

const REPAIR_KEY = 'repair-labels-1';
const LABEL_FIELDS = ['kcal100', 'protein100', 'carbs100', 'fat100', 'nutritionSource', 'gramsPerPiece', 'codeLabels', 'codeNow'];
const empty = (v) => v === undefined || v === null || v === '';

/** Товари, де тут етикетка є, а в таблиці її немає: їхні поля етикетки знову в чергу. Повертає кількість. */
export async function repairLabels(remote) {
  const byId = new Map(remote.map((p) => [p.id, p]));
  let n = 0;
  for (const p of await loadProducts()) {
    const r = byId.get(p.id);
    if (!r || p.deleted || empty(p.kcal100) || !empty(r.kcal100)) continue;
    const keys = LABEL_FIELDS.filter((k) => !empty(p[k]) && empty(r[k]));
    if (await resendFields(p.id, keys)) n++;
  }
  return n;
}

/** Локальна черга → черга ядра. Повторна передача безпечна: події не дублюються, товар перезаписується. */
export async function handOver(h) {
  const outbox = await readOutbox();
  for (const o of outbox) {
    if (o.kind === 'event') await h.append('events', { ...o.data, by: 'komora' });
    // Правка наявного товару — лише змінені поля (changed), щоб не стерти записане з іншого пристрою.
    // Новий товар і старі записи черги без changed — повністю.
    else if (o.kind === 'product') await h.upsert('products', o.changed ? pick(o.data, ['id', 'updatedAt', ...o.changed]) : o.data);
    // «Не було в магазині» / «Повернути»: лише статус запиту плану Печі. Решту рядка й updatedAt пише Піч,
    // а статус наявного рядка — тільки Комора: так позначка й перерахунок закупів у Печі не перезаписують одне одного.
    else if (o.kind === 'request') await h.patch('buyRequests', { id: o.data.id }, { status: o.data.status });
  }
  await clearOutbox(outbox.map((o) => o.seq));
  return outbox.length;
}

/**
 * Один цикл синхронізації. Повертає { pushed, pulledEvents, pulledProducts, pulledCooklog, eventsTotal }
 * або null, якщо таблицю ще не підключено. Без входу кидає AuthNeeded.
 */
export async function syncNow(h) {
  const st = await h.status();
  if (!st.sheetId) return null;
  if (!st.signedIn) throw new AuthNeeded();

  // 1. Відправити чергу.
  const pushed = await handOver(h);
  await h.sync();

  // 2. Забрати все з таблиці (злиття за id, тож повтор нічого не дублює).
  const res = await h.read(['products', 'events', 'cooklog', 'ingredients', 'recipes', 'mealPlan', 'buyRequests', 'freezer']);
  const events = (res.events || []).filter((r) => r.id).map(parseEvent);
  let products = (res.products || []).filter((r) => r.id).map(parseProduct);
  // Разово: етикетки, які є лише тут, а в таблиці порожні (їх стерла стара копія з іншого пристрою), —
  // відправити ще раз, щоб вони не зникли й тут і дійшли до інших пристроїв.
  if (!(await getMeta(REPAIR_KEY))) {
    const resent = await repairLabels(products);
    await setMeta(REPAIR_KEY, true);
    if (resent) {
      await handOver(h);
      await h.sync();
      products = ((await h.read(['products'])).products || []).filter((r) => r.id).map(parseProduct);
    }
  }
  const merged = await mergeRemote(events, products);

  // Скільки рецептів Печі використовують товар: «Етикетки» спершу показують ці товари.
  if (res.ingredients) await setMeta('recipeUse', recipeUseOf(res.ingredients));
  // Меню тижня: товари страв, що стоять на днях «Тижня» в Печі.
  if (res.ingredients && res.recipes) await setMeta('menuUse', menuUseOf(res.recipes, res.ingredients));
  // План тижня з генератора Печі: страви по днях і що докупити під них.
  if (res.ingredients && res.recipes) await setMeta('planUse', planUseOf(res.recipes, res.ingredients, res.mealPlan || [], res.buyRequests || []));
  // Морозилка (пише Піч): що з залишків заморожено — не псується, і Піч ставить його в план першим.
  if (res.freezer) await setMeta('freezer', res.freezer.filter((r) => r.id && r.productId && String(r.status || 'frozen') === 'frozen')
    .map((r) => ({ id: String(r.id), productId: String(r.productId), grams: Number(String(r.grams).replace(',', '.')) || 0, date: String(r.date || '').slice(0, 10) })));
  // Назви страв: історія товару показує «Приготовано: −150 г, Омлет».
  if (res.recipes) await setMeta('recipeNames', Object.fromEntries(res.recipes.filter((r) => r.id).map((r) => [String(r.id), String(r.name || '')])));
  // Продукти страв без пари в Коморі: «Нові товари» пропонують додати їх одним списком.
  if (res.ingredients) await setMeta('recipeUnlinked', unlinkedOf(res.ingredients));

  // Журнал готування Печі: швидкість споживання і «Немає вдома» → «закінчилось».
  const known = (await getMeta('cooklog')) || [];
  const seen = new Set(known.map((x) => x.id));
  const fresh = (res.cooklog || []).filter((r) => r.id && !seen.has(String(r.id))).map(parseCooklog);
  let cookEvents = 0;
  if (fresh.length) {
    await setMeta('cooklog', known.concat(fresh));
    cookEvents = await addCookEvents(fresh);
    if (cookEvents) { await handOver(h); await h.sync(); }
  }

  await setMeta('syncState', { lastSync: new Date().toISOString(), eventsTotal: events.length });
  return { pushed, pulledEvents: merged.addedEvents + cookEvents, pulledProducts: merged.changedProducts, pulledCooklog: fresh.length, eventsTotal: events.length };
}
