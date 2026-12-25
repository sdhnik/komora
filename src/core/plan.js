// План тижня з Печі (вкладки mealPlan і buyRequests): що купити під страви підтвердженого тижня.
// Піч пише buyRequests — скільки товару докупити до того, що вдома (одиниці Комори, без округлення).
// Комора округлює до цілих упаковок і радить марку, чия упаковка підходить найкраще. Чисті функції.

import { dishUses } from 'hospoda-core/portions';
import { addDays, isoWeekday } from './dates.js';
import { shopTrip } from './shop.js';
import { labelMap } from './nutrition.js';

const str = (v) => (v === null || v === undefined ? '' : String(v).trim());
const bool = (v) => ['true', '1', 'так'].includes(str(v).toLowerCase());
const num = (v) => { const n = Number(str(v).replace(',', '.')); return Number.isFinite(n) ? n : 0; };

/** Один рядок на id, пізніший за updatedAt: тиждень, записаний двічі (планшет і автоменю водночас), не подвоює закупів. */
const lastById = (list) => [...list.reduce((m, r) => (str(m.get(str(r.id))?.updatedAt) > str(r.updatedAt) ? m : m.set(str(r.id) || r, r)), new Map()).values()];

const requestOf = (r) => ({ id: str(r.id), productId: str(r.productId), qty: num(r.qty), need: str(r.need) === '' ? null : num(r.need), forWeek: str(r.forWeek), createdAt: str(r.createdAt) });

/** Рядки таблиці → компактний знімок для meta 'planUse'. */
export function planUseOf(recipes = [], ingredients = [], plan = [], buys = []) {
  const mealPlan = lastById(plan); const buyRequests = lastById(buys);
  const active = new Set(recipes.filter((r) => str(r.id) && (str(r.active) === '' || bool(r.active))).map((r) => str(r.id)));
  const byRecipe = {};
  const rows = {};
  const inRecipes = new Set();
  for (const row of ingredients) {
    const pid = str(row.productId); const rid = str(row.recipeId);
    if (!pid || pid === 'none' || !active.has(rid)) continue;
    inRecipes.add(pid);
    if (bool(row.optional)) continue;
    (byRecipe[rid] ||= []).includes(pid) || byRecipe[rid].push(pid);
    // Поля, з яких ядро рахує грами страви (hospoda-core/portions).
    (rows[rid] ||= []).push(Object.fromEntries(['productId', 'name', 'qty', 'grams', 'note', 'role', 'scalable'].map((k) => [k, str(row[k])]).filter(([, v]) => v)));
  }
  return {
    byRecipe, inRecipes: [...inRecipes],
    rows, // інгредієнти страв у масштабі рецепта, без «за бажанням»
    plan: mealPlan.filter((r) => str(r.date) && str(r.recipeId) && str(r.status) !== 'dropped').map((r) => ({ date: str(r.date), recipeId: str(r.recipeId), portion: num(r.portion) > 0 ? num(r.portion) : 1 })),
    // тижні, для яких Піч уже порахувала закупи (будь-який статус): лише тоді Список купує під план
    requestWeeks: [...new Set(buyRequests.map((r) => str(r.forWeek)).filter(Boolean))],
    // qty 0 — Піч порахувала, що вдома вистачає (reason stock): Список такий товар не купує
    requests: buyRequests.filter((r) => str(r.productId) && str(r.status || 'open') === 'open').map(requestOf),
    // «Не було в магазині» (крок 5): Піч перебудує страви без цих товарів
    missing: buyRequests.filter((r) => str(r.productId) && str(r.status) === 'missing')
      .map(requestOf),
  };
}

/** Понеділок тижня, на який купуємо в день закупів trip (неділя → завтра; понеділок — той самий). */
export const shopWeekOf = (trip) => (isoWeekday(trip) === 1 ? trip : addDays(trip, 8 - isoWeekday(trip)));

/** Як часто (хвилин) відкрита Комора перевіряє, чи з'явилося меню, коли закупи вже сьогодні. */
export const WAIT_SYNC_MIN = 5;

/**
 * Меню на тиждень закупів ще не складено: { week, state } або null (меню є або Комора без Печі).
 * state: 'today' — закупи сьогодні, меню от-от складеться саме; 'auto' — складеться саме до закупів;
 * 'manual' — автоматичне складання в Печі вимкнено.
 */
export function menuWait({ planUse, settings, shop, events, products, autoMenu }, today) {
  if (!planUse) return null;
  const { trip } = shopTrip(today, { ...settings, shop });
  if (weekPlanUse(planUse, today, trip, events, products)) return null;
  return { week: shopWeekOf(trip), state: !autoMenu ? 'manual' : trip === today ? 'today' : 'auto' };
}

/**
 * План на закупи: { menu, requests, counted, dishes } або null — тоді Список працює як раніше (звичні дні й споживання).
 * Беремо лише тиждень, на який купуємо в найближчий день закупів, і лише якщо для нього підтверджено план
 * і Піч порахувала закупи (buyRequests). План, збережений до Печі 0.10, закупів не має — його пропускаємо.
 * menu — як menuUseOf (inRecipes, inMenu, dishesWithDay); requests — Map productId → { qty, need, since, ids }.
 * products — товари Комори: вага штуки й іконка для розрахунку порцій.
 * dishes — страви плану від сьогодні до кінця тижня закупів: [{ date, recipeId, uses }] (див. dishesOf).
 * Запит, після якого товар уже купили (подія bought з дати запиту), не рахується.
 */
