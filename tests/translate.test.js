import { describe, it, expect } from 'vitest';
import { foreignNames, foreignLine } from '../src/core/translate.js';

describe('назви для магазину', () => {
  it('за назвою точніше, ніж за іконкою', () => {
    expect(foreignNames({ name: 'Перець чорний мелений', icon: 'spices' }).en).toBe('Black pepper');
    expect(foreignNames({ name: 'Грецький йогурт', icon: 'yogurt' }).el).toBe('Στραγγιστό γιαούρτι');
    expect(foreignNames({ name: 'Йогурт', icon: 'yogurt' }).en).toBe('Yogurt');
    expect(foreignNames({ name: 'Арахісова паста', icon: 'nuts' }).en).toBe('Peanut butter');
  });
  it('невідомий товар — порожньо', () => {
    expect(foreignNames({ name: 'Щось', icon: 'cart' })).toBeNull();
    expect(foreignLine({ name: 'Щось', icon: 'cart' })).toBe('');
  });
});

describe('свої назви', () => {
  it('замінюють словник, порожні — ні', () => {
    expect(foreignLine({ name: 'Молоко', icon: 'milk', nameEn: 'Lactose-free milk', nameEl: '' })).toBe('Lactose-free milk · Γάλα');
    expect(foreignLine({ name: 'Щось', icon: 'cart', nameEl: 'Κάτι' })).toBe('Κάτι');
  });
});
