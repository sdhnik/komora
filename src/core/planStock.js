// Скільки докупити під план тижня, коли частина запасу не доживе до своєї страви. Рахує ядро (replay):
// страви плану стають майбутнім готуванням, а запас перед кожною показує, чи вистачає свіжого. Чисті функції.

import { replay, perGram } from 'hospoda-core/stock';
import { bestPack } from './plan.js';

const EPS = 1e-6;
const ROUND = 0.0051; // Піч до 0.25 округлює потребу до сотих

/**
 * Страви плану, що беруть товар: [{ date, recipeId, amount }] в одиницях товару, за датою.
 * До початку тижня week (недільні, коли закупи в суботу) — як у рецепті: їхню потребу Піч рахувала для
 * попереднього тижня, тож у need її немає. У тижні week разом рівно need — потреба, яку порахувала Піч:
 * стара Піч округлювала порції інакше, і тоді її потреба ділиться між стравами пропорційно.
 * cooked — уже приготоване (записи журналу товару): сьогоднішня страва з нього вдруге не рахується.
 */
export function usesOf(p, dishes, { week, need, today, cooked = [] }) {
  const k = perGram(p);
  if (!k) return null;
  const done = new Set((cooked || []).filter((c) => !c.freeze && c.date === today).map((c) => c.recipeId));
  const rows = dishes.filter((d) => !(d.date === today && done.has(d.recipeId)))
    .map((d) => ({ date: d.date, recipeId: d.recipeId, amount: (d.uses[p.id] || 0) * k }));
  const before = rows.filter((x) => x.date < week && x.amount > 0);
  const own = rows.filter((x) => x.date >= week && x.amount > 0);
  const sum = own.reduce((a, x) => a + x.amount, 0);
  if (sum > 0) {
    const f = Math.abs(sum - need) <= ROUND ? 1 : need / sum;
    return before.concat(own.map((x) => ({ ...x, amount: x.amount * f })));
  }
  return need > 0 ? null : before; // потреба є, а страв з нею не видно: знімок плану старіший за запит
}

/**
 * Скільки свіжого товару бракує стравам, одиниць. Те, чого бракує до дня закупів buyDate, не рахується:
 * купити його вже не встигнемо. bought — що купити в день закупів (значення події bought), або null.
 */
export function lackOf({ product, events, uses, cook, buyDate, bought = null }) {
  const evs = bought ? events.concat({ id: 'plan-buy', productId: product.id, date: buyDate, type: 'bought', value: bought, seq: Number.MAX_SAFE_INTEGER }) : events;
  const items = [...(cook?.items || [])];
  let lack = 0;
  for (const u of uses) {
    const have = replay(product, evs, u.date, { start: cook?.start ?? u.date, items }, 'recipe', { packs: true }).stock ?? 0;
    if (u.date >= buyDate) lack += Math.max(0, u.amount - have);
    items.push({ date: u.date, amount: u.amount, recipeId: u.recipeId });
  }
  return lack > EPS ? lack : 0;
}

/**
 * Упаковки, з якими вистачить на всі страви, хоч відкрита й живе недовго: → { pack, sizes: { розмір: кількість } }.
 * need — скільки бракує без покупки (lackOf). Якщо не вистачає й по упаковці на страву — рахується за кількістю.
 */
export function packsFor(x, need) {
  const sizes = {};
  const packsOf = (size) => {
    const least = Math.max(1, Math.ceil(need / size - EPS));
    for (let n = least; n <= least + x.uses.length; n++) if (lackOf({ ...x, bought: `${n}@${size}` }) === 0) return (sizes[size] = n);
    return (sizes[size] = least);
  };
  return { pack: bestPack(x.product, need, packsOf), sizes };
}
