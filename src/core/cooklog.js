// Журнал готування з Книги рецептів (аркуш cooklog). Комора лише читає його:
// грами уточнюють швидкість споживання (залишок не списується), «Немає вдома» стає подією «закінчилось».

import { todayISO } from './dates.js';

/** Рядок таблиці → запис журналу. used: «productId=грами; …», missing: «productId,productId». */
export function parseCooklog(r) {
  const at = String(r.at || '');
  const d = new Date(at);
  return {
    id: String(r.id),
    date: Number.isNaN(d.getTime()) ? at.slice(0, 10) : todayISO(d),
    recipeId: String(r.recipeId || ''),
    missing: String(r.missing || '').split(',').map((x) => x.trim()).filter(Boolean),
    used: String(r.used || '').split(';').map((x) => x.trim()).filter(Boolean).map((x) => {
      const i = x.indexOf('=');
      return { productId: x.slice(0, i).trim(), grams: Number(x.slice(i + 1).replace(',', '.')) || 0 };
    }).filter((x) => x.productId && x.grams > 0),
  };
}

/** Грами → одиниці товару. Поштучне (pcs) — через вагу штуки (gramsPerPiece), без неї не рахуємо. */
const PER_GRAM = { g: 1, kg: 0.001, ml: 1, l: 0.001 };
const perGram = (p) => (p.unit === 'pcs' ? (p.gramsPerPiece > 0 ? 1 / p.gramsPerPiece : undefined) : PER_GRAM[p.unit]);

/**
 * Скільки товару йде на готування: { start, byProduct: Map<productId, [{ date, amount }]> }.
 * start — дата першого запису журналу (з неї рахується вікно спостереження).
 */
export function cookUsage(log = [], products = []) {
  const unit = new Map(products.map((p) => [p.id, perGram(p)]));
  const byProduct = new Map();
  let start = null;
  for (const e of log) {
    if (!start || e.date < start) start = e.date;
    for (const u of e.used) {
      const k = unit.get(u.productId);
      if (!k) continue;
      if (!byProduct.has(u.productId)) byProduct.set(u.productId, []);
      byProduct.get(u.productId).push({ date: e.date, amount: u.grams * k });
    }
  }
  return { start, byProduct };
}
