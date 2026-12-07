import { describe, it, expect } from 'vitest';
import { storageDefaults, storagePatch } from '../src/core/storage.js';
import { guessProduct } from '../src/core/catalog.js';

describe('зберігання за іконкою', () => {
  it('риба: 2 дні, можна заморозити; у морозилці термін не чіпаємо', () => {
    expect(storageDefaults({ icon: 'fish', storage: 'fridge' })).toEqual({ shelf: 2, freeze: true });
    expect(storageDefaults({ icon: 'fish', storage: 'freezer' })).toEqual({ freeze: true });
  });
  it('квасоля: відкрита упаковка лише для банки', () => {
    expect(storageDefaults({ icon: 'beans', packType: 'jar' })).toEqual({ open: 3 });
    expect(storageDefaults({ icon: 'beans', packType: 'pack' })).toEqual({});
  });
  it('наявний товар: типовий термін холодильника замінюється, власний — ні', () => {
    expect(storagePatch({ icon: 'chicken', storage: 'fridge', shelfLifeDays: 7 })).toEqual({ shelfLifeDays: 3, freezable: true });
    expect(storagePatch({ icon: 'chicken', storage: 'fridge', shelfLifeDays: 5, freezable: false })).toBeNull();
    expect(storagePatch({ icon: 'coconut_milk', storage: 'cupboard', shelfLifeDays: null })).toEqual({ openDays: 3 });
    expect(storagePatch({ icon: 'rice', storage: 'cupboard', shelfLifeDays: null })).toBeNull();
  });
  it('новий товар зі словника отримує термін за іконкою', () => {
    const g = guessProduct('Сметана');
    expect(g.shelfLifeDays).toBe(10); // словник має власний термін
    expect(g.openDays).toBe(5);
  });
});
