// Два пристрої з однією таблицею: правка зі старою копією товару не стирає полів, записаних іншим пристроєм.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { createHospoda, setToken } from 'hospoda-core';
import { KOMORA_TABS } from '../src/hospoda.js';
import { loadAll, saveProduct, _reset, changedFields, readOutbox } from '../src/db.js';
import { syncNow } from '../src/sync.js';
import { fakeGoogle } from './fakeGoogle.js';

let g;
let h;
let sheet;
const later = () => new Promise((r) => setTimeout(r, 5));
const row = () => g.table(sheet, 'products')[0];

beforeEach(async () => {
  if (h) await h.signOut();
  await _reset();
  indexedDB.deleteDatabase('hospoda-komora');
  g = fakeGoogle();
  await setToken('t1');
  h = createHospoda({ app: 'komora', fetchFn: g.fetch, tabs: KOMORA_TABS });
  await h.init();
  await h.signIn();
  sheet = (await h.connect()).id;
});

const milk = { name: 'Молоко', icon: 'milk', packType: 'bottle', packSize: 1, unit: 'l', daysPerPack: 3, storage: 'fridge', shelfLifeDays: 7 };

/** Інший пристрій (телефон) записав етикетку в таблицю. */
async function phoneWritesLabel() {
  await later();
  await h.upsert('products', { ...row(), kcal100: '64', protein100: '3.3', carbs100: '4.8', fat100: '3.6', nutritionSource: 'label', updatedAt: new Date().toISOString() });
  await h.sync();
  await later();
}

describe('синхронізація товару за полями', () => {
  it('змінені поля: лише те, що справді інше', () => {
    expect(changedFields({ id: 1, name: 'А', kcal100: undefined, updatedAt: 'x' }, { id: 1, name: 'Б', kcal100: '', updatedAt: 'y' })).toEqual(['name']);
    expect(changedFields({ id: 1, packSize: 1 }, { id: 1, packSize: '1', icon: 'milk' })).toEqual(['icon']);
  });

  it('комп’ютер змінює товар зі старою копією — калорії з телефона лишаються в таблиці й доходять до нього', async () => {
    const p = await saveProduct(milk);
    await syncNow(h);
    await phoneWritesLabel();

    await saveProduct({ ...p, icon: 'milk_bottle' }); // стара копія, без калорій
    await syncNow(h);

    expect(row()).toMatchObject({ icon: 'milk_bottle', kcal100: '64', fat100: '3.6', nutritionSource: 'label' });
    expect((await loadAll()).products[0]).toMatchObject({ icon: 'milk_bottle', kcal100: 64, protein100: 3.3 });
  });

  it('копія тут новіша за часом, але в таблиці інше — береться з таблиці', async () => {
    const p = await saveProduct(milk);
    await syncNow(h);
    // У таблиці калорії з давнішим часом, ніж зміна тут (так лишилось після старої версії).
    await h.patch('products', { id: p.id }, { kcal100: '64', updatedAt: '2026-01-01T00:00:00.000Z' });
    await h.sync();
    expect((await loadAll()).products[0].updatedAt > '2026-01-01').toBe(true);

    const r = await syncNow(h);
    expect(r.pulledProducts).toBe(1);
    expect((await loadAll()).products[0]).toMatchObject({ id: p.id, kcal100: 64 });
    expect((await syncNow(h)).pulledProducts).toBe(0); // далі нічого не міняється
  });

  it('разово: етикетка, яка є лише тут, а в таблиці стерта, відправляється знову', async () => {
    const p = await saveProduct({ ...milk, kcal100: 64, protein100: 3.3, nutritionSource: 'label' });
    // Таблиця вже має новішу версію без калорій (стара копія з іншого пристрою), а синхронізації ще не було.
    await later();
    await h.upsert('products', { id: p.id, name: 'Молоко', icon: 'milk', packType: 'bottle', packSize: '1', unit: 'l', updatedAt: new Date().toISOString() });
    await h.sync();

    await syncNow(h);
    expect(row()).toMatchObject({ name: 'Молоко', kcal100: '64', protein100: '3.3', nutritionSource: 'label' });
    expect((await loadAll()).products[0]).toMatchObject({ kcal100: 64, protein100: 3.3 });
  });

  it('товар, чия зміна ще в черзі, не перезаписується з таблиці', async () => {
    const p = await saveProduct(milk);
    await syncNow(h);
    await phoneWritesLabel();
    await saveProduct({ ...p, name: 'Молоко 1%' });
    expect((await readOutbox()).some((o) => o.kind === 'product' && o.changed?.includes('name'))).toBe(true);
    await syncNow(h);
    expect((await loadAll()).products[0]).toMatchObject({ name: 'Молоко 1%', kcal100: 64 });
    expect(row()).toMatchObject({ name: 'Молоко 1%', kcal100: '64' });
  });
});
