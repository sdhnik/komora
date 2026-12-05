import { describe, it, expect } from 'vitest';
import { menuUseOf, menuFilter, menuStatus } from '../src/core/menu.js';
import { buildWeek } from '../src/core/model.js';

const recipes = [
  { id: 'r1', name: 'Шакшука', days: 'пн, ср', active: 'true' },
  { id: 'r2', name: 'Сочевиця', days: '', active: 'true' },
  { id: 'r3', name: 'Стара', days: 'пт', active: 'false' },
  { id: 'r4', name: 'Два етапи', stages: 'тісто|випічка', days: '|сб' },
];
const ingredients = [
  { recipeId: 'r1', productId: 'eggs' },
  { recipeId: 'r1', productId: 'honey', optional: 'true' },
  { recipeId: 'r1', productId: 'none' },
  { recipeId: 'r2', productId: 'lentils' },
  { recipeId: 'r2', productId: 'eggs' },
  { recipeId: 'r3', productId: 'tofu' },
  { recipeId: 'r4', stage: 'тісто', productId: 'flour' },
  { recipeId: 'r4', stage: 'випічка', productId: 'cheese' },
];

describe('menuUseOf', () => {
  const m = menuUseOf(recipes, ingredients);
  it('товари в рецептах і в меню', () => {
    expect(m.inRecipes.sort()).toEqual(['cheese', 'eggs', 'flour', 'honey', 'lentils']);
    expect(m.inMenu.sort()).toEqual(['cheese', 'eggs']);
    expect(m.dishesWithDay).toBe(2);
  });
  it('фільтр: лише товари страв без дня, крім «купую й поза рецептами»', () => {
    const off = menuFilter(m);
    expect(off({ id: 'lentils' })).toBe(true);
    expect(off({ id: 'honey' })).toBe(true);
    expect(off({ id: 'lentils', outsideRecipes: true })).toBe(false);
    expect(off({ id: 'eggs' })).toBe(false);
    expect(off({ id: 'soap' })).toBe(false);
    expect(off({ id: 'tofu' })).toBe(false); // неактивний рецепт не рахується
  });
  it('без жодної страви з днем нічого не ховаємо', () => {
    const empty = menuUseOf([{ id: 'r2', days: '' }], ingredients);
    expect(menuFilter(empty)({ id: 'lentils' })).toBe(false);
    expect(menuFilter(null)({ id: 'lentils' })).toBe(false);
  });
  it('статус для картки', () => {
    expect(menuStatus(m, 'soap')).toBe(null);
    expect(menuStatus(m, 'lentils')).toEqual({ inMenu: false, active: true });
  });
});

describe('buildWeek з меню', () => {
  const p = (id) => ({ id, name: id, packType: 'package', packSize: 1, unit: 'pcs', daysPerPack: 7, storage: 'cupboard' });
  const products = [p('lentils'), p('soap'), p('eggs')];
  const events = products.map((x, i) => ({ id: `e${i}`, date: '2026-11-01', productId: x.id, type: 'bought', value: '1' }));
  const settings = { shoppingDay: 0, bufferDays: 0 };
  it('товар поза меню — в offMenu, не в списку й не в перевірці; «Запаси» бачать усе', () => {
    const w = buildWeek(products, events, settings, '2026-12-05', null, menuUseOf(recipes, ingredients));
    expect(w.list.map((x) => x.product.id).sort()).toEqual(['eggs', 'soap']);
    expect(w.offMenu.map((x) => x.product.id)).toEqual(['lentils']);
    expect(w.check.some((x) => x.product.id === 'lentils')).toBe(false);
    expect(w.groups.now.length).toBe(3);
  });
});
