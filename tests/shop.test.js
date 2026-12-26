// Спільна дата закупів: звичний день і разова зміна тижня, на телефоні й через таблицю.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { createHospoda, setToken } from 'hospoda-core';
import { shopDateRow, shopDayRow, shopSettings, SEED_AT } from 'hospoda-core/shopping';
import { KOMORA_TABS } from '../src/hospoda.js';
import { loadAll, saveSettings, saveShopRow, addEvent, saveProduct, pendingCount, _reset } from '../src/db.js';
import { syncNow } from '../src/sync.js';
import { shopTrip, shopChoice, shopCalendar, mergeShopRows } from '../src/core/shop.js';
import { buildWeek, horizon } from '../src/core/model.js';
import { planUseOf, weekPlanUse, menuWait } from '../src/core/plan.js';
import { fakeGoogle } from './fakeGoogle.js';

const W = '2026-12-28';
const sun = shopSettings([]);
const with_ = (...rows) => ({ shoppingDay: 7, bufferDays: 1, shop: shopSettings(rows) });

describe('правило', () => {
  it('без спільного запису діє день цього телефона', () => {
    expect(shopTrip('2026-12-24', { shoppingDay: 5 })).toMatchObject({ trip: '2026-12-25', next: '2027-01-01' });
  });
  it('перенесена дата: горизонт до наступних закупів, а після неї — вже наступний тиждень', () => {
    const s = with_(shopDateRow(W, '2026-12-25', sun));
    expect(shopTrip('2026-12-24', s)).toEqual({ trip: '2026-12-25', week: W, usual: '2026-12-27', changed: true, next: '2027-01-03' });
    expect(horizon('2026-12-24', s)).toEqual({ trip: '2026-12-25', H: 11 });
    expect(shopTrip('2026-12-26', s).week).toBe('2027-01-04');
  });
  it('шторка: лише дати від сьогодні; пропущені закупи можна повернути', () => {
    const s = with_(shopDateRow(W, '2026-12-25', sun));
    expect(shopChoice('2026-12-24', s)).toMatchObject({ options: ['2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'], missed: null });
    expect(shopChoice('2026-12-26', s).missed).toEqual({ week: W, trip: '2026-12-25', usual: '2026-12-27' });
    expect(shopChoice('2026-12-28', s).missed).toBeNull();
    expect(shopChoice('2026-12-28', with_()).missed).toBeNull();
  });
});

describe('Список', () => {
  const feta = { id: 'feta', name: 'Фета', packType: 'package', packSize: 200, unit: 'g', daysPerPack: 7, storage: 'fridge', shelfLifeDays: 7 };
  const use = planUseOf([{ id: 'r', active: 'true' }], [{ recipeId: 'r', productId: 'feta', grams: '200', qty: '200 г' }],
    [{ id: 'm', date: '2026-12-29', recipeId: 'r', portion: '1', status: 'confirmed' }],
    [{ id: `buy-${W}-feta`, productId: 'feta', qty: '200', need: '200', forWeek: W, status: 'open', createdAt: '2026-12-24T07:00:00.000Z' }]);
  const listOn = (today, settings, events = []) => {
    const w = weekPlanUse(use, today, shopTrip(today, settings).trip, events, [feta]);
    return w ? buildWeek([feta], events, settings, today, null, w.menu, w.requests, w.counted, w.dishes).list.map((x) => x.product.id) : null;
  };
  const bought = { id: 'b', type: 'bought', productId: 'feta', value: '1', date: '2026-12-25', createdAt: '2026-12-25T10:00:00.000Z', seq: 1 };

  it('зміна дати не міняє, що купити', () => {
    expect(listOn('2026-12-24', with_())).toEqual(['feta']);
    expect(listOn('2026-12-24', with_(shopDateRow(W, '2026-12-25', sun)))).toEqual(['feta']);
  });
  it('меню ще немає: закупи сьогодні, меню складеться саме, автоматику вимкнено', () => {
    const empty = { ...use, plan: [], requests: [], requestWeeks: [] };
    const wait = (today, extra = {}) => menuWait({ planUse: empty, settings: { shoppingDay: 7 }, shop: sun, events: [], products: [feta], autoMenu: true, ...extra }, today)?.state ?? null;
    expect(wait('2026-12-24')).toBe('auto');
    expect(wait('2026-12-27')).toBe('today');
    expect(wait('2026-12-24', { shop: shopSettings([shopDateRow(W, '2026-12-24', sun)]) })).toBe('today');
    expect(wait('2026-12-27', { autoMenu: false })).toBe('manual');
    expect(wait('2026-12-27', { planUse: use })).toBeNull();
    expect(wait('2026-12-27', { planUse: null })).toBeNull(); // Комора без Печі
  });
  it('тиждень, записаний у таблицю двічі, не подвоює закупів', () => {
    const row = { id: 'buy-1', productId: 'feta', qty: '200', need: '200', forWeek: W, status: 'open', createdAt: 'x', updatedAt: '2' };
    expect(planUseOf([], [], [], [row, { ...row, qty: '400', updatedAt: '1' }]).requests).toMatchObject([{ qty: 200 }]);
  });
  it('куплене в перенесений день не з’являється знову ні в неділю, ні після повернення дати', () => {
    const moved = with_(shopDateRow(W, '2026-12-25', sun));
    expect(listOn('2026-12-25', moved, [bought])).toEqual([]);
    expect(listOn('2026-12-27', moved, [bought])).toBeNull(); // тиждень закрито, меню наступного ще немає
    expect(listOn('2026-12-27', with_(shopDateRow(W, null, sun)), [bought])).toEqual([]);
  });
});

