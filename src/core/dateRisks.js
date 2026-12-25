// Страви плану, до яких не доживе куплене в день закупів (наприклад, їх перенесли раніше). Чисті функції.

import { replay, perGram } from 'hospoda-core/stock';
import { addDays } from './dates.js';
import { cookOf, isEatNow } from './model.js';

/**
 * dishes — страви плану (weekPlanUse), trip — закупи на цей тиждень, next — наступні, usage — cookUsage.
 * usual — звичний день: якщо закупи перенесли пізніше, страви між ними мають обійтися тим, що вдома.
 * → [{ date, recipeId, products: [{ id, name, until }] }]: until — останній придатний день купленого trip;
 * null — готувати до закупів, а вдома цього не вистачить.
 * Страва після наступних закупів і товар, який можна заморозити чи купити в день страви, — не ризик.
 * Запас удома, що доживе до страви, рахує ядро. Нічого не змінює: лише пояснює.
 */
export function dateRisks({ dishes, products, events, usage = null, trip, next, usual = trip }) {
  const byDish = new Map();
  for (const p of products) {
    if (p.archived || isEatNow(p)) continue;
    const fades = p.shelfLifeDays > 0 && p.storage !== 'freezer' && !p.freezable;
    const uses = (dishes || []).map((d, i) => ({ i, date: d.date, recipeId: d.recipeId, grams: d.uses[p.id] || 0 })).filter((u) => u.grams > 0);
    const until = fades ? addDays(trip, p.shelfLifeDays) : null;
    const late = (u) => fades && u.date > until && u.date <= next; // куплене вже не придатне
    const early = (u) => u.date > usual && u.date <= trip;         // ще не куплене
    if (!uses.some((u) => late(u) || early(u))) continue;
    const k = perGram(p);
    const cook = cookOf(usage, p.id);
    const items = [...(cook?.items || [])];
    // Уявна покупка в день закупів, більша за потребу всіх страв: чого бракує й після неї, те не доживе.
    const enough = k ? Math.ceil(uses.reduce((a, u) => a + u.grams, 0) * k / p.packSize) + uses.length : 0;
    const evs = events.concat({ id: 'risk-buy', productId: p.id, date: trip, type: 'bought', value: String(enough), seq: Number.MAX_SAFE_INTEGER });
    for (const u of uses) {
      const amount = u.grams * (k || 0);
      if (late(u) || early(u)) {
        const have = k ? replay(p, early(u) ? events : evs, u.date, { start: cook?.start ?? u.date, items }, 'recipe', { packs: true }).stock ?? 0 : 0;
        if (!k || have < amount - 0.5 * k) {
          if (!byDish.has(u.i)) byDish.set(u.i, { date: u.date, recipeId: u.recipeId, products: [] });
          byDish.get(u.i).products.push({ id: p.id, name: p.name, until: early(u) ? null : until });
        }
      }
      items.push({ date: u.date, amount, recipeId: u.recipeId });
    }
  }
  return [...byDish.entries()].sort((a, b) => a[0] - b[0]).map(([, x]) => x);
}
