// Чому товар вважається зіпсованим: пояснення для історії товару. Чисті функції.

import { DEFROST_DAYS, NEVER } from 'hospoda-core/stock';
import { addDays } from './dates.js';

/**
 * Запис історії «зіпсувалось» (див. replay ядра) → причина:
 *   { why: 'opened', date, days, exact } — минув термін після відкриття (exact: false — відкрито не пізніше date, тож це оцінка);
 *   { why: 'thawed', date, days }        — розморожене date, далі живе days днів;
 *   { why: 'bought', date, days }        — минув термін від покупки date;
 *   { why: 'term' }                      — термін минув, а від якої покупки, з журналу вже не видно.
 */
export function spoilReason(e, p, history = []) {
  const last = addDays(e.date, -1); // останній придатний день
  const froze = history.some((x) => x.type === 'frozen' && x.date <= e.date);
  const thaw = addDays(last, 1 - DEFROST_DAYS);
  if (e.opened && p.openDays > 0 && addDays(e.opened, p.openDays - 1) === last) return { why: 'opened', date: e.opened, days: p.openDays, exact: e.exact !== false };
  if (p.shelfLifeDays > 0) {
    const date = addDays(last, -p.shelfLifeDays);
    if (history.some((x) => x.type === 'bought' && x.date === date)) return { why: 'bought', date, days: p.shelfLifeDays };
  }
  if (froze && history.some((x) => x.type === 'cooked' && x.date === thaw)) return { why: 'thawed', date: thaw, days: DEFROST_DAYS };
  return { why: 'term' };
}

/**
 * Упаковки товару для картки: { opened: [{ u, since, until, exact }], sealed: [{ u, packs, size, until }], unknown, unsure }.
 * Закриті з однаковим розміром і терміном — одним рядком. null — упаковки не ведуться або показати нічого.
 */
export function packRows(state) {
  const x = state?.packs;
  if (!x || !(x.opened.length || x.sealed.length || x.unknown > 0)) return null;
  const sealed = [];
  for (const l of x.sealed) {
    const until = l.until === NEVER ? null : l.until;
    const same = sealed.find((s) => s.size === l.size && s.until === until);
    if (same) { same.u += l.u; same.packs += 1; } else sealed.push({ u: l.u, packs: 1, size: l.size, until });
  }
  return { opened: x.opened, sealed, unknown: x.unknown, unsure: x.unsure };
}
