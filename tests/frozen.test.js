// Заморожене через Піч (вкладка freezer): без автоматичного терміну, з датою, поки його не використали.
import { describe, it, expect } from 'vitest';
import { replay, cookOf, buildWeek } from '../src/core/model.js';
import { cookUsage } from '../src/core/cooklog.js';
import { packRows } from '../src/core/spoil.js';
import { DEFAULT_SETTINGS } from '../src/core/constants.js';

const tortilla = { id: 't', name: 'Тортильї', packType: 'package', packSize: 600, unit: 'g', daysPerPack: 7, storage: 'fridge', shelfLifeDays: 7, openDays: 4, freezable: true };
const berries = { id: 'b', name: 'Ягоди', packType: 'package', packSize: 750, unit: 'g', daysPerPack: 30, storage: 'freezer', shelfLifeDays: 90 };
const ev = (productId, date, seq) => ({ id: `e${seq}`, productId, date, type: 'bought', value: '1', seq });
const cook = (date, grams) => ({ id: `c${date}`, date, recipeId: 'r', missing: [], used: [{ productId: 't', grams }] });
const frozen = [{ id: 'f1', productId: 't', grams: 500, date: '2026-12-13', status: 'frozen' }];
const events = [ev('t', '2026-12-12', 1)];
const stateOf = (date, log = [], freezer = frozen) => replay(tortilla, events, date, cookOf(cookUsage(log, [tortilla], freezer), 't'), 'recipe');

describe('заморожене вручну', () => {
  it('через чотири місяці — досі в запасі, з датою заморожування; псується лише незаморожене', () => {
    const st = stateOf('2027-04-12');
    expect(st.stock).toBeCloseTo(500, 6);
    expect(st.frozen).toEqual([{ u: 500, since: '2026-12-13' }]);
    expect(st.history.filter((e) => e.type === 'spoiled').reduce((a, e) => a + e.value, 0)).toBeCloseTo(100, 6);
    expect(st.history.filter((e) => e.type === 'frozen')).toMatchObject([{ date: '2026-12-13', value: 500 }]);
  });
  it('у картці — окремим рядком, а не серед відкритих, закритих чи невідомих пачок', () => {
    expect(packRows(stateOf('2027-04-12'))).toBe(null);
  });
  it('дата не змінюється, коли страва взяла частину; розморожена решта живе 2 дні', () => {
    const log = [cook('2027-01-20', 200)];
    expect(stateOf('2027-01-21', log).stock).toBeCloseTo(300, 6);
    expect(stateOf('2027-01-22', log).stock).toBe(0);
  });
  it('без запису в freezer нічого не вважається замороженим', () => {
    expect(stateOf('2026-12-20', [], []).frozen).toEqual([]);
    expect(stateOf('2026-12-20', [], []).stock).toBe(0);
  });
  it('заморожене є запасом і для Списку', () => {
    const usage = cookUsage([], [tortilla], frozen);
    const week = buildWeek([tortilla], events, DEFAULT_SETTINGS, '2027-01-10', usage, { inRecipes: ['t'], inMenu: ['t'], dishesWithDay: 1 });
    expect(week.items.find((x) => x.product.id === 't').state.stock).toBeCloseTo(500, 6);
  });
});

describe('товар, що й так зберігається в морозилці', () => {
  it('живе свій термін від покупки й «замороженим залишком» не стає', () => {
    const at = (date) => replay(berries, [ev('b', '2026-12-12', 1)], date, null, 'recipe');
    expect(at('2027-03-12').stock).toBe(750);
    expect(at('2027-03-13').stock).toBe(0);
    expect(at('2027-03-12').frozen).toEqual([]);
  });
});
