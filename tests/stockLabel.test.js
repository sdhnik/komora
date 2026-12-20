import { describe, it, expect } from 'vitest';
import { stockLabel } from '../src/ui/format.js';

// Картка товару: «Удома ≈ …» (20 грудня).
describe('скільки вдома', () => {
  const pack = { packType: 'pack', packSize: 200, unit: 'g' };
  it('упаковки й кількість', () => {
    expect(stockLabel(pack, 300)).toBe('≈ 1,5 пачки · 300 г');
    expect(stockLabel(pack, 400)).toBe('≈ 2 пачки · 400 г');
    expect(stockLabel({ packType: 'tray', packSize: 1, unit: 'kg' }, 2.5)).toBe('≈ 2,5 лотка · 2,5 кг');
  });
  it('менше пів упаковки — лише кількість', () => {
    expect(stockLabel(pack, 60)).toBe('≈ 60 г');
    expect(stockLabel({ packType: 'loaf', packSize: 1, unit: 'pcs' }, 0.3)).toBe('менше половини');
  });
  it('поштучно й на вагу', () => {
    expect(stockLabel({ packType: 'piece', packSize: 1, unit: 'pcs' }, 3.4)).toBe('≈ 3 шт');
    expect(stockLabel({ packType: 'weight', packSize: 500, unit: 'kg' }, 0.65)).toBe('≈ 650 г');
  });
  it('невідомо або закінчилось — нічого', () => {
    expect(stockLabel(pack, null)).toBeNull();
    expect(stockLabel(pack, 0)).toBeNull();
  });
});

it('лоток яєць: менше половини — штуками', () => {
  expect(stockLabel({ packType: 'tray', packSize: 10, unit: 'pcs' }, 4.2)).toBe('≈ 4 шт');
});
