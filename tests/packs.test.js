// Комора 0.35: упаковки в картці, причина псування, закупи під план з урахуванням термінів. Дані синтетичні.
import { describe, it, expect } from 'vitest';
import { buildWeek, replay, cookOf } from '../src/core/model.js';
import { cookUsage } from '../src/core/cooklog.js';
import { planUseOf, weekPlanUse } from '../src/core/plan.js';
import { spoilReason, packRows } from '../src/core/spoil.js';
import { DEFAULT_SETTINGS } from '../src/core/constants.js';

const yogurt = { id: 'y', name: 'Йогурт', packType: 'package', packSize: 1000, unit: 'g', daysPerPack: 7, storage: 'fridge', shelfLifeDays: 14, openDays: 7 };
const eggs = { id: 'e', name: 'Яйця', packType: 'tray', packSize: 12, unit: 'pcs', gramsPerPiece: 50, daysPerPack: 7, storage: 'fridge', shelfLifeDays: 28 };
const cheese = { id: 'c', name: 'Сир', packType: 'chunk', packSize: 200, unit: 'g', daysPerPack: 14, storage: 'fridge', shelfLifeDays: 30 };
const rice = { id: 'r', name: 'Рис', packType: 'pack', packSize: 1000, unit: 'g', daysPerPack: 30, storage: 'cupboard' };
let n = 0;
const ev = (productId, date, type, value = null) => ({ id: `e${++n}`, productId, date: `2026-12-${date}`, type, value, seq: n, createdAt: `2026-12-${date}T10:00:00.000Z` });
const cook = (date, recipeId, used) => ({ id: `c${++n}`, date: `2026-12-${date}`, recipeId, missing: [], used: Object.entries(used).map(([productId, grams]) => ({ productId, grams })) });
const stateOf = (p, events, date, log = [], freezer = []) => replay(p, events, `2026-12-${date}`, cookOf(cookUsage(log, [p], freezer), p.id), 'recipe');

describe('упаковки в картці товару', () => {
  it('кілька пачок з різними датами купівлі й відкриття', () => {
    const events = [ev('y', '12', 'bought', '1'), ev('y', '18', 'bought', '2'), ev('y', '20', 'bought', '1@500')];
    const st = stateOf(yogurt, events, '21', [cook('14', 'a', { y: 300 }), cook('20', 'b', { y: 800 })]);
    // перша відкрита 14-го (до 20-го), друга — 20-го: 700 + 100
    expect(packRows(st)).toEqual({
      opened: [{ u: 900, since: '2026-12-20', until: '2026-12-26', exact: true }],
      sealed: [{ u: 1000, packs: 1, size: 1000, until: '2027-01-01' }, { u: 500, packs: 1, size: 500, until: '2027-01-03' }],
      unknown: 0, unsure: 0,
    });
    expect(st.stock).toBe(2400);
  });
  it('однакові закриті пачки — одним рядком', () => {
    expect(packRows(stateOf(yogurt, [ev('y', '12', 'bought', '3')], '13')).sealed).toEqual([{ u: 3000, packs: 3, size: 1000, until: '2026-12-26' }]);
  });
  it('дата відкриття невідома: її не вигадано, термін після відкриття не діє', () => {
    const st = (day) => stateOf(yogurt, [ev('y', '12', 'bought', '1'), ev('y', '13', 'checked', 'week')], day);
    expect(packRows(st('13'))).toEqual({ opened: [], sealed: [], unknown: st('13').stock, unsure: 0 });
    // 7 днів після відкриття минуло б 19-го, але коли пачку відкрили, невідомо: лишається до терміну від покупки
    expect(st('20').stock).toBe(st('13').stock);
    expect(st('26').stock).toBeGreaterThan(0);
    expect(st('26').history.some((e) => e.type === 'spoiled')).toBe(false);
  });
  it('без openDays упаковки не показуються', () => {
    expect(packRows(stateOf(eggs, [ev('e', '12', 'bought', '1')], '13'))).toBeNull();
  });
});

describe('прострочене: не запас, а запис в історії з причиною', () => {
  const spoiled = (p, st) => st.history.filter((e) => e.type === 'spoiled').map((e) => [e.date, Math.round(e.value), spoilReason(e, p, st.history)]);
  it('після відкриття', () => {
    const st = stateOf(yogurt, [ev('y', '12', 'bought', '2')], '22', [cook('14', 'a', { y: 300 })]);
    expect(st.stock).toBe(1000);
    expect(spoiled(yogurt, st)).toEqual([['2026-12-21', 700, { why: 'opened', date: '2026-12-14', days: 7, exact: true }]]);
  });
  it('від покупки, і коли пачку відкрито наприкінці терміну', () => {
    const st = stateOf(yogurt, [ev('y', '12', 'bought', '2')], '28', [cook('24', 'a', { y: 300 })]);
    expect(st.stock).toBe(0);
    expect(spoiled(yogurt, st).map((x) => x[2])).toEqual([{ why: 'bought', date: '2026-12-12', days: 14 }, { why: 'bought', date: '2026-12-12', days: 14 }]);
  });
  it('розморожене', () => {
    const bread = { ...rice, id: 'b', shelfLifeDays: 4, freezable: true };
    const st = stateOf(bread, [ev('b', '12', 'bought', '1')], '24', [cook('20', 'a', { b: 100 })], [{ productId: 'b', grams: 500, date: '2026-12-15' }]);
    expect(spoiled(bread, st).pop()).toEqual(['2026-12-22', 400, { why: 'thawed', date: '2026-12-20', days: 2 }]);
  });
  it('товар без терміну не псується', () => {
    expect(spoiled(rice, stateOf(rice, [ev('r', '12', 'bought', '1')], '31'))).toEqual([]);
  });
});

