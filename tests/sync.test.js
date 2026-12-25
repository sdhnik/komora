import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createHospoda, setToken } from 'hospoda-core';
import { KOMORA_TABS } from '../src/hospoda.js';
import { loadAll, saveProduct, addEvent, pendingCount, undoEvent, _reset, deleteProduct } from '../src/db.js';
import { syncNow } from '../src/sync.js';
import { boughtValue, replay } from '../src/core/model.js';
import { migrate, fetchLegacy } from '../src/migrate.js';
import { fakeGoogle } from './fakeGoogle.js';

let g;
let h;
let sheet;

beforeEach(async () => {
  if (h) await h.signOut(); // забути таблицю попереднього тесту
  await _reset();
  indexedDB.deleteDatabase('hospoda-komora');
  g = fakeGoogle();
  await setToken('t1');
  h = createHospoda({ app: 'komora', fetchFn: g.fetch, tabs: KOMORA_TABS });
  await h.init();
  await h.signIn();
  sheet = (await h.connect()).id;
});

describe('синхронізація з «Господою»', () => {
  it('відправляє чергу і очищає її', async () => {
    const p = await saveProduct({ name: 'Гречка', icon: 'rice', packType: 'pack', packSize: 1, unit: 'kg', daysPerPack: 14, storage: 'cupboard', shelfLifeDays: null });
    await addEvent(p.id, 'bought', 2, '2026-11-29');
    expect(await pendingCount()).toBe(3);

    const r = await syncNow(h);
    expect(r.pushed).toBe(3);
    expect(await pendingCount()).toBe(0);
    expect((await h.status()).pending).toBe(0);
    expect(g.table(sheet, 'products')).toHaveLength(1);
    const events = g.table(sheet, 'events');
    expect(events.map((e) => e.type)).toEqual(['added', 'bought']);
    expect(events[1]).toMatchObject({ value: '2', by: 'komora' });
  });

  it('забирає з таблиці нове і правки з іншого пристрою, без дублів', async () => {
    const p = await saveProduct({ name: 'Молоко', icon: 'milk', packType: 'bottle', packSize: 1, unit: 'l', daysPerPack: 3, storage: 'fridge', shelfLifeDays: 7 });
    await syncNow(h);

    await h.upsert('products', { ...g.table(sheet, 'products')[0], name: 'Молоко 2,5%', updatedAt: '2999-01-01T00:00:00.000Z' });
    await h.append('events', { id: 'remote1', date: '2026-11-29', productId: p.id, type: 'bought', value: '3', createdAt: '', seq: '9' });
    await h.sync();

    const r = await syncNow(h);
    expect(r.pulledEvents).toBe(1);
    expect(r.pulledProducts).toBe(1);
    const { products, events } = await loadAll();
    expect(products[0]).toMatchObject({ name: 'Молоко 2,5%', shelfLifeDays: 7, archived: false });
    expect(events.find((e) => e.id === 'remote1').value).toBe('3');

    const again = await syncNow(h);
    expect(again.pulledEvents).toBe(0);
    expect(g.table(sheet, 'events')).toHaveLength(2);
  });

  it('розмір пачки в покупці: одна подія після повторної синхронізації, зміна картки й скасування', async () => {
    const p = await saveProduct({ name: 'Йогурт', packType: 'package', packSize: 1000, unit: 'g', daysPerPack: 7, storage: 'fridge' });
    const buy = await addEvent(p.id, 'bought', boughtValue(1, undefined, p), '2026-11-29');
    await syncNow(h); await syncNow(h);
    const bought = () => g.table(sheet, 'events').filter((e) => e.type === 'bought').map((e) => e.value);
    expect(bought()).toEqual(['1@1000']);
    await saveProduct({ ...p, packSize: 500 });
    await syncNow(h);
    const stock = async () => { const d = await loadAll(); return replay(d.products[0], d.events, '2026-11-29').stock; };
    expect(await stock()).toBe(1000);
    await undoEvent(buy);
    await syncNow(h); await syncNow(h);
    expect(bought()).toEqual(['1@1000']);
    expect(g.table(sheet, 'events').filter((e) => e.type === 'undone')).toHaveLength(1);
    expect(await stock()).toBeNull();
  });

  it('видалення доходить до таблиці', async () => {
    const p = await saveProduct({ name: 'Сіль', packType: 'pack', packSize: 1, unit: 'kg', daysPerPack: 180, storage: 'cupboard' });
    await syncNow(h);
    await new Promise((r) => setTimeout(r, 5));
    await deleteProduct(p.id);
    await syncNow(h);
    expect(g.table(sheet, 'products')[0].deleted).toBe('true');
    expect((await loadAll()).products).toHaveLength(0);
  });

  it('етикетка й кілька штрихкодів проходять через таблицю, рецепти Печі рахуються', async () => {
    const p = await saveProduct({ name: 'Яйця', icon: 'egg', packType: 'tray', packSize: 10, unit: 'pcs', daysPerPack: 14, storage: 'fridge',
      barcode: '4820000000001,4820000000002', kcal100: 143, protein100: 12.6, carbs100: 0.7, fat100: 9.5, nutritionSource: 'typical', gramsPerPiece: 55 });
    await h.append('ingredients', { recipeId: 'r1', productId: p.id, grams: '110' });
    await h.append('ingredients', { recipeId: 'r1', productId: p.id, grams: '55' });
    await h.append('ingredients', { recipeId: 'r2', productId: p.id, grams: '55' });
    await h.sync();
    await syncNow(h);
    expect(g.table(sheet, 'products')[0]).toMatchObject({ barcode: '4820000000001,4820000000002', kcal100: '143', gramsPerPiece: '55', nutritionSource: 'typical' });

    await h.upsert('products', { ...g.table(sheet, 'products')[0], kcal100: '150', updatedAt: '2999-01-01T00:00:00.000Z' });
    await h.sync();
    await syncNow(h);
    const { products, recipeUse } = await loadAll();
    expect(products[0]).toMatchObject({ kcal100: 150, protein100: 12.6, gramsPerPiece: 55, barcode: '4820000000001,4820000000002' });
    expect(recipeUse[p.id]).toBe(2);
  });

  it('без зв’язку зміни чекають у черзі', async () => {
    await saveProduct({ name: 'Хліб', packType: 'loaf', packSize: 1, unit: 'pcs', daysPerPack: 3, storage: 'cupboard' });
    g.offline = true;
    await expect(syncNow(h)).rejects.toThrow();
    expect((await h.status()).pending).toBe(2);
    g.offline = false;
    await syncNow(h);
    expect((await h.status()).pending).toBe(0);
    expect(g.table(sheet, 'events')).toHaveLength(1);
  });

  it('без входу — AuthNeeded, а не вікно Google', async () => {
    await setToken('t1', 0);
    await h.init();
    await expect(syncNow(h)).rejects.toThrow('увійти');
  });

  it('журнал готування Печі: «Немає вдома» стає «закінчилось» один раз', async () => {
    const p = await saveProduct({ name: 'Яйця', icon: 'egg', packType: 'tray', packSize: 10, unit: 'pcs', daysPerPack: 14, storage: 'fridge', shelfLifeDays: 28, pantry: false });
    await h.append('cooklog', { id: 'c1', at: '2026-12-02T08:00:00.000Z', recipeId: 'a', setId: '', missing: `${p.id},ghost`, used: `${p.id}=110` });
    await h.sync();
    const r = await syncNow(h);
    expect(r.pulledCooklog).toBe(1);
    const { events, cooklog } = await loadAll();
    expect(events.filter((e) => e.type === 'ranOut')).toEqual([expect.objectContaining({ id: `cook-c1-${p.id}`, productId: p.id, date: '2026-12-02' })]);
    expect(cooklog).toHaveLength(1);
    await syncNow(h);
    await syncNow(h);
    expect((await loadAll()).events.filter((e) => e.type === 'ranOut')).toHaveLength(1);
    expect(g.table(sheet, 'events').filter((e) => e.type === 'ranOut')).toHaveLength(1);
  });
});

