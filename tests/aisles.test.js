import { describe, it, expect } from 'vitest';
import { aisleOf, aisleOrder, moveAisle, groupByAisle, sortByAisle, AISLES } from '../src/core/aisles.js';

const P = (id, icon, aisle = '') => ({ product: { id, icon, aisle } });

describe('відділи магазину', () => {
  it('відділ за іконкою, свій вибір має перевагу', () => {
    expect(aisleOf({ icon: 'tomato' })).toBe('produce');
    expect(aisleOf({ icon: 'apple' })).toBe('produce');
    expect(aisleOf({ icon: 'paprika' })).toBe('spices');
    expect(aisleOf({ icon: 'canned_tuna' })).toBe('grocery');
    expect(aisleOf({ icon: 'cart' })).toBe('other');
    expect(aisleOf({ icon: 'mixed_berries', aisle: 'produce' })).toBe('produce');
    expect(aisleOf({ icon: 'milk', aisle: 'nonsense' })).toBe('dairy');
  });
  it('порядок: збережений, решта в кінець', () => {
    expect(aisleOrder(null)).toEqual(AISLES.map((a) => a.id));
    const o = aisleOrder(['dairy', 'x', 'dairy', 'produce']);
    expect(o.slice(0, 2)).toEqual(['dairy', 'produce']);
    expect(o).toHaveLength(AISLES.length);
    expect(moveAisle(null, 'bread', -1).slice(0, 2)).toEqual(['bread', 'produce']);
    expect(moveAisle(null, 'produce', -1)[0]).toBe('produce');
  });
  it('групує в порядку відділів і зберігає порядок усередині', () => {
    const g = groupByAisle([P('a', 'milk'), P('b', 'tomato'), P('c', 'egg')], ['dairy']);
    expect(g.map((x) => x.id)).toEqual(['dairy', 'produce']);
    expect(g[0].items.map((x) => x.product.id)).toEqual(['a', 'c']);
    expect(sortByAisle([P('a', 'milk'), P('b', 'tomato'), P('c', 'egg')], null).map((x) => x.product.id)).toEqual(['b', 'a', 'c']);
  });
});
