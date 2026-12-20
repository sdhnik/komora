import { describe, it, expect } from 'vitest';
import { currentCode, labelMap, labelOf, withLabel, useCode, dropCode } from '../src/core/nutrition.js';
import { buildWeek, buyDaysOf } from '../src/core/model.js';
import { DEFAULT_SETTINGS } from '../src/core/constants.js';

const apply = (p, patch) => ({ ...p, ...patch });
// Товар до ядра 1.8: два коди, цифри без прив'язки
const old = { id: 'y', name: 'Йогурт', barcode: '111,222', kcal100: 60, protein100: 10, carbs100: 4, fat100: 0.5 };

describe('етикетка кожного штрихкоду', () => {
  it('старі цифри належать першому коду', () => {
    expect(currentCode(old)).toBe('111');
    expect(labelOf(old, '111').kcal100).toBe(60);
    expect(labelOf(old, '222')).toBeNull();
  });

  it('нова марка зі своєю етикеткою стає поточною, стара зберігається', () => {
    const p = apply(old, withLabel(old, '222', { kcal100: 95, protein100: 8, carbs100: 6, fat100: 4 }, { name: 'Lidl', packSize: 500 }));
    expect(p.kcal100).toBe(95);
    expect(currentCode(p)).toBe('222');
    expect(labelOf(p, '111').kcal100).toBe(60);
    expect(labelOf(p, '222')).toMatchObject({ name: 'Lidl', kcal100: 95, packSize: 500 });
  });

  it('купили першу марку: цифри товару повертаються до неї', () => {
    const p = apply(old, withLabel(old, '222', { kcal100: 95 }, {}));
    const back = apply(p, useCode(p, '111'));
    expect(back.kcal100).toBe(60);
    expect(back.codeNow).toBe('111');
    expect(useCode(back, '111')).toBeNull(); // уже поточна
  });

  it('код без етикетки нічого не змінює', () => {
    const p = { ...old, barcode: '111,222,333' };
    expect(useCode(p, '333')).toBeNull();
  });

  it('етикетка іншої марки без makeCurrent не чіпає цифри товару', () => {
    const p = apply(old, withLabel(old, '222', { kcal100: 95 }, { makeCurrent: false }));
    expect(p.kcal100).toBe(60);
    expect(currentCode(p)).toBe('111');
    expect(labelOf(p, '222').kcal100).toBe(95);
  });

  it('видалення поточного коду не приписує цифри іншому', () => {
    const p = apply(old, dropCode(old, '111'));
    expect(p.barcode).toBe('222');
    expect(p.kcal100).toBe(60);
    expect(currentCode(p)).toBeNull();
    expect(labelMap(p)).toEqual({});
  });

  it('правка без коду оновлює етикетку поточної марки', () => {
    const p = apply(old, withLabel(old, null, { kcal100: 62 }));
    expect(labelOf(p, '111').kcal100).toBe(62);
  });
});

describe('купую й одразу з’їдаю', () => {
  const bun = { id: 'c', name: 'Сінабон', packType: 'piece', packSize: 1, unit: 'pcs', perWeek: 1, storage: 'cupboard', buyDays: '6' };
  const ev = (date, type) => ({ id: `${date}${type}`, productId: 'c', date, type, value: type === 'bought' ? '1' : null });
  const week = (today, events = []) => buildWeek([bun], events, { ...DEFAULT_SETTINGS }, today);

  it('дні тижня', () => expect(buyDaysOf(bun)).toEqual([6]));
  it('у списку лише в суботу', () => {
    expect(week('2026-12-05').list.map((x) => x.product.id)).toEqual(['c']); // субота
    expect(week('2026-12-06').list).toEqual([]); // неділя
    expect(week('2026-12-04').list).toEqual([]); // п'ятниця
  });
  it('після покупки зникає', () => {
    expect(week('2026-12-05', [ev('2026-12-05', 'bought')]).list).toEqual([]);
    expect(week('2026-12-12', [ev('2026-12-05', 'bought')]).list).toHaveLength(1);
  });
  it('без перевірки й окремою групою в Запасах', () => {
    const w = week('2026-12-05', [ev('2026-11-20', 'added')]);
    expect(w.check).toEqual([]);
    expect(w.groups.eat).toHaveLength(1);
    expect(w.groups.unknown).toEqual([]);
  });
});

describe('побутовий товар без етикетки (20 грудня)', () => {
  it('штрихкод зберігається без калорій, товар лишається без цифр', () => {
    const paste = { id: 'tp', name: 'Зубна паста', icon: 'lotion', barcode: '' };
    const p = apply(paste, withLabel(paste, '5900000000001', {}, { name: 'Colgate' }));
    expect(p.barcode).toBe('5900000000001');
    expect(labelOf(p, '5900000000001')).toEqual({ name: 'Colgate' });
    expect(p.kcal100).toBeUndefined();
    expect(currentCode(p)).toBe('5900000000001');
  });
});