// Стара таблиця: відповіді Apps Script (усе текстом), як у apps-script/Code.gs.
function oldSheet() {
  const s = {
    products: [{ id: 'p1', name: 'Кава', icon: 'coffee', packType: 'pack', packSize: '250', unit: 'g', daysPerPack: '14', perWeek: '', storage: 'cupboard', shelfLifeDays: '', archived: 'false', deleted: '', updatedAt: '2026-11-01T10:00:00.000Z', pantry: 'true' }],
    events: [
      { id: 'e1', date: '2026-11-01', productId: 'p1', type: 'added', value: '', createdAt: '', seq: '1' },
      { id: 'e2', date: '2026-11-08', productId: 'p1', type: 'bought', value: '2', createdAt: '', seq: '2' },
    ],
    cooklog: [{ id: 'c1', at: '2026-11-20T08:00:00.000Z', recipeId: 'r1', setId: '', missing: '', used: 'p1=20' }],
    recipes: [{ id: 'r1', name: 'Шакшука', category: 'breakfast', icon: 'shakshuka', stages: '', days: 'сб', active: 'true', updatedAt: '' }],
    ingredients: [{ recipeId: 'r1', stage: '', order: '1', productId: '', name: 'Яйця', qty: '3 шт.', note: '', grams: '', optional: '' }],
    steps: [{ recipeId: 'r1', stage: '', order: '1', text: 'Розігрій пательню', tip: '', group: '', timerSec: '', timerLabel: '', kind: '', items: '' }],
    sets: [{ id: 's1', name: 'Субота', items: 'r1', days: 'сб', createdAt: '', updatedAt: '2026-11-02T00:00:00.000Z', deletedAt: '' }],
  };
  const json = (o) => ({ json: async () => o });
  s.fetch = vi.fn(async (url) => {
    const q = new URL(url).searchParams;
    if (q.get('key') !== 'secret-key') return json({ ok: false, error: 'key' });
    if (q.get('action') === 'ping') return json({ ok: true, recipes: true });
    if (q.get('action') === 'recipes') {
      return json({ ok: true, recipes: s.recipes, ingredients: s.ingredients, steps: s.steps, sets: s.sets,
        products: s.products.map(({ id, name, pantry }) => ({ id, name, pantry })), events: [] });
    }
    return json({ ok: true, events: s.events, eventsTotal: s.events.length, products: s.products.map(({ pantry, ...p }) => p), cooklog: s.cooklog, cooklogTotal: 1 });
  });
  return s;
}
const conn = { url: 'https://script.google.com/macros/s/X/exec', key: 'secret-key' };

