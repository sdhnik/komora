import { describe, it, expect } from 'vitest';
import { unlinkedOf, recipeProductsToAdd } from '../src/core/menu.js';

describe('продукти страв без пари в Коморі', () => {
  const rows = [
    { recipeId: 'a', name: 'Халумі', productId: '' },
    { recipeId: 'b', name: 'халумі', productId: '' },
    { recipeId: 'a', name: 'Яйця', productId: 'p1' },
    { recipeId: 'a', name: 'Вода', productId: 'none' },
    { recipeId: 'b', name: 'Картопля', productId: '' },
    { recipeId: 'c', name: 'Кмин', productId: '' },
    { recipeId: '', name: 'Сирота', productId: '' },
  ];
  it('збирає назви без productId, без «none», за кількістю страв', () => {
    expect(unlinkedOf(rows)).toEqual([
      { name: 'Халумі', recipes: 2 },
      { name: 'Картопля', recipes: 1 },
      { name: 'Кмин', recipes: 1 },
    ]);
  });
  it('пропонує лише нові товари, без спецій', () => {
    const products = [{ id: 'x', name: 'картопля' }, { id: 'y', name: 'Старе', deleted: true }];
    const out = recipeProductsToAdd(unlinkedOf(rows), products, (n) => n === 'Кмин');
    expect(out.map((x) => x.name)).toEqual(['Халумі']);
  });
});