describe('закупи під план', () => {
  const recipes = [{ id: 'A' }, { id: 'B' }, { id: 'S' }, { id: 'W' }];
  const ing = (recipeId, productId, grams, extra = {}) => ({ recipeId, productId, grams: String(grams), ...extra });
  const ingredients = [ing('A', 'y', 400), ing('B', 'y', 400), ing('S', 'e', 150), ing('A', 'e', 100), ing('B', 'c', 60), ing('W', 'e', '')];
  // тиждень 21–27 грудня; S — неділя 20-го, перед тижнем
  const plan = [['2026-12-20', 'S'], ['2026-12-21', 'A'], ['2026-12-27', 'B']].map(([date, recipeId]) => ({ id: `${date}/lunch`, date, recipeId, portion: '1', status: 'planned' }));
  const req = (productId, need, qty = need) => ({ id: `2026-12-21/${productId}`, productId, qty: String(qty), need: String(need), forWeek: '2026-12-21', status: 'open', createdAt: '2026-12-19T06:00:00.000Z' });
  const week = ({ today = '19', p, events, need, log = [], mealPlan = plan, shoppingDay = 7, rows = ingredients, strip = false }) => {
    const settings = { ...DEFAULT_SETTINGS, shoppingDay };
    const use = planUseOf(recipes, rows, mealPlan, [req(p.id, need)]);
    if (strip) delete use.rows;
    const date = `2026-12-${today}`; const trip = shoppingDay === 6 ? '2026-12-19' : '2026-12-20';
    const w = weekPlanUse(use, date, trip, events, [p]);
    return buildWeek([p], events, settings, date, cookUsage(log, [p]), w.menu, w.requests, w.counted, w.dishes).items[0];
  };

  it('залишок, що не доживе до страви, — не запас', () => {
    const events = [ev('c', '12', 'bought', '1')];
    const x = week({ p: { ...cheese, shelfLifeDays: 12 }, events, need: 60 }); // до 24 грудня
    expect(x.state.stock).toBeGreaterThan(60);
    expect(x.plan.qty).toBeCloseTo(60, 6); // страва 27-го
    expect(x.packs).toBe(1);
    // з терміном 30 днів доживе: купувати не треба
    expect(week({ p: cheese, events, need: 60 })).toMatchObject({ covered: true });
  });

  it('відкрита пачка не доживе до другої страви: дві пачки, а не одна', () => {
    const short = { ...yogurt, openDays: 4 };
    const x = week({ p: short, events: [ev('y', '01', 'added')].concat(ev('y', '10', 'ranOut')), need: 800 });
    expect(x.plan.qty).toBeCloseTo(800, 6);
    expect(x.packs).toBe(2);
    expect(x.plan.sizes).toEqual({ 1000: 2 });
    // з терміном 7 днів вистачає однієї
    expect(week({ p: yogurt, events: [ev('y', '10', 'ranOut')], need: 800 }).packs).toBe(1);
  });

  it.each([[7, 'день закупів — неділя'], [6, 'день закупів — субота']])('у суботу недільна страва бере із запасу раніше за тиждень (%s, %s)', (shoppingDay) => {
    // удома 4 яйця: 3 — на неділю, 1 лишається; тижню треба 2 → бракує 1
    const events = [ev('e', '18', 'bought', '1@4')];
    expect(week({ p: eggs, events, need: 2, shoppingDay }).plan.qty).toBeCloseTo(1, 6);
  });

  it('потреби тижня не дублюються: недільна страва не додається до need, якщо на неї вистачає', () => {
    expect(week({ p: eggs, events: [ev('e', '18', 'bought', '1@3')], need: 2 }).plan.qty).toBeCloseTo(2, 6);
    expect(week({ p: eggs, events: [ev('e', '18', 'bought', '1@5')], need: 2 })).toMatchObject({ covered: true });
    // на неділю бракує 2 — купити й на неї
    expect(week({ p: eggs, events: [ev('e', '18', 'bought', '1@1')], need: 2 }).plan.qty).toBeCloseTo(4, 6);
  });

  it('у неділю вже приготована страва вдруге не віднімається', () => {
    const events = [ev('e', '18', 'bought', '1@5')];
    expect(week({ today: '20', p: eggs, events, need: 2, log: [cook('20', 'S', { e: 150 })] })).toMatchObject({ covered: true });
    expect(week({ today: '20', p: eggs, events, need: 2 })).toMatchObject({ covered: true });
  });

  it('порція з плану: більша масштабує все, крім незмінного', () => {
    const rows = [ing('S', 'e', 100), ing('S', 'e', 50, { scalable: 'false' }), ing('A', 'e', 100)];
    const mealPlan = plan.map((x) => (x.recipeId === 'S' ? { ...x, portion: '1.5' } : x));
    // неділя: 2 × 1,5 + 1 = 4 яйця з 5; тижню треба 2 → бракує 1
    expect(week({ p: eggs, events: [ev('e', '18', 'bought', '1@5')], need: 2, rows, mealPlan }).plan.qty).toBeCloseTo(1, 6);
  });

  it('швидкопсувне (до 10 днів) — рівно стільки, скільки порахувала Піч', () => {
    expect(week({ p: { ...cheese, shelfLifeDays: 7 }, events: [ev('c', '18', 'bought', '1')], need: 60 }).plan.qty).toBe(60);
  });

  it('знімок плану без грамів (до синхронізації) — як у 0.34: за живим залишком', () => {
    expect(week({ p: rice, events: [ev('r', '18', 'bought', '1@100')], need: 300, strip: true, rows: [ing('A', 'r', 300)] }).plan.qty).toBeGreaterThan(200);
  });
});