describe('перенесення зі старої таблиці', () => {
  it('копіює все, і Комора бачить дані після синхронізації', async () => {
    const old = oldSheet();
    const counts = await migrate(h, conn, old.fetch);
    expect(counts).toEqual({ products: 1, events: 2, cooklog: 1, recipes: 1, sets: 1, ingredients: 1, steps: 1 });
    expect(g.table(sheet, 'products')[0]).toMatchObject({ id: 'p1', pantry: 'true', updatedAt: '2026-11-01T10:00:00.000Z' });
    expect(g.table(sheet, 'steps')[0].text).toBe('Розігрій пательню');

    await syncNow(h);
    const { products, events, cooklog } = await loadAll();
    expect(products[0]).toMatchObject({ name: 'Кава', packSize: 250, daysPerPack: 14, shelfLifeDays: null, pantry: true });
    expect(events).toHaveLength(2);
    expect(cooklog).toHaveLength(1);
  });

  it('повторний запуск додає лише нове і не перетирає новіші правки', async () => {
    const old = oldSheet();
    await migrate(h, conn, old.fetch);
    await syncNow(h);
    const p = (await loadAll()).products[0];
    await saveProduct({ ...p, name: 'Кава мелена' }); // правка вже в новій Коморі
    await syncNow(h);

    old.events.push({ id: 'e3', date: '2026-11-15', productId: 'p1', type: 'ranOut', value: '', createdAt: '', seq: '3' });
    const counts = await migrate(h, conn, old.fetch);
    expect(counts).toEqual({ events: 1 });
    expect(g.table(sheet, 'events')).toHaveLength(3);
    expect(g.table(sheet, 'products')[0].name).toBe('Кава мелена');
    expect(g.table(sheet, 'ingredients')).toHaveLength(1);
  });

  it('невірний ключ — зрозуміла помилка', async () => {
    await expect(fetchLegacy({ ...conn, key: 'wrong-key' }, oldSheet().fetch)).rejects.toThrow('Невірний ключ');
  });
});
