// Потреби страв плану рахує ядро (hospoda-core/portions) — те саме, що й Піч. Приготоване не перераховується.
import { describe, it, expect } from 'vitest';
import { planUseOf, weekPlanUse } from '../src/core/plan.js';
import { usesOf } from '../src/core/planStock.js';
import { buildWeek } from '../src/core/model.js';
import { cookUsage, parseCooklog } from '../src/core/cooklog.js';
import { DEFAULT_SETTINGS } from '../src/core/constants.js';

const base = { packType: 'package', storage: 'cupboard', daysPerPack: 30 };
const products = [
  { ...base, id: 'lemon', name: 'Лимони', icon: 'lemon', unit: 'g', packSize: 500, gramsPerPiece: 150, storage: 'fridge', shelfLifeDays: 21 },
  { ...base, id: 'egg', name: 'Яйця', icon: 'egg', unit: 'pcs', packSize: 12, gramsPerPiece: 55, storage: 'fridge', shelfLifeDays: 28 },
  { ...base, id: 'tort', name: 'Тортильї', icon: 'flatbread', unit: 'pcs', packSize: 6, gramsPerPiece: 60 },
  { ...base, id: 'pas', name: 'Passata', icon: 'passata', unit: 'g', packSize: 500, shelfLifeDays: 300, openDays: 4 },
  { ...base, id: 'onion', name: 'Цибуля', icon: 'onion', unit: 'pcs', packSize: 1 },
];
const P = (id) => products.find((p) => p.id === id);
const ing = (recipeId, productId, qty, grams = '', extra = {}) => ({ recipeId, productId, name: P(productId).name, qty, grams, role: 'veg', scalable: 'true', ...extra });
const recipes = [{ id: 'A' }, { id: 'B' }];
const plan = (pa = '1', pb = '1') => [['2026-12-21', 'A', pa], ['2026-12-27', 'B', pb]].map(([date, recipeId, portion]) => ({ id: `${date}/l`, date, recipeId, portion, status: 'planned' }));
const req = (productId, need) => ({ id: `2026-12-21/${productId}`, productId, qty: String(need), need: String(need), forWeek: '2026-12-21', status: 'open', createdAt: '2026-12-19T06:00:00.000Z' });
const dishes = (rows, mealPlan, reqs = [req('pas', 1)], date = '2026-12-20') => weekPlanUse(planUseOf(recipes, rows, mealPlan, reqs), date, '2026-12-20', [], products).dishes;

describe('потреба кожної страви', () => {
  it('лимони без грамів: «½ шт.» і «1 шт.» — кожній страві своє, а не порівну', () => {
    expect(dishes([ing('A', 'lemon', '½ шт.'), ing('B', 'lemon', '1 шт.')], plan()).map((d) => d.uses)).toEqual([{ lemon: 75 }, { lemon: 150 }]);
  });
  it('яйця цілі, тортильї частково, грами точні', () => {
    const [d] = dishes([ing('A', 'egg', '3 шт.', '165'), ing('A', 'tort', '1 шт.', '60'), ing('A', 'pas', '150 г', '150')], plan('1.15'));
    expect(d.uses.egg).toBe(165);
    expect(d.uses.tort).toBeCloseTo(69, 9);
    expect(d.uses.pas).toBeCloseTo(172.5, 9);
  });
  it('мала порція зменшує лише основу й жир; «за бажанням» не рахується', () => {
    const [d] = dishes([ing('A', 'tort', '1 шт.', '60', { role: 'base' }), ing('A', 'pas', '100 г', '100'), ing('A', 'lemon', '1 шт.', '', { optional: 'true' })], plan('0.6'));
    expect(d.uses).toEqual({ tort: 36, pas: 100 });
  });
  it('ваги штуки немає — нічого не вигадуємо', () => {
    expect(dishes([ing('A', 'onion', '1 шт.')], plan())[0].uses).toEqual({});
  });
  it('знімок плану зі старої Комори — до синхронізації без страв', () => {
    const use = planUseOf(recipes, [ing('A', 'pas', '150 г', '150')], plan(), [req('pas', 150)]);
    delete use.rows;
    expect(weekPlanUse(use, '2026-12-20', '2026-12-20', [], products).dishes).toBeNull();
  });
});

describe('стара й нова Піч', () => {
  const rows = [ing('A', 'tort', '1 шт.', '60'), ing('B', 'tort', '1 шт.', '60')];
  const uses = (need) => usesOf(P('tort'), dishes(rows, plan('1.4', '1.2'), [req('tort', need)]), { week: '2026-12-21', need, today: '2026-12-20' }).map((x) => x.amount);
  it('нова: потреба збігається з розрахунком Комори', () => {
    const u = uses(2.6);
    expect(u[0]).toBeCloseTo(1.4, 9);
    expect(u[1]).toBeCloseTo(1.2, 9);
  });
  it('стара округлила до цілих: разом рівно її потреба', () => {
    expect(uses(2).reduce((a, x) => a + x, 0)).toBeCloseTo(2, 9);
  });
});

describe('історія', () => {
  // Журнал старої Печі: ×1,4 списано як 60 г (одна тортилья), калорії записано тоді ж.
  const log = [{ id: 'c1', at: '2026-12-18T09:00:00.000Z', recipeId: 'A', used: 'tort=60', portion: '1.4', kcal: '947', protein: '50' }];
  const events = [{ id: 'b', productId: 'tort', date: '2026-12-15', type: 'bought', value: '1', seq: 1, createdAt: '2026-12-15T10:00:00.000Z' }];
  const rows = [ing('A', 'tort', '1 шт.', '60'), ing('B', 'tort', '1 шт.', '60')];
  it('приготоване списано тими грамами, що в журналі, хоч яка порція', () => {
    const usage = cookUsage(log.map(parseCooklog), products);
    const mealPlan = [{ id: '2026-12-18/l', date: '2026-12-18', recipeId: 'A', portion: '1.4', status: 'planned' }, ...plan('1.4', '1.4')];
    const w = weekPlanUse(planUseOf(recipes, rows, mealPlan, [req('tort', 2.8)]), '2026-12-20', '2026-12-20', events, products);
    expect(w.dishes.map((d) => d.date)).toEqual(['2026-12-21', '2026-12-27']); // минула страва в розрахунок не йде
    const x = buildWeek([P('tort')], events, DEFAULT_SETTINGS, '2026-12-20', usage, w.menu, w.requests, w.counted, w.dishes).items[0];
    expect(x.state.stock).toBe(5); // 6 − 1, а не 6 − 1,4
    expect(x.state.history.find((e) => e.type === 'cooked').value).toBe(1);
  });
});
