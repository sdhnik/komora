// План тижня з Печі: меню й закупи під buyRequests.
import { describe, it, expect } from 'vitest';
import { planUseOf, weekPlanUse, shopWeekOf, bestPack, markRequests } from '../src/core/plan.js';
import { buildWeek } from '../src/core/model.js';
import { DEFAULT_SETTINGS } from '../src/core/constants.js';

const recipes = [{ id: 'feta-salad' }, { id: 'oat' }];
const ingredients = [
  { recipeId: 'feta-salad', productId: 'feta' }, { recipeId: 'feta-salad', productId: 'oil', optional: 'true' },
  { recipeId: 'oat', productId: 'oats' },
];
const mealPlan = [{ id: '2026-12-14/lunchbox', date: '2026-12-14', slot: 'lunchbox', recipeId: 'feta-salad', status: 'planned' }];
const buyRequests = [
  { id: '2026-12-14/feta', productId: 'feta', qty: '300', forWeek: '2026-12-14', status: 'open', createdAt: '2026-12-12T10:00:00Z' },
  { id: '2026-12-14/x', productId: 'x', qty: '1', forWeek: '2026-12-14', status: 'dropped', createdAt: '2026-12-12T10:00:00Z' },
];

describe('план тижня в Коморі', () => {
  it('тиждень закупів', () => {
    expect(shopWeekOf('2026-12-13')).toBe('2026-12-14'); // неділя
    expect(shopWeekOf('2026-12-12')).toBe('2026-12-14'); // субота
    expect(shopWeekOf('2026-12-14')).toBe('2026-12-14'); // понеділок
  });
  it('меню й запити на тиждень закупів; dropped і куплене не рахуються', () => {
    const use = planUseOf(recipes, ingredients, mealPlan, buyRequests);
    const w = weekPlanUse(use, '2026-12-12', '2026-12-13');
    expect(w.menu.inMenu).toEqual(['feta']);
    expect([...w.requests.keys()]).toEqual(['feta']);
    expect(weekPlanUse(use, '2026-12-12', '2026-12-13', [{ type: 'bought', productId: 'feta', date: '2026-12-13' }]).requests.size).toBe(0);
    expect(weekPlanUse(use, '2026-12-21', '2026-12-27')).toBeNull(); // плану на ці дні немає
  });
  it('скасована покупка («Куплено» → «Скасувати») повертає запит у Список', () => {
    const use = planUseOf(recipes, ingredients, mealPlan, buyRequests);
    const bought = { id: 'b1', type: 'bought', productId: 'feta', date: '2026-12-13' };
    expect(weekPlanUse(use, '2026-12-12', '2026-12-13', [bought]).requests.size).toBe(0);
    const undone = { id: 'u1', type: 'undone', productId: 'feta', date: '2026-12-13', value: 'b1' };
    expect([...weekPlanUse(use, '2026-12-12', '2026-12-13', [bought, undone]).requests.keys()]).toEqual(['feta']);
  });
  it('план без закупів (збережений до Печі 0.10) і план поточного тижня — Список як раніше', () => {
    expect(weekPlanUse(planUseOf(recipes, ingredients, mealPlan, []), '2026-12-12', '2026-12-13')).toBeNull();
    const now = [{ id: '2026-12-08/lunchbox', date: '2026-12-08', slot: 'lunchbox', recipeId: 'feta-salad' }];
    const req = [{ id: '2026-12-07/feta', productId: 'feta', qty: '100', forWeek: '2026-12-07', status: 'open', createdAt: '2026-12-07T10:00:00Z' }];
    expect(weekPlanUse(planUseOf(recipes, ingredients, now, req), '2026-12-08', '2026-12-13')).toBeNull();
  });
  it('олія: запас уточнили «вистачить надовго» — під план не купуємо, хоч Піч і просила', () => {
    const products = [{ id: 'oil', name: 'Олія', packType: 'bottle', packSize: 1, unit: 'l', daysPerPack: 30, storage: 'cupboard' }];
    const ing = [{ recipeId: 'feta-salad', productId: 'oil' }];
    const req = [{ id: '2026-12-14/oil', productId: 'oil', qty: '1', need: '0.1', forWeek: '2026-12-14', status: 'open', createdAt: '2026-12-08T10:00:00Z' }];
    const w = weekPlanUse(planUseOf(recipes, ing, mealPlan, req), '2026-12-08', '2026-12-13');
    const events = [
      { id: 'a', date: '2026-11-01', productId: 'oil', type: 'added' },
      { id: 'c', date: '2026-12-08', productId: 'oil', type: 'checked', value: 'more' },
    ];
    const week = buildWeek(products, events, DEFAULT_SETTINGS, '2026-12-08', null, w.menu, w.requests);
    expect(week.list.some((x) => x.product.id === 'oil')).toBe(false);
    // без уточнення (запас невідомий) — купуємо під план
    const unknown = buildWeek(products, events.slice(0, 1), DEFAULT_SETTINGS, '2026-12-08', null, w.menu, w.requests);
    expect(unknown.list.find((x) => x.product.id === 'oil')).toMatchObject({ packs: 1 });
  });
  it('«не було в магазині»: запит іде з Списку в missing, «Повернути» — назад', () => {
    const use = planUseOf(recipes, ingredients, mealPlan, buyRequests);
    const plan = weekPlanUse(use, '2026-12-10', '2026-12-13', []);
    expect(plan.requests.get('feta').ids).toEqual(['2026-12-14/feta']);
    const gone = markRequests(use, ['2026-12-14/feta'], 'missing');
    expect(gone.requests).toEqual([]);
    expect(gone.missing).toEqual([{ id: '2026-12-14/feta', productId: 'feta', forWeek: '2026-12-14', qty: 300, need: null, createdAt: '2026-12-12T10:00:00Z' }]);
    expect(weekPlanUse(gone, '2026-12-10', '2026-12-13', []).requests.size).toBe(0);
    const back = markRequests(gone, ['2026-12-14/feta'], 'open');
    expect(back.requests.map((r) => r.productId)).toEqual(['feta']);
    expect(back.missing).toEqual([]);
    // рядок, що вже прийшов із таблиці як missing
    const fromSheet = planUseOf(recipes, ingredients, mealPlan, [{ ...buyRequests[0], status: 'missing' }]);
    expect(fromSheet.missing.map((r) => [r.id, r.qty])).toEqual([['2026-12-14/feta', 300]]);
    expect(markRequests(fromSheet, ['2026-12-14/feta'], 'open').requests.length).toBe(1);
  });

  it('марка з упаковкою під потребу', () => {
    const p = { packSize: 200, codeLabels: JSON.stringify({ 111: { name: 'Велика', packSize: 400 } }), barcode: '111,222', codeNow: '222' };
    expect(bestPack(p, 300)).toMatchObject({ size: 400, packs: 1, name: 'Велика' });
    expect(bestPack(p, 150)).toMatchObject({ size: 200, packs: 1, name: null });
  });
  it('Список: товар лише для страв — під план, решта страв із запасом — не купуємо', () => {
    const products = [
      { id: 'feta', name: 'Фета', packType: 'pack', packSize: 200, unit: 'g', daysPerPack: 7, storage: 'fridge' },
      { id: 'oats', name: 'Вівсянка', packType: 'pack', packSize: 500, unit: 'g', daysPerPack: 7, storage: 'cupboard' },
      { id: 'coffee', name: 'Кава', packType: 'pack', packSize: 250, unit: 'g', daysPerPack: 7, storage: 'cupboard' },
    ];
    const events = products.flatMap((p, i) => [
      { id: `a${i}`, date: '2026-11-01', productId: p.id, type: 'added' },
      { id: `b${i}`, date: '2026-12-01', productId: p.id, type: 'bought', value: '1' }, // закінчиться до закупів
    ]);
    const use = planUseOf(recipes, ingredients, mealPlan, buyRequests);
    const w = weekPlanUse(use, '2026-12-12', '2026-12-13');
    const week = buildWeek(products, events, DEFAULT_SETTINGS, '2026-12-12', null, w.menu, w.requests);
    const feta = week.list.find((x) => x.product.id === 'feta');
    expect(feta).toMatchObject({ need: 300, packs: 2 });
    expect(week.list.some((x) => x.product.id === 'oats')).toBe(false); // у рецептах, але не в плані → «Не в меню»
    expect(week.offMenu.some((x) => x.product.id === 'oats')).toBe(true);
    expect(week.list.some((x) => x.product.id === 'coffee')).toBe(true); // поза рецептами — як раніше
  });
});
