// Синхронізація з таблицею «Господа» через ядро (hospoda-core).
// Телефон — робоча копія. Спершу локальна черга змін переходить у чергу ядра й відправляється,
// потім забираємо з таблиці товари, події й журнал готування Печі.

import { assertWritable, readOutbox, clearOutbox, mergeRemote, getMeta, setMeta, addCookEvents, loadProducts, resendFields, loadAll, mergeShop, saveShopRow, savePlanUse } from './db.js';
import { parseCooklog } from './core/cooklog.js';
import { recipeUseOf, normCode } from './core/nutrition.js';
import { menuUseOf, unlinkedOf } from './core/menu.js';
import { planUseOf } from './core/plan.js';
import { AuthNeeded } from 'hospoda-core';
import { shopSettings, shopDayRow, SEED_AT } from 'hospoda-core/shopping';
import { shopRowsBehind } from './core/shop.js';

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

const LOCAL_KINDS = ['event', 'product', 'request', 'setting'];

// Контракт версій локальної черги Комори (PK-04). Поле v — формат запису:
//  - немає v (усі записи до 0.31.0) або v = 1 — поточний формат, передається як раніше;
//  - будь-яке інше значення — формат новішої Комори: запис і все після нього чекають оновлення
//    ('newer-format'), не перетворюються на поточний формат і не видаляються.
// Ця версія сама пише записи без v (як 0.30.x), щоб їх розуміли й старіші встановлені Комори.
export const LOCAL_FORMAT = 1;
const formatOf = (o) => (o.v === undefined || o.v === null || o.v === '' ? 1 : Number(o.v));
const blank = (v) => String(v ?? '').trim() === '';

/**
 * Чому запис локальної черги не можна передати ядру: '' — можна.
 * 'newer-format' — запис іншого формату (див. контракт вище); 'unknown-kind' — невідомий вид запису;
 * 'bad-shape' — запис без даних або без id; 'empty-where' — позначка запиту без id
 * (умова з порожнім значенням збіглася б з кожним незаповненим рядком таблиці).
 */
export function localHold(o) {
  if (formatOf(o || {}) !== LOCAL_FORMAT) return 'newer-format';
  if (!LOCAL_KINDS.includes(o?.kind)) return 'unknown-kind';
  if (!o.data || typeof o.data !== 'object') return 'bad-shape';
  if (o.kind === 'request') return blank(o.data.id) ? 'empty-where' : '';
  return blank(o.data.id) ? 'bad-shape' : '';
}

/**
 * Локальна черга: що передати ядру зараз і що чекає. Як і в ядрі (PK-04), передаємо лише безперервний
 * початок черги до першого запису, який передати не можна: пізніші зміни можуть від нього залежати
 * (новий товар → події з ним). Те, що чекає, лишається в черзі без змін.
 */
export function planLocal(outbox) {
  const sorted = [...outbox].sort((a, b) => a.seq - b.seq);
  const i = sorted.findIndex((o) => localHold(o));
  if (i < 0) return { ready: sorted, held: [], reason: '' };
  return { ready: sorted.slice(0, i), held: sorted.slice(i), reason: localHold(sorted[i]) };
}

/** Скільки змін локальної черги чекають і чому (без мережі). */
export async function localQueueState() {
  const { held, reason } = planLocal(await readOutbox());
  return { held: held.length, heldReason: reason };
}

/**
 * Локальна черга → черга ядра. Повторна передача безпечна: події не дублюються, товар перезаписується.
 * Видаляє з локальної черги лише передані записи: те, що чекає, і те, що додалося під час передачі, лишається.
 * Повертає { handed, held, heldReason }.
 */
