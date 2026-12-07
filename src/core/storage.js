// Зберігання за іконкою: скільки днів продукт живе після покупки (shelf), скільки — відкрита
// упаковка (open), і чи можна заморозити залишок (freeze). Потрібно генератору меню в Печі:
// швидкопсувне купується рівно на тиждень, а страви стають на дні, поки продукт ще свіжий.
// Порожнє (undefined) — не знаємо, лишається як є. Чисті функції.

import { STORAGE_SHELF } from './constants.js';

// Консерви, що бувають і сухими (квасоля, нут): відкрита упаковка рахується лише для банки.
const JAR_ONLY = new Set(['beans', 'chickpeas', 'corn', 'lentils']);

export const STORAGE_BY_ICON = {
  // риба й морепродукти
  fish: { shelf: 2, freeze: true }, white_fish: { shelf: 2, freeze: true }, salmon: { shelf: 2, freeze: true },
  mackerel: { shelf: 2, freeze: true }, shrimp: { shelf: 2, freeze: true },
  canned_tuna: { open: 2 },
  // м'ясо
  minced_meat: { shelf: 2, freeze: true }, poultry_mince: { shelf: 2, freeze: true }, chicken_liver: { shelf: 2, freeze: true },
  chicken: { shelf: 3, freeze: true }, poultry: { shelf: 3, freeze: true }, turkey: { shelf: 3, freeze: true },
  meat: { shelf: 4, freeze: true }, beef: { shelf: 4, freeze: true }, pork: { shelf: 4, freeze: true },
  bacon: { shelf: 7, open: 5, freeze: true }, sausage: { shelf: 10, open: 5, freeze: true },
  // молочне
  yogurt: { shelf: 7, open: 4 }, kefir: { shelf: 7, open: 4 }, milk: { shelf: 7, open: 4 },
  sour_cream: { shelf: 7, open: 5 }, cottage_cheese: { shelf: 5, open: 3 },
  cheese: { shelf: 14 }, feta: { shelf: 14, open: 5 }, halloumi: { shelf: 30, open: 5 },
  butter: { shelf: 30 }, egg: { shelf: 21 },
  // хліб
  bread: { shelf: 4, freeze: true }, baguette: { shelf: 2, freeze: true }, croissant: { shelf: 2, freeze: true },
  flatbread: { shelf: 7, freeze: true },
  // зелень, овочі, фрукти
  herbs: { shelf: 4 }, lettuce: { shelf: 4 }, spinach: { shelf: 4 }, mushroom: { shelf: 4 }, avocado: { shelf: 4 },
  eggplant: { shelf: 5 }, broccoli: { shelf: 5 }, zucchini: { shelf: 7 }, pepper: { shelf: 7 }, tomato: { shelf: 7 },
  cucumber: { shelf: 7 },
  strawberry: { shelf: 3 }, cherries: { shelf: 4 }, mixed_berries: { shelf: 4 }, blueberries: { shelf: 5 },
  peach: { shelf: 4 }, banana: { shelf: 5 }, mango: { shelf: 5 }, grapes: { shelf: 7 },
  // банки й пачки: закриті живуть довго, відкриті — кілька днів
  coconut_milk: { open: 3 }, passata: { open: 4 }, canned_food: { open: 3 }, olive: { open: 14 },
  beans: { open: 3 }, chickpeas: { open: 3 }, corn: { open: 3 }, lentils: { open: 3 },
};

/** Типові { shelf, open, freeze } для товару; у морозилці термін не уточнюємо. */
export function storageDefaults(p) {
  const t = STORAGE_BY_ICON[p.icon];
  if (!t) return {};
  const out = {};
  if (t.shelf && p.storage !== 'freezer') out.shelf = t.shelf;
  if (t.open && (!JAR_ONLY.has(p.icon) || p.packType === 'jar')) out.open = t.open;
  if (t.freeze) out.freeze = true;
  return out;
}

/**
 * Одноразове уточнення наявного товару: термін, якщо він порожній або дорівнює типовому для
 * місця зберігання (холодильник 7); відкрита упаковка й заморожування — лише якщо порожні.
 * null — міняти нічого.
 */
export function storagePatch(p) {
  const t = storageDefaults(p);
  const patch = {};
  const plain = p.shelfLifeDays === null || p.shelfLifeDays === undefined || p.shelfLifeDays === STORAGE_SHELF[p.storage];
  if (t.shelf && plain && p.shelfLifeDays !== t.shelf) patch.shelfLifeDays = t.shelf;
  if (t.open && !p.openDays) patch.openDays = t.open;
  if (t.freeze && p.freezable === undefined) patch.freezable = true;
  return Object.keys(patch).length ? patch : null;
}
