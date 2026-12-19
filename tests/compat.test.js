// PK-04 (крок 2): Комора на ядрі 1.13.0 — власна черга, безпечна база, плашки.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { openDB } from 'idb';
import { createHospoda, setToken } from 'hospoda-core';
import { KOMORA_TABS } from '../src/hospoda.js';
import { openKomora, komoraStorage, saveProduct, addEvent, readOutbox, pendingCount, setRequestStatus, setMeta, getMeta, loadAll, _reset } from '../src/db.js';
import { handOver, planLocal, localHold, localQueueState, syncNow } from '../src/sync.js';
import { noticeOf } from '../src/notice.js';
import { fakeGoogle } from './fakeGoogle.js';

const DB = 'hospoda-komora';
let g, h, sheet;

const wipe = () => new Promise((ok) => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
const addRaw = async (item) => (await openKomora()).add('outbox', item);
const product = (name) => saveProduct({ name, icon: 'rice', packType: 'pack', packSize: 1, unit: 'kg', daysPerPack: 7, storage: 'cupboard', shelfLifeDays: null });

/** Імітація ядра, що записує виклики (для перевірки, що саме передано). */
const recorder = (onCall = () => {}) => {
  const calls = [];
  const rec = (kind) => async (tab, ...rest) => { calls.push({ kind, tab, rest }); await onCall(calls.length); };
  return { calls, append: rec('append'), upsert: rec('upsert'), patch: rec('patch') };
};

beforeEach(async () => {
  if (h) await h.signOut();
  await _reset();
  await wipe();
  g = fakeGoogle();
  await setToken('t1');
  h = createHospoda({ app: 'komora', fetchFn: g.fetch, tabs: KOMORA_TABS });
  await h.init();
  await h.signIn();
  sheet = (await h.connect()).id;
});

describe('власна черга Комори: невідоме й залежне чекає', () => {
  it('невідомий запис і все після нього лишаються в черзі без змін; передане — видалено', async () => {
    const p = await product('Гречка');                       // product + event(added)
    await addRaw({ kind: 'recipeNote', data: { id: 'x1', text: 'майбутнє' } });
    await addEvent(p.id, 'bought', 1, '2026-12-19');        // після невідомого — чекає
    const before = await readOutbox();

    const h2 = recorder();
    const r = await handOver(h2);
    expect(r).toEqual({ handed: 2, held: 2, heldReason: 'unknown-kind' });
    expect(h2.calls.map((c) => c.kind)).toEqual(['upsert', 'append']);
    const left = await readOutbox();
    expect(left).toEqual(before.slice(2));                   // ті самі записи, ті самі seq

    // Повторні передачі нічого не гублять і не дублюють.
    expect(await handOver(recorder())).toEqual({ handed: 0, held: 2, heldReason: 'unknown-kind' });
    expect(await readOutbox()).toEqual(before.slice(2));
    expect(await localQueueState()).toEqual({ held: 2, heldReason: 'unknown-kind' });
  });

  it('змішана черга: відоме до невідомого передається по порядку', () => {
    const q = [
      { seq: 3, kind: 'event', data: { id: 'e2' } },
      { seq: 1, kind: 'product', data: { id: 'p1' } },
      { seq: 2, kind: 'future', data: {} },
    ];
    const plan = planLocal(q);
    expect(plan.ready.map((o) => o.seq)).toEqual([1]);
    expect(plan.held.map((o) => o.seq)).toEqual([2, 3]);
    expect(plan.reason).toBe('unknown-kind');
  });

  it('зміни, додані під час передачі, лишаються в черзі', async () => {
    const p = await product('Рис');
    const h2 = recorder(async (n) => { if (n === 1) await addEvent(p.id, 'checked', 1, '2026-12-19'); });
    const r = await handOver(h2);
    expect(r.handed).toBe(2);
    const left = await readOutbox();
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ kind: 'event', data: { type: 'checked' } });
  });

  it('помилка посеред передачі: прибрано лише вже передане', async () => {
    await product('Сіль');                                    // 2 записи
    const h2 = recorder(async (n) => { if (n === 2) throw new Error('мережа'); });
    await expect(handOver(h2)).rejects.toThrow('мережа');
    const left = await readOutbox();
    expect(left).toHaveLength(1);
    expect(left[0].kind).toBe('event');
  });

  it('старі записи черги без версії передаються як раніше', async () => {
    await addRaw({ kind: 'product', data: { id: 'old1', name: 'Олія', updatedAt: '2026-12-01T00:00:00Z' } });
    await addRaw({ kind: 'request', data: { id: 'w/old1', status: 'missing' } });
    const h2 = recorder();
    expect(await handOver(h2)).toEqual({ handed: 2, held: 0, heldReason: '' });
    expect(h2.calls[1]).toMatchObject({ kind: 'patch', tab: 'buyRequests', rest: [{ id: 'w/old1' }, { status: 'missing' }] });
  });
});

describe('empty-where: некоректна позначка не йде в ядро й не губиться', () => {
  it('setRequestStatus без id нічого не записує й каже про це', async () => {
    await setMeta('planUse', null);
    const n = await pendingCount();
    await expect(setRequestStatus(['ok-1', ''], 'missing')).rejects.toThrow(/немає id/);
    expect(await pendingCount()).toBe(n);
  });

  it('запит без id у черзі (від старої версії) чекає; синхронізація не каже «усе відправлено»', async () => {
    await addRaw({ kind: 'request', data: { id: '', status: 'missing' } });
    const p = await product('Кава');
    expect(localHold((await readOutbox())[0])).toBe('empty-where');

    const r = await syncNow(h);
    expect(r.pushed).toBe(0);
    expect(r.held).toBe(3);
    expect(r.heldReason).toBe('empty-where');
    expect(await pendingCount()).toBe(3);                    // нічого не загублено
    expect((await h.status()).pending).toBe(0);              // у ядро не передано
    expect(g.table(sheet, 'products')).toHaveLength(0);
    expect(p.id).toBeTruthy();
  });

  it('штатні позначки «Не було» / «Повернути» мають id і передаються', async () => {
    await setRequestStatus(['2026-12-20/p1'], 'missing');
    const h2 = recorder();
    expect((await handOver(h2)).held).toBe(0);
    expect(h2.calls[0].rest[0]).toEqual({ id: '2026-12-20/p1' });
  });
});