export async function handOver(h) {
  // Якщо прибрати передане з локальної черги не вдасться (база лише для читання), ядру нічого не передаємо:
  // інакше наступна спроба додала б ті самі зміни до черги ядра ще раз.
  await assertWritable();
  const { ready, held, reason } = planLocal(await readOutbox());
  const done = [];
  try {
    for (const o of ready) {
      if (o.kind === 'event') await h.append('events', { ...o.data, by: 'komora' });
      // Правка наявного товару — лише змінені поля (changed), щоб не стерти записане з іншого пристрою.
      // Новий товар і старі записи черги без changed — повністю.
      else if (o.kind === 'product') await h.upsert('products', o.changed ? pick(o.data, ['id', 'updatedAt', ...o.changed]) : o.data, { base: o.changed ? o.base : undefined });
      // «Не було в магазині» / «Повернути»: лише статус запиту плану Печі. Решту рядка й updatedAt пише Піч,
      // а статус наявного рядка — тільки Комора: так позначка й перерахунок закупів у Печі не перезаписують одне одного.
      // Давня позначка (телефон був без зв'язку) не повертає запит, який Піч відтоді скасувала (FAM-056).
      else if (o.kind === 'request') await h.patch('buyRequests', { id: o.data.id }, { status: o.data.status }, ...(o.base ? [{ base: o.base, at: o.data.updatedAt }] : []));
      // Дата закупів: у черзі ядра перемагає пізніша зміна (updatedAt), хоч який пристрій відправить її останнім.
      else if (o.kind === 'setting') await h.upsert('settings', o.data);
      done.push(o.seq);
    }
  } finally {
    // Передане вже в черзі ядра: прибираємо лише його, навіть якщо посередині сталася помилка.
    await clearOutbox(done);
  }
  return { handed: done.length, held: held.length, heldReason: reason };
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
  const pushed = (await handOver(h)).handed;
  await h.sync();

  // 2. Забрати все з таблиці (злиття за id, тож повтор нічого не дублює).
  const res = await h.read(['products', 'events', 'cooklog', 'ingredients', 'recipes', 'mealPlan', 'buyRequests', 'freezer', 'settings']);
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

  // Спільна дата закупів. Звичного дня в таблиці ще немає — записуємо той, що на цьому телефоні. Спершу читаємо,
  // а час запису найстаріший (SEED_AT), тож дня, обраного на іншому пристрої, він не перекриє.
  const shopRows = await mergeShop(res.settings || []);
  const shop = shopSettings(shopRows);
  // Два пристрої записали дату в ту саму мить, і в таблиці лишилася давніша: відправляємо пізнішу ще раз,
  // інакше Комора й Піч рахували б закупи на різні дні.
  const behind = shopRowsBehind(shopRows, res.settings || []);
  if (behind.length && !(await localQueueState()).held) {
    for (const row of behind) await saveShopRow(row);
    await handOver(h);
    await h.sync();
  }
  // «Складати меню автоматично» (перемикач у Печі): Список каже, чи чекати на меню, чи складати його на планшеті.
  if (res.settings) await setMeta('autoMenu', String(res.settings.find((r) => String(r.id) === 'generatorMode')?.value ?? '') === 'auto');
  if (!shop.known && !(await localQueueState()).held) {
    await saveShopRow(shopDayRow((await loadAll()).settings.shoppingDay, SEED_AT));
    await handOver(h);
    await h.sync();
  }

  // Скільки рецептів Печі використовують товар: «Етикетки» спершу показують ці товари.
  if (res.ingredients) await setMeta('recipeUse', recipeUseOf(res.ingredients));
  // Меню тижня: товари страв, що стоять на днях «Тижня» в Печі.
  if (res.ingredients && res.recipes) await setMeta('menuUse', menuUseOf(res.recipes, res.ingredients));
  // План тижня з генератора Печі: страви по днях і що докупити під них.
  if (res.ingredients && res.recipes) await savePlanUse(planUseOf(res.recipes, res.ingredients, res.mealPlan || [], res.buyRequests || []));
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
    // Спершу події (повтор їх не дублює), потім журнал: якщо застосунок закриють посередині, події створить наступний раз.
    cookEvents = await addCookEvents(fresh);
    await setMeta('cooklog', known.concat(fresh));
    if (cookEvents) { await handOver(h); await h.sync(); }
  }

  await setMeta('syncState', { lastSync: new Date().toISOString(), eventsTotal: events.length });
  // Зміни, які чекають (оновлення застосунку чи виправлення): локальні Комори й у черзі ядра. Без мережі.
  const [local, core] = await Promise.all([localQueueState(), h.status()]);
  const held = local.held + (core.held || 0);
  const heldReason = local.heldReason || core.heldReason || '';
  return { pushed, held, heldReason, pulledEvents: merged.addedEvents + cookEvents, pulledProducts: merged.changedProducts, pulledCooklog: fresh.length, eventsTotal: events.length };
}
