// Ревю 10 грудня: непораховані товари плану, вага в кілограмах, покупка до запиту.
import { describe, it, expect } from 'vitest';
import { planUseOf, weekPlanUse } from '../src/core/plan.js';
import { buildWeek, weighed } from '../src/core/model.js';
import { DEFAULT_SETTINGS } from '../src/core/constants.js';

const recipes = [{ id: 'salad' }];
const ingredients = ['lemon', 'feta', 'carrot'].map((productId) => ({ recipeId: 'salad', productId }));
const mealPlan = [{ id: '2026-12-14/lunchbox', date: '2026-12-14', slot: 'lunchbox', recipeId: 'salad', status: 'planned' }];
const products = [
  { id: 'lemon', name: 'Лимон', unit: 'pcs', packSize: 1, packType: 'piece', storage: 'fridge', shelfLifeDays: 14, daysPerPack: 7 },
  { id: 'feta', name: 'Фета', unit: 'g', packSize: 200, packType: 'pack', storage: 'fridge', shelfLifeDays: 7, daysPerPack: 7 },
  { id: 'carrot', name: 'Морква', unit: 'kg', packSize: 1, packType: 'weight', storage: 'fridge', shelfLifeDays: 21, daysPerPack: 14 },
];
const events = [
  ...products.map((p, i) => ({ id: `a${i}`, date: '2026-11-01', productId: p.id, type: 'added' })),
  { id: 'r1', date: '2026-12-05', productId: 'lemon', type: 'ranOut' },
];
const req = (pid, qty, createdAt = '2026-12-12T18:00:00Z') => ({ id: `2026-12-14/${pid}`, productId: pid, qty: String(qty), forWeek: '2026-12-14', status: 'open', createdAt });

describe('ревю 10 грудня', () => {
  it('товар плану без запиту (Піч не порахувала) лишається в Списку, а qty 0 — ні', () => {
    const use = planUseOf(recipes, ingredients, mealPlan, [req('feta', 0), req('carrot', 0.35)]);
    const w = weekPlanUse(use, '2026-12-12', '2026-12-13', events);
    const week = buildWeek(products, events, DEFAULT_SETTINGS, '2026-12-12', null, w.menu, w.requests, w.counted);
    const ids = week.list.map((x) => x.product.id);
    expect(ids).toContain('lemon');
    expect(ids).not.toContain('feta');
    expect(week.list.find((x) => x.product.id === 'carrot').plan.pack.size).toBe(0.35);
  });
  it('на вагу: до 50 г, а не до кілограма', () => {
    expect(weighed(0.33, 'kg')).toBe(0.35);
    expect(weighed(330, 'g')).toBe(350);
    expect(weighed(0.01, 'kg')).toBe(0.05);
  });
  it('покупка того ж дня, але до запиту, запит не виконує', () => {
    const use = planUseOf(recipes, ingredients, mealPlan, [req('feta', 200)]);
    const before = [{ type: 'bought', productId: 'feta', date: '2026-12-12', createdAt: '2026-12-12T09:00:00Z' }];
    const after = [{ type: 'bought', productId: 'feta', date: '2026-12-12', createdAt: '2026-12-12T19:00:00Z' }];
    expect(weekPlanUse(use, '2026-12-12', '2026-12-13', before).requests.has('feta')).toBe(true);
    expect(weekPlanUse(use, '2026-12-12', '2026-12-13', after).requests.has('feta')).toBe(false);
  });
});
