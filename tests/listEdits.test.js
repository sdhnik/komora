import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { applyListEdits, editsOf, withEdit } from '../src/core/listEdits.js';
import { loadAll, saveListEdit, pendingCount, importBackup, exportBackup, _reset } from '../src/db.js';

const W = '2026-12-28';
const T1 = '2026-12-26T18:00:00.000Z';
const T2 = '2026-12-27T10:00:00.000Z';
const item = (id, extra = {}) => ({ product: { id, name: id, packSize: 1 }, state: { stock: 1 }, packs: 1, ...extra });
const week = () => {
  const rice = item('rice', { packs: 1, plan: { ids: ['r1'], pack: { size: 1 } } });
  const cucumber = item('cucumber', { packs: 6 });
  const pepper = item('pepper', { packs: 3, covered: true });
  const crepes = item('crepes');
  return { items: [rice, cucumber, pepper, crepes], list: [rice, cucumber], offMenu: [crepes] };
};
const ids = (l) => l.map((x) => x.product.id);
const edit = (...patches) => editsOf(patches.reduce((s, [id, p, at = T1]) => withEdit(s, W, id, p, at), null), W);

describe('ручні зміни Списку', () => {
  it('без змін Список той самий', () => {
    const w = applyListEdits(week(), {}, []);
    expect(ids(w.list)).toEqual(['rice', 'cucumber']);
    expect(w.list[1].packs).toBe(6);
    expect(w.hidden).toEqual([]);
    expect(ids(w.offMenu)).toEqual(['crepes']);
  });

  it('прибирає замовлене Піччю й повертає з тією самою кількістю', () => {
    const w = applyListEdits(week(), edit(['rice', { hide: true }]), []);
    expect(ids(w.list)).toEqual(['cucumber']);
    expect(ids(w.hidden)).toEqual(['rice']);
    expect(ids(applyListEdits(week(), edit(['rice', { hide: true }], ['rice', { hide: null }]), []).list)).toEqual(['rice', 'cucumber']);
  });

  it('додає товар, якого вдома нібито досить, і товар поза меню', () => {
    const w = applyListEdits(week(), edit(['pepper', { add: true }], ['crepes', { add: true, packs: 2 }]), []);
    expect(ids(w.list)).toEqual(['rice', 'cucumber', 'pepper', 'crepes']);
    expect(w.list.map((x) => x.packs)).toEqual([1, 6, 1, 2]);
    expect(w.offMenu).toEqual([]);
  });

  it('міняє кількість і не чіпає залишку', () => {
    const w = applyListEdits(week(), edit(['cucumber', { packs: 12 }]), []);
    expect(w.list[1].packs).toBe(12);
    expect(w.list[1].state.stock).toBe(1);
  });

  it('покупка виконує зміну, скасована покупка повертає її', () => {
    const buy = { id: 'b1', type: 'bought', productId: 'pepper', date: '2026-12-27', createdAt: T2 };
    const e = edit(['pepper', { add: true }]);
    expect(ids(applyListEdits(week(), e, [buy]).list)).not.toContain('pepper');
    expect(ids(applyListEdits(week(), e, [buy, { id: 'u', type: 'undone', productId: 'pepper', value: 'b1' }]).list)).toContain('pepper');
    expect(ids(applyListEdits(week(), edit(['pepper', { add: true }, '2026-12-27T11:00:00.000Z']), [buy]).list)).toContain('pepper');
  });

  it('зміни іншого тижня не діють і не накопичуються', () => {
    const old = withEdit(null, '2026-12-21', 'rice', { hide: true }, T1);
    expect(editsOf(old, W)).toEqual({});
    expect(withEdit(old, W, 'pepper', { add: true }, T1).items).toEqual({ pepper: { add: true, at: T1 } });
  });

  it('доданий, а потім прибраний товар ніде не лишається', () => {
    const w = applyListEdits(week(), edit(['pepper', { add: true }], ['pepper', { hide: true, add: null }]), []);
    expect(ids(w.list)).not.toContain('pepper');
    expect(w.hidden).toEqual([]);
  });
});

describe('ручні зміни Списку в базі', () => {
  beforeEach(async () => { await _reset(); indexedDB.deleteDatabase('hospoda-komora'); });

  it('не створюють подій і нічого не ставлять у чергу на таблицю', async () => {
    await saveListEdit(W, 'rice', { hide: true });
    await Promise.all([saveListEdit(W, 'cucumber', { packs: 11 }), saveListEdit(W, 'cucumber', { packs: 12 })]);
    const d = await loadAll();
    expect(d.listEdits.items.rice.hide).toBe(true);
    expect(d.listEdits.items.cucumber.packs).toBe(12);
    expect(d.events).toEqual([]);
    expect(await pendingCount()).toBe(0);
  });

  it('відновлення з копії їх прибирає', async () => {
    const copy = await exportBackup();
    await saveListEdit(W, 'rice', { hide: true });
    await importBackup(copy);
    expect((await loadAll()).listEdits).toBeNull();
  });
});
