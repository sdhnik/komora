import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { loadAll, saveProduct, addEvent, undoEvent, pendingCount, exportBackup, importBackup, saveSettings, _reset } from '../src/db.js';
import { buildWeek } from '../src/core/model.js';

beforeEach(async () => {
  await _reset();
  indexedDB.deleteDatabase('hospoda-komora');
});

describe('сховище', () => {
  it('новий товар отримує подію added і потрапляє в чергу синхронізації', async () => {
    const p = await saveProduct({ name: 'Гречка', icon: 'rice', packType: 'pack', packSize: 1, unit: 'kg', daysPerPack: 14, storage: 'cupboard', shelfLifeDays: null });
    const { products, events } = await loadAll();
    expect(products).toHaveLength(1);
    expect(events.map((e) => e.type)).toEqual(['added']);
    expect(events[0].productId).toBe(p.id);
    expect(await pendingCount()).toBe(2); // товар + подія
  });

  it('скасування записується окремою подією', async () => {
    const p = await saveProduct({ name: 'Молоко', packType: 'bottle', packSize: 1, unit: 'l', daysPerPack: 3, storage: 'fridge' });
    const buy = await addEvent(p.id, 'bought', 2, '2026-11-29');
    await undoEvent(buy);
    const { products, events, settings } = await loadAll();
    expect(events.map((e) => e.type)).toEqual(['added', 'bought', 'undone']);
    const w = buildWeek(products, events, settings, '2026-11-29');
    expect(w.items[0].state.stock).toBeNull();
  });

  it('резервна копія без старого ключа Apps Script', async () => {
    await saveSettings({ shoppingDay: 7, bufferDays: 2, syncUrl: 'https://x', syncKey: 'secret' });
    await saveProduct({ name: 'Сіль', packType: 'pack', packSize: 1, unit: 'kg', daysPerPack: 180, storage: 'cupboard' });
    const backup = await exportBackup();
    expect(backup.settings.syncKey).toBeUndefined();
    expect(backup.products).toHaveLength(1);

    await importBackup({ ...backup, products: [], events: [] });
    const after = await loadAll();
    expect(after.products).toHaveLength(0);
    expect(after.settings.syncKey).toBeUndefined();
    expect(after.settings.bufferDays).toBe(2);
  });

  it('резервна копія без ключа Gemini (PK-03, FAM-099)', async () => {
    const FAKE = 'AIzaTEST-synthetic-key-0000-WXYZ';
    const store = new Map([['komora.geminiKey', FAKE]]);
    globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
    try {
      await saveSettings({ shoppingDay: 7 });
      await saveProduct({ name: 'Сіль', packType: 'pack', packSize: 1, unit: 'kg', daysPerPack: 180, storage: 'cupboard' });
      const text = JSON.stringify(await exportBackup());
      expect(text).not.toContain(FAKE);
      expect(text).not.toContain('geminiKey');
    } finally {
      delete globalThis.localStorage;
    }
  });

  it('чужий файл не відновлюється', async () => {
    await expect(importBackup({ foo: 1 })).rejects.toThrow('Комори');
  });
});

describe('видалення всіх даних', () => {
  it('очищає і чергу синхронізації', async () => {
    await saveProduct({ name: 'Гречка', packType: 'pack', packSize: 1, unit: 'kg', daysPerPack: 14, storage: 'cupboard' });
    const { pendingCount } = await import('../src/db.js');
    expect(await pendingCount()).toBe(2);
    await importBackup({ app: 'komora', products: [], events: [], settings: {} });
    expect(await pendingCount()).toBe(0);
  });
});

describe('оновлення іконок', () => {
  it('переводить автоматичні й зниклі іконки на новий словник, ручні не чіпає, лише раз', async () => {
    const { migrateIconSet } = await import('../src/db.js');
    const { matchIcon, hasIcon } = await import('../src/core/icons.js');
    const { legacyMatch } = await import('../src/core/icons-legacy.js');
    const base = { packType: 'pack', packSize: 500, unit: 'g', daysPerPack: 30, storage: 'cupboard' };
    await saveProduct({ ...base, name: 'Булгур', icon: 'grain' }); // стара автоматична
    await saveProduct({ ...base, name: 'Кус-кус', icon: 'apple' }); // вибрано вручну
    await saveProduct({ ...base, name: 'Щось своє', icon: 'jar' }); // іконки більше нема
    const opts = { match: matchIcon, legacyMatch, hasIcon, renamed: { jar: 'passata' } };
    expect(await migrateIconSet('k', opts)).toBe(2);
    const { products } = await loadAll();
    const icon = (n) => products.find((p) => p.name === n).icon;
    expect(icon('Булгур')).toBe('bulgur');
    expect(icon('Кус-кус')).toBe('apple');
    expect(icon('Щось своє')).toBe('passata');
    expect(await migrateIconSet('k', opts)).toBe(0);
  });
});