describe('таблиця', () => {
  let g; let h; let sheet;
  beforeEach(async () => {
    if (h) await h.signOut();
    await _reset();
    indexedDB.deleteDatabase('hospoda-komora');
    g = fakeGoogle();
    await setToken('t1');
    h = createHospoda({ app: 'komora', fetchFn: g.fetch, tabs: KOMORA_TABS });
    await h.init(); await h.signIn();
    sheet = (await h.connect()).id;
  });
  const rows = () => Object.fromEntries(g.table(sheet, 'settings').map((r) => [r.id, r.value]));

  it('перша синхронізація записує день телефона, один раз', async () => {
    await saveSettings({ ...(await loadAll()).settings, shoppingDay: 6 });
    await syncNow(h); await syncNow(h);
    expect(g.table(sheet, 'settings')).toMatchObject([{ id: 'shoppingDay', value: '6', updatedAt: SEED_AT }]);
    expect(await pendingCount()).toBe(0);
  });
  it('спільний день у таблиці вже є — телефон бере його й свого не пише', async () => {
    await h.upsert('settings', shopDayRow(3, '2026-12-20T08:00:00.000Z')); await h.sync();
    await syncNow(h);
    expect(rows().shoppingDay).toBe('3');
    expect((await loadAll()).shop).toMatchObject({ day: 3, known: true });
  });
  it('без зв’язку дата діє одразу; новіша зміна з планшета перемагає', async () => {
    await syncNow(h);
    await saveShopRow(shopDateRow(W, '2026-12-25', sun, '2026-12-24T08:00:00.000Z'));
    expect((await loadAll()).shop.dates.get(W)).toBe('2026-12-25');
    await h.upsert('settings', shopDateRow(W, '2026-12-26', sun, '2026-12-24T09:00:00.000Z')); await h.sync();
    await syncNow(h);
    expect(rows()[`shopDate:${W}`]).toBe('2026-12-26');
    expect((await loadAll()).shop.dates.get(W)).toBe('2026-12-26');
    await saveShopRow(shopDateRow(W, null, sun, '2026-12-24T10:00:00.000Z'));
    await syncNow(h);
    expect(rows()[`shopDate:${W}`]).toBe('');
    expect((await loadAll()).shop.dates.size).toBe(0);
  });
  it('зміна дати не чіпає товарів, подій і запитів плану', async () => {
    const p = await saveProduct({ name: 'Фета', icon: 'cheese', packType: 'package', packSize: 200, unit: 'g', daysPerPack: 7, storage: 'fridge', shelfLifeDays: 7 });
    await addEvent(p.id, 'bought', 1, '2026-12-24');
    await syncNow(h);
    const before = JSON.stringify(['products', 'events', 'buyRequests', 'mealPlan'].map((t) => g.table(sheet, t)));
    await saveShopRow(shopDateRow(W, '2026-12-25', sun)); await syncNow(h);
    expect(JSON.stringify(['products', 'events', 'buyRequests', 'mealPlan'].map((t) => g.table(sheet, t)))).toBe(before);
  });
  it('з двох копій рядка лишається пізніша, чужі рядки settings не беруться', () => {
    const a = { id: 'shoppingDay', value: '6', updatedAt: '2' }; const b = { id: 'shoppingDay', value: '7', updatedAt: '1' };
    expect(mergeShopRows([a], [b, { id: 'generatorMode', value: 'auto' }])).toEqual([a]);
  });
});

describe('календар дати закупів', () => {
  const w = '2026-12-28';
  const cells = (today, rows = []) => { const c = shopChoice(today, with_(...rows)); return shopCalendar(w, today, c).flat(); };
  it('два тижні від понеділка; обрати можна лише від сьогодні до понеділка плану', () => {
    const all = cells('2026-12-25');
    expect(all).toHaveLength(14);
    expect([all[0].date, all[13].date]).toEqual(['2026-12-21', '2027-01-03']);
    expect(all.filter((d) => d.ok).map((d) => d.day)).toEqual([25, 26, 27, 28]);
    expect(all.filter((d) => d.on || d.usual).map((d) => d.date)).toEqual(['2026-12-27']);
    expect(all.filter((d) => d.today).map((d) => d.date)).toEqual(['2026-12-25']);
  });
  it('перенесена дата: обрано її, а звичний день позначено окремо', () => {
    const all = cells('2026-12-25', [shopDateRow(w, '2026-12-28', shopSettings([]))]);
    expect(all.find((d) => d.on).date).toBe('2026-12-28');
    expect(all.find((d) => d.usual).date).toBe('2026-12-27');
  });
});