describe('безпечна база Комори', () => {
  it('стара база v1 без позначки (від Комори 0.30) — повний доступ, дані на місці', async () => {
    await _reset();
    await wipe();
    const old = await openDB(DB, 1, { upgrade(db) {
      db.createObjectStore('products', { keyPath: 'id' });
      db.createObjectStore('events', { keyPath: 'id' }).createIndex('productId', 'productId');
      db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
      db.createObjectStore('meta');
    } });
    await old.put('products', { id: 'p1', name: 'Борошно' });
    await old.add('outbox', { kind: 'product', data: { id: 'p1', name: 'Борошно' } });
    old.close();

    expect((await loadAll()).products.map((p) => p.name)).toEqual(['Борошно']);
    expect(komoraStorage().access).toBe('full');
    expect(await pendingCount()).toBe(1);
    await setMeta('x', 1);
    expect(await getMeta('x')).toBe(1);
  });

  const newer = async (marker) => {
    await _reset();
    await wipe();
    const db = await openDB(DB, 2, { upgrade(d) {
      d.createObjectStore('products', { keyPath: 'id' });
      d.createObjectStore('events', { keyPath: 'id' }).createIndex('productId', 'productId');
      d.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
      d.createObjectStore('meta');
      d.createObjectStore('future', { keyPath: 'id' });
    } });
    await db.put('products', { id: 'p1', name: 'Мед' });
    if (marker !== undefined) await db.put('meta', marker, '__compat');
    db.close();
  };

  it('новіша база без позначки: лише читання, без порожнього екрана й без записів', async () => {
    await newer(undefined);
    expect((await loadAll()).products).toHaveLength(1);
    expect(komoraStorage()).toEqual({ access: 'read', reason: 'not-guaranteed' });
    await expect(product('Чай')).rejects.toMatchObject({ name: 'UpdateRequired' });
    await expect(setMeta('x', 1)).rejects.toMatchObject({ name: 'UpdateRequired' });
    await _reset();
    const raw = await openDB(DB);
    expect(await raw.count('products')).toBe(1);
    expect(await raw.count('outbox')).toBe(0);
    raw.close();
  });

  it('новіша база з коректною позначкою level 1 — повний доступ; level 2 — лише читання', async () => {
    await newer({ version: 2, level: 1 });
    await loadAll();
    expect(komoraStorage().access).toBe('full');
    await newer({ version: 2, level: 2 });
    await loadAll();
    expect(komoraStorage()).toEqual({ access: 'read', reason: 'newer-level' });
  });

  it('новіша база з іншою будовою: зрозуміла помилка UpdateRequired замість VersionError', async () => {
    await _reset();
    await wipe();
    const db = await openDB(DB, 3, { upgrade(d) { d.createObjectStore('products', { keyPath: 'uid' }); } });
    db.close();
    await expect(loadAll()).rejects.toMatchObject({ name: 'UpdateRequired', reason: 'local-structure' });
  });
});

describe('плашка', () => {
  const base = { update: 'none', storageEvent: '', localAccess: 'full', coreAccess: 'full', writeBlockedBy: '', held: 0, heldReason: '' };
  it('нічого не сталося — плашки немає', () => expect(noticeOf('Комора', base)).toBeNull());
  it('нова версія — «Є нова версія. Оновити» лише з дотику', () => {
    expect(noticeOf('Комора', { ...base, update: 'ready' })).toMatchObject({ text: 'Є нова версія', action: 'update', button: 'Оновити' });
  });
  it('оновлено в іншій вкладці — пропонує перезавантажити, а не перезавантажує', () => {
    expect(noticeOf('Комора', { ...base, update: 'reload' })).toMatchObject({ action: 'reload' });
    expect(noticeOf('Комора', { ...base, storageEvent: 'versionchange' })).toMatchObject({ action: 'reload' });
  });
  it('стара вкладка блокує — просить закрити', () => {
    expect(noticeOf('Комора', { ...base, storageEvent: 'blocked' }).text).toMatch(/Закрийте інші вкладки/);
  });
  it('зміни чекають оновлення або відправки', () => {
    expect(noticeOf('Комора', { ...base, held: 2, heldReason: 'unknown-kind' }).text).toBe('2 зміни чекають оновлення');
    expect(noticeOf('Комора', { ...base, held: 5, heldReason: 'empty-where' }).text).toBe('5 змін чекають відправки');
  });
  it('таблиця вимагає новішого ядра — зміни лишаються тут', () => {
    expect(noticeOf('Комора', { ...base, writeBlockedBy: '1.14.0', update: 'ready' })).toMatchObject({ text: 'Потрібне оновлення', action: 'update' });
  });
  it('база лише для читання', () => {
    expect(noticeOf('Комора', { ...base, localAccess: 'read' }).small).toMatch(/лише переглядати/);
  });
});

describe('текст стану відправки', () => {
  it('heldText', async () => {
    const { heldText } = await import('../src/notice.js');
    expect(heldText(1, 'unknown-kind')).toBe('Відправлено не все: 1 зміна чекає оновлення застосунку');
    expect(heldText(3, 'empty-where')).toMatch(/^Відправлено не все: 3 зміни чекають відправки/);
  });
});
