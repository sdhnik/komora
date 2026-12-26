// Аудит синхронізації, 25 грудня: Комора не губить змін і не показує старого після успішної синхронізації.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createHospoda, setToken } from 'hospoda-core';
import { KOMORA_TABS } from '../src/hospoda.js';
import { loadAll, saveProduct, addEvent, setRequestStatus, saveShopRow, getMeta, _reset, pendingCount } from '../src/db.js';
import { syncNow } from '../src/sync.js';
import { productToDraft, draftToProduct } from '../src/ui/ProductForm.jsx';
import { editedFields } from '../src/core/edit.js';
import { fakeGoogle } from './fakeGoogle.js';

let g;
let h;
let sheet;
const later = () => new Promise((r) => setTimeout(r, 5));
const table = (tab) => g.table(sheet, tab);
const milk = { name: 'Молоко', icon: 'milk', packType: 'bottle', packSize: 1, unit: 'l', daysPerPack: 17.5, storage: 'cupboard', shelfLifeDays: 7, kcal100: 113 };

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

/** Інший пристрій записав у таблицю. */
async function otherDevice(tab, row) {
  await later();
  await h.upsert(tab, { ...row, updatedAt: new Date().toISOString() });
  await h.sync();
  await later();
}
/** Виконати дію рівно тоді, коли синхронізація вже прочитала таблицю, але ще не записала прочитане. */
const duringRead = (action) => {
  let done = false;
  return { ...h, async read(tabs) { const r = await h.read(tabs); if (!done) { done = true; await action(); } return r; } };
};

describe('форма товару, відкрита до синхронізації', () => {
  it('зберігає лише те, що людина змінила в ній: нові калорії й термін з іншого пристрою лишаються', async () => {
    const opened = await saveProduct(milk);
    await syncNow(h);
    const draft = productToDraft(opened); // форму відкрито
    await otherDevice('products', { id: opened.id, kcal100: 45, shelfLifeDays: 90 });
    await syncNow(h);                     // застосунок синхронізувався, форма ще відкрита
    const edited = { ...draft, storage: 'fridge' };
    await saveProduct({ ...opened, ...editedFields(draftToProduct(draft), draftToProduct(edited)) }, { base: opened });
    await syncNow(h);
    expect(table('products')[0]).toMatchObject({ storage: 'fridge', kcal100: '45', shelfLifeDays: '90' });
    expect((await loadAll()).products[0]).toMatchObject({ storage: 'fridge', kcal100: 45, shelfLifeDays: 90 });
  });

  it('норма, вивчена з покупок, не округлюється від збереження іншого поля', () => {
    const draft = productToDraft(milk);
    expect(editedFields(draftToProduct(draft), draftToProduct({ ...draft, storage: 'fridge' }))).toEqual({ storage: 'fridge' });
  });
});

describe('пристрій довго був без зв’язку', () => {
  it('давніша правка одного поля доходить, хоч інший пристрій пізніше змінив інше', async () => {
    const p = await saveProduct(milk);
    await syncNow(h);
    await later();
    await saveProduct({ ...p, storage: 'fridge' }); // без зв'язку
    // тим часом інший пристрій: повз чергу цього браузера
    const db = g.files.find((f) => f.id === sheet).sheets.find((s) => s.title === 'products');
    const col = (c) => db.rows[0].indexOf(c);
    db.rows[1][col('kcal100')] = '45';
    db.rows[1][col('updatedAt')] = new Date(Date.now() + 60000).toISOString();
    await syncNow(h);
    expect(table('products')[0]).toMatchObject({ storage: 'fridge', kcal100: '45' });
    expect((await loadAll()).products[0]).toMatchObject({ storage: 'fridge', kcal100: 45 });
    expect(await pendingCount()).toBe(0);
  });

  it('покупки й перевірки, записані без зв’язку, доходять усі й по одному разу', async () => {
    const p = await saveProduct(milk);
    await syncNow(h);
    g.offline = true;
    for (let i = 0; i < 5; i++) await addEvent(p.id, i % 2 ? 'checked' : 'bought', '1');
    await expect(syncNow(h)).rejects.toThrow();
    await expect(syncNow(h)).rejects.toThrow();
    await _reset(); // застосунок закрили до синхронізації
    g.offline = false;
    await syncNow(h);
    await syncNow(h);
    const ids = table('events').map((e) => e.id);
    expect(ids).toHaveLength(6); // added + 5
    expect(new Set(ids).size).toBe(6);
  });
});

describe('зміна під час синхронізації', () => {
  it('«Не було в магазині», натиснуте під час читання таблиці, не зникає з екрана', async () => {
    await h.upsert('buyRequests', { id: 'w/milk', productId: 'milk', qty: '1', forWeek: '2026-12-28', status: 'open' });
    await syncNow(h);
    await syncNow(duringRead(() => setRequestStatus(['w/milk'], 'missing')));
    expect((await loadAll()).planUse.missing.map((r) => r.id)).toEqual(['w/milk']);
    await syncNow(h);
    expect(table('buyRequests')[0].status).toBe('missing');
    expect((await loadAll()).planUse.missing.map((r) => r.id)).toEqual(['w/milk']);
  });

  it('товар, змінений під час читання, не перезаписується прочитаним', async () => {
    const p = await saveProduct(milk);
    await syncNow(h);
    await syncNow(duringRead(() => saveProduct({ ...p, storage: 'fridge' })));
    expect((await loadAll()).products[0].storage).toBe('fridge');
    await syncNow(h);
    expect(table('products')[0].storage).toBe('fridge');
  });

  it('«Немає вдома» з Печі: обрив посередині не губить події', async () => {
    const p = await saveProduct(milk);
    await syncNow(h);
    await h.append('cooklog', { id: 'c1', at: '2026-12-25T08:00:00.000Z', recipeId: 'r', missing: p.id });
    // застосунок закрили саме тоді, коли він створював подію
    const put = IDBObjectStore.prototype.put;
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function broken(...args) {
      if (args[0]?.type === 'ranOut') throw new Error('закрито');
      return put.apply(this, args);
    });
    await expect(syncNow(h)).rejects.toThrow('закрито');
    spy.mockRestore();
    await syncNow(h);
    expect((await loadAll()).events.filter((e) => e.type === 'ranOut')).toHaveLength(1);
    expect((await getMeta('cooklog')).map((x) => x.id)).toEqual(['c1']);
  });
});

describe('закупи на двох пристроях', () => {
  it('давня позначка «Не було» не повертає запит, який Піч відтоді скасувала (FAM-056)', async () => {
    await h.upsert('buyRequests', { id: 'w/milk', productId: 'milk', qty: '1', status: 'open' });
    await h.sync();
    await later();
    await setRequestStatus(['w/milk'], 'missing'); // без зв'язку: чекає в черзі
    await otherDevice('buyRequests', { id: 'w/milk', status: 'dropped' });
    await syncNow(h);
    expect(table('buyRequests')[0].status).toBe('dropped');
  });

  it('у таблиці лишилася давніша дата закупів (запис у ту саму мить): Комора відправляє пізнішу ще раз', async () => {
    const id = 'shopDate:2026-12-28';
    await saveShopRow({ id, value: '2026-12-27', updatedAt: '2026-12-25T10:00:01.000Z' });
    await syncNow(h);
    await h.patch('settings', { id }, { value: '2026-12-26', updatedAt: '2026-12-25T10:00:00.000Z' });
    await h.sync();
    await syncNow(h);
    expect(table('settings').find((r) => r.id === id).value).toBe('2026-12-27');
    const writes = g.writes();
    await syncNow(h);
    expect(g.writes()).toBe(writes);
  });
});
