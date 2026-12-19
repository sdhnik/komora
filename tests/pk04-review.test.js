// PK-04 крок 2, незалежне рев'ю: зауваження 4 і 6 для Комори. Усі дані синтетичні.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { openDB } from 'idb';
import { createHospoda, setToken } from 'hospoda-core';
import { KOMORA_TABS } from '../src/hospoda.js';
import { readOutbox, _reset } from '../src/db.js';
import { handOver, localHold, planLocal } from '../src/sync.js';
import { fakeGoogle } from './fakeGoogle.js';

const DB = 'hospoda-komora';
const wipe = () => new Promise((ok) => { const r = indexedDB.deleteDatabase(DB); r.onsuccess = r.onerror = r.onblocked = () => ok(); });
let h;

beforeEach(async () => {
  if (h) await h.signOut();
  await _reset();
  await wipe();
  h = createHospoda({ app: 'komora', fetchFn: fakeGoogle().fetch, tabs: KOMORA_TABS });
  await h.init();
  await h.signOut();
  await setToken('t1');
  await h.signIn();
  await h.connect();
});

describe('зауваження 4: база лише для читання — нічого не передаємо ядру', () => {
  it('handOver кидає UpdateRequired до першої зміни черги ядра; повтор не дублює', async () => {
    const db = await openDB(DB, 2, { upgrade(d) {
      d.createObjectStore('products', { keyPath: 'id' });
      d.createObjectStore('events', { keyPath: 'id' }).createIndex('productId', 'productId');
      d.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
      d.createObjectStore('meta');
    } });
    await db.add('outbox', { kind: 'event', data: { id: 'e1', productId: 'p1', type: 'bought', date: '2026-12-19' } });
    db.close(); // новіша база без позначки → лише читання

    for (let i = 0; i < 3; i++) {
      await expect(handOver(h)).rejects.toMatchObject({ name: 'UpdateRequired' });
      expect((await h.status()).pending).toBe(0);
    }
    expect(await readOutbox()).toHaveLength(1); // нічого не втрачено
  });
});

describe('зауваження 6: контракт версій локальної черги', () => {
  it('запис без версії і v:1 — сумісні; відомий kind з невідомою версією чекає', () => {
    expect(localHold({ kind: 'event', data: { id: 'e1' } })).toBe('');
    expect(localHold({ kind: 'event', v: 1, data: { id: 'e1' } })).toBe('');
    expect(localHold({ kind: 'event', v: 2, data: { id: 'e1' } })).toBe('newer-format');
    expect(localHold({ kind: 'product', v: '2', data: { id: 'p1' } })).toBe('newer-format');
    expect(localHold({ kind: 'request', v: 'x', data: { id: 'r1' } })).toBe('newer-format');
    const plan = planLocal([{ seq: 1, kind: 'event', data: { id: 'a' } }, { seq: 2, kind: 'event', v: 2, data: { id: 'b' } }, { seq: 3, kind: 'event', data: { id: 'c' } }]);
    expect(plan.ready.map((o) => o.seq)).toEqual([1]);
    expect(plan.reason).toBe('newer-format');
  });

  it('відомий kind з v:2 не передається й не видаляється', async () => {
    await readOutbox(); // створити базу цієї версії
    await _reset();
    const db = await openDB(DB);
    await db.add('outbox', { kind: 'event', v: 2, data: { id: 'e2', productId: 'p1', type: 'bought', date: '2026-12-19', futureField: 1 } });
    db.close();
    await _reset();
    const r = await handOver(h);
    expect(r).toEqual({ handed: 0, held: 1, heldReason: 'newer-format' });
    expect(await readOutbox()).toHaveLength(1);
    expect((await h.status()).pending).toBe(0);
  });
});