export function weekPlanUse(planUse, today, trip, events = [], products = []) {
  if (!planUse?.plan?.length) return null;
  const week = shopWeekOf(trip);
  if (!(planUse.requestWeeks || []).includes(week)) return null;
  const end = addDays(week, 6);
  const planned = planUse.plan.filter((x) => x.date >= week && x.date <= end);
  if (!planned.length) return null;
  const inMenu = new Set();
  for (const x of planned) for (const pid of planUse.byRecipe[x.recipeId] || []) inMenu.add(pid);
  const weeks = new Set([week]);
  // Остання покупка: час запису (createdAt), а без нього — день. Покупка до запиту його не виконує,
  // навіть того самого дня (ревю 10 грудня: після перебудови в неділю новий запит не ховається).
  // Скасована покупка («Куплено» → «Скасувати») запит не виконує: товар повертається у Список.
  const undone = new Set(events.filter((e) => e.type === 'undone').map((e) => str(e.value)));
  const lastBuy = new Map();
  for (const e of events) {
    if (e.type !== 'bought' || undone.has(str(e.id))) continue;
    const at = e.createdAt || `${e.date}T23:59:59.999Z`;
    if (!lastBuy.has(e.productId) || lastBuy.get(e.productId) < at) lastBuy.set(e.productId, at);
  }
  const requests = new Map();
  // Товари, які Піч порахувала для цього тижня (будь-який рядок, і «не було»): решту товарів страв
  // плану Список купує за звичним споживанням.
  const counted = new Set([...(planUse.requests || []), ...(planUse.missing || [])].filter((r) => weeks.has(r.forWeek)).map((r) => r.productId));
  for (const r of planUse.requests || []) {
    if (!weeks.has(r.forWeek)) continue;
    const since = r.createdAt.slice(0, 10);
    // qty 0 — Піч порахувала, що вдома вистачає: лишається в requests (довге зберігання Комора ще звірить
    // зі своїм живим запасом), покупкою не «виконується».
    if (r.qty > 0 && r.createdAt && lastBuy.get(r.productId) >= r.createdAt) continue;
    const cur = requests.get(r.productId);
    const need = r.need === null || r.need === undefined ? null : (cur ? (cur.need ?? 0) : 0) + r.need;
    requests.set(r.productId, { qty: (cur?.qty || 0) + r.qty, need, since, ids: [...(cur?.ids || []), r.id || `${r.forWeek}/${r.productId}`] });
  }
  return { menu: { inRecipes: planUse.inRecipes, inMenu: [...inMenu], dishesWithDay: planned.length }, requests, counted, dishes: dishesOf(planUse, today, end, products) };
}

/**
 * Страви плану від from до to: uses — точні грами товарів за порцією страви. Рахує ядро, те саме, що й Піч.
 * Лише майбутні страви: приготоване списується з журналу Печі (cooklog) тими грамами, які в ньому записано.
 * null — знімок плану без інгредієнтів (до Комори 0.36): до наступної синхронізації.
 */
function dishesOf(planUse, from, to, products) {
  if (!planUse.rows) return null;
  const byId = new Map(products.map((p) => [p.id, p]));
  return planUse.plan.filter((x) => x.date >= from && x.date <= to).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map((x) => ({ date: x.date, recipeId: x.recipeId, uses: Object.fromEntries(dishUses(planUse.rows[x.recipeId], x.portion || 1, byId)) }));
}

/** Розміри упаковок товару: звичайна й з етикеток марок → [{ size, name, code }]. */
export function packOptions(p) {
  const options = [{ size: p.packSize, name: null, code: null }];
  for (const [code, l] of Object.entries(labelMap(p))) {
    const size = num(l.packSize);
    if (size > 0 && !options.some((o) => o.size === size)) options.push({ size, name: str(l.name) || null, code });
  }
  return options;
}

/**
 * Марка з упаковкою, що найкраще підходить під кількість need (одиниці товару): найменший залишок,
 * при рівності — менше упаковок. → { size, packs, name, code } (name/code — null для звичайної упаковки).
 * packsOf(size) — скільки упаковок такого розміру треба; типово — need, поділене на розмір.
 */
export function bestPack(p, need, packsOf = (size) => Math.max(1, Math.ceil(need / size - 1e-9))) {
  let best = null;
  for (const o of packOptions(p)) {
    const packs = packsOf(o.size);
    const left = packs * o.size - need;
    if (!best || left < best.left - 1e-9 || (Math.abs(left - best.left) < 1e-9 && packs < best.packs)) best = { ...o, packs, left };
  }
  return { size: best.size, packs: best.packs, name: best.name, code: best.code };
}

/** Позначити запити плану (id рядків buyRequests) у знімку planUse: «missing» — не було в магазині, «open» — повернути. */
export function markRequests(planUse, ids, status) {
  if (!planUse) return planUse;
  const set = new Set(ids);
  const all = [...(planUse.requests || []).map((r) => ({ ...r, status: 'open' })), ...(planUse.missing || []).map((r) => ({ ...r, status: 'missing' }))];
  const next = all.map((r) => (set.has(r.id) ? { ...r, status } : r));
  const strip = ({ status: _, ...r }) => r;
  return {
    ...planUse,
    requests: next.filter((r) => r.status === 'open').map(strip),
    missing: next.filter((r) => r.status === 'missing').map(strip),
  };
}
