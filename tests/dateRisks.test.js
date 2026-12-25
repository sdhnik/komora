// Не доживе до своєї страви: закупи перенесли раніше, а меню лишилося. Дані синтетичні.
import { describe, it, expect } from 'vitest';
import { dateRisks } from '../src/core/dateRisks.js';
import { buildWeek, replay } from '../src/core/model.js';
import { packRows } from '../src/core/spoil.js';
import { DEFAULT_SETTINGS } from '../src/core/constants.js';

const cucumber = { id: 'o', name: 'Огірки', packType: 'weight', packSize: 500, unit: 'g', daysPerPack: 7, storage: 'fridge', shelfLifeDays: 7 };
const yogurt = { id: 'y', name: 'Йогурт', packType: 'package', packSize: 1000, unit: 'g', daysPerPack: 7, storage: 'fridge', shelfLifeDays: 14, openDays: 5 };
const dish = (date, uses, recipeId = 'salad') => ({ date, recipeId, uses });
let n = 0;
const ev = (productId, date, type, value = null) => ({ id: `r${++n}`, productId, date, type, value, seq: n });
const risks = (trip, next, extra = {}) => dateRisks({ dishes: [dish('2026-12-30', { o: 100 }), dish('2027-01-03', { o: 100 })], products: [cucumber], events: [], trip, next, ...extra });

describe('страви, до яких не доживе куплене', () => {
  it('закупи в неділю — усе доживе; у суботу огірки не доживуть до наступної неділі', () => {
    expect(risks('2026-12-27', '2027-01-03')).toEqual([]);
    expect(risks('2026-12-26', '2027-01-03')).toEqual([{ date: '2027-01-03', recipeId: 'salad', products: [{ id: 'o', name: 'Огірки', until: '2027-01-02' }] }]);
  });
  it('наступні закупи раніше за страву — куплять тоді', () => {
    expect(risks('2026-12-26', '2027-01-02')).toEqual([]);
  });
  it('запас удома, що доживе, або товар, який можна заморозити, — не ризик', () => {
    expect(risks('2026-12-26', '2027-01-03', { events: [ev('o', '2026-12-27', 'bought', '1@300')] })).toEqual([]);
    expect(risks('2026-12-26', '2027-01-03', { products: [{ ...cucumber, freezable: true }] })).toEqual([]);
  });
  it('без ваги штуки кількість невідома, але про термін попереджаємо', () => {
    expect(risks('2026-12-26', '2027-01-03', { products: [{ ...cucumber, unit: 'pcs', packType: 'piece', packSize: 1 }] })).toHaveLength(1);
  });
});

describe('закупи перенесли пізніше за звичний день', () => {
  const late = (events = []) => dateRisks({ dishes: [dish('2026-12-27', { o: 100 })], products: [cucumber], events, trip: '2026-12-27', next: '2027-01-02', usual: '2026-12-26' });
  it('недільна страва лишилася без суботніх закупів — попереджаємо, якщо вдома не вистачить', () => {
    expect(late()).toEqual([{ date: '2026-12-27', recipeId: 'salad', products: [{ id: 'o', name: 'Огірки', until: null }] }]);
    expect(late([ev('o', '2026-12-22', 'bought', '1@300')])).toEqual([]);
  });
});

describe('дата відкриття: три стани', () => {
  const rows = (events, cooked, today) => packRows(replay(yogurt, events, today, { start: '2026-12-12', items: cooked }, 'recipe'));
  const c = (date, amount) => ({ date, amount, recipeId: 'a' });
  it('точна, «не пізніше», невідома', () => {
    expect(rows([ev('y', '2026-12-12', 'bought', '1')], [c('2026-12-14', 100)], '2026-12-14').opened).toMatchObject([{ since: '2026-12-14', exact: true }]);
    const part = [ev('y', '2026-12-12', 'added'), ev('y', '2026-12-13', 'checked', 'week')];
    expect(rows(part, [c('2026-12-14', 100)], '2026-12-14')).toMatchObject({ opened: [{ since: '2026-12-14', until: '2026-12-18', exact: false }], unknown: 0 });
    expect(rows(part, [], '2026-12-14')).toMatchObject({ opened: [], unsure: 0 });
  });
  it('кілька упаковок у невідомому залишку: «Уточнити наявність» до наступної перевірки', () => {
    const events = [ev('y', '2026-12-12', 'added'), ev('y', '2026-12-13', 'checked', 'more')];
    const usage = { start: '2026-12-12', byProduct: new Map([['y', [c('2026-12-14', 100)]]]) };
    const menu = { inRecipes: ['y'], inMenu: ['y'], dishesWithDay: 1 };
    const week = (list) => buildWeek([yogurt], list, DEFAULT_SETTINGS, '2026-12-16', usage, menu);
    const learned = week(events).items[0];
    expect(learned.state.packs.unsure).toBeGreaterThan(1000);
    expect(['learning', 'unsure']).toContain(learned.checkReason);
    expect(week(events.concat(ev('y', '2026-12-15', 'checked', 'more'))).items[0].checkReason).not.toBe('unsure');
  });
});
