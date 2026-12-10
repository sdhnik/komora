import { describe, it, expect } from 'vitest';
import { replay, buildWeek } from '../src/core/model.js';
import { cookUsage, deductMode, parseCooklog } from '../src/core/cooklog.js';

// Списання приготованого в Печі (Комора 0.25, з COOK.deductFrom = 2026-12-11).
const feta = { id: 'feta', name: 'Фета', packType: 'pack', packSize: 200, unit: 'g', daysPerPack: 7, storage: 'fridge', shelfLifeDays: 7 };
const bulgur = { id: 'bulgur', name: 'Булгур', packType: 'pack', packSize: 500, unit: 'g', daysPerPack: 14, storage: 'cupboard' };
const eggs = { id: 'eggs', name: 'Яйця', packType: 'piece', packSize: 10, unit: 'pcs', gramsPerPiece: 55, perWeek: 7, storage: 'fridge', outsideRecipes: true };
const cookOf = (items) => ({ start: items[0].date, items });

describe('режим списання', () => {
  it('лише для страв → recipe, і поза стравами → mixed, без грамів або поза рецептами → null', () => {
    expect(deductMode(bulgur, ['bulgur'])).toBe('recipe');
    expect(deductMode(eggs, new Set(['eggs']))).toBe('mixed');
    expect(deductMode({ ...eggs, gramsPerPiece: undefined }, ['eggs'])).toBe(null);
    expect(deductMode(bulgur, [])).toBe(null);
  });
});

describe('товар лише для страв', () => {
  const ev = [{ id: 'b1', productId: 'bulgur', date: '2026-12-13', type: 'bought', value: '1' }];
  it('не тане з часом: залишок = куплене − приготоване', () => {
    const cook = cookOf([{ date: '2026-12-14', amount: 80, recipeId: 'tabbouleh' }, { date: '2026-12-17', amount: 80, recipeId: 'tabbouleh' }]);
    const st = replay(bulgur, ev, '2026-12-30', cook, 'recipe');
    expect(st.stock).toBeCloseTo(340);
    expect(st.history.filter((e) => e.type === 'cooked')).toHaveLength(2);
    // без режиму — як раніше: тане за швидкістю
    expect(replay(bulgur, ev, '2026-12-30', cook).stock).toBeLessThan(340);
  });
  it('готування до дати списання не списується', () => {
    const early = [{ id: 'b0', productId: 'bulgur', date: '2026-12-01', type: 'bought', value: '1' }];
    const cook = cookOf([{ date: '2026-12-05', amount: 100, recipeId: 'x' }]);
    const legacy = replay(bulgur, early, '2026-12-11').stock;
    expect(replay(bulgur, early, '2026-12-20', cook, 'recipe').stock).toBeCloseTo(legacy);
  });
  it('швидкопсувне після терміну — зіпсоване, свіжа партія лишається', () => {
    const fev = [
      { id: 'f1', productId: 'feta', date: '2026-12-13', type: 'bought', value: '1' },
      { id: 'f2', productId: 'feta', date: '2026-12-18', type: 'bought', value: '1' },
    ];
    const cook = cookOf([{ date: '2026-12-14', amount: 150, recipeId: 'salad' }]);
    expect(replay(feta, fev, '2026-12-20', cook, 'recipe').stock).toBeCloseTo(250);
    const st = replay(feta, fev, '2026-12-21', cook, 'recipe');
    expect(st.stock).toBeCloseTo(200);
    expect(st.history.some((e) => e.type === 'spoiled' && e.date === '2026-12-21')).toBe(true);
    // готування бере зі старшої партії
    const cook2 = cookOf([{ date: '2026-12-19', amount: 100, recipeId: 'salad' }]);
    expect(replay(feta, fev, '2026-12-21', cook2, 'recipe').stock).toBeCloseTo(200);
  });
  it('все приготували → 0 і день нуля', () => {
    const cook = cookOf([{ date: '2026-12-15', amount: 600, recipeId: 'x' }]);
    const st = replay(bulgur, ev, '2026-12-20', cook, 'recipe');
    expect(st.stock).toBe(0);
    expect(st.zeroAt).toBe('2026-12-15');
  });
  it('перевірка й «закінчилось» лишаються головними', () => {
    const more = ev.concat([{ id: 'r1', productId: 'bulgur', date: '2026-12-16', type: 'ranOut' }]);
    const cook = cookOf([{ date: '2026-12-14', amount: 80, recipeId: 'x' }]);
    expect(replay(bulgur, more, '2026-12-20', cook, 'recipe').stock).toBe(0);
  });
});

describe('товар і поза стравами', () => {
  it('списується готування, а з часом тане лише частина поза стравами', () => {
    const ev = [{ id: 'e1', productId: 'eggs', date: '2026-12-13', type: 'bought', value: '1' }];
    const log = [parseCooklog({ id: 'c1', at: '2026-12-14T08:00:00', recipeId: 'omelette', used: 'eggs=110' })];
    const usage = cookUsage(log, [eggs]);
    const cook = { start: usage.start, items: usage.byProduct.get('eggs') };
    expect(cook.items[0].recipeId).toBe('omelette');
    const st = replay(eggs, ev, '2026-12-15', cook, 'mixed');
    // 10 штук − 2 в омлет − (1/день − готування/14 днів) × 2 дні
    const rOut = 1 - 2 / 14;
    expect(st.stock).toBeCloseTo(10 - 2 - rOut * 2);
  });
});

describe('buildWeek', () => {
  it('товар страв списується за меню з Печі', () => {
    const ev = [{ id: 'b1', productId: 'bulgur', date: '2026-12-13', type: 'bought', value: '1' }];
    const log = [parseCooklog({ id: 'c1', at: '2026-12-14T08:00:00', recipeId: 't', used: 'bulgur=100' })];
    const w = buildWeek([bulgur], ev, { shoppingDay: 7, bufferDays: 1 }, '2026-12-20', cookUsage(log, [bulgur]), { inRecipes: ['bulgur'], inMenu: ['bulgur'], dishesWithDay: 1 });
    expect(w.items[0].state.stock).toBeCloseTo(400);
  });
});

describe('морозилка', () => {
  const mince = { id: 'mince', name: 'Фарш', packType: 'pack', packSize: 500, unit: 'g', daysPerPack: 7, storage: 'fridge', shelfLifeDays: 2, freezable: true };
  const ev = [{ id: 'm1', productId: 'mince', date: '2026-12-13', type: 'bought', value: '1' }];
  it('заморожене не псується, а розморожене живе 2 дні', () => {
    const cook = cookOf([
      { date: '2026-12-14', amount: 300, recipeId: 'kofta' },
      { date: '2026-12-15', amount: 200, freeze: true },
    ]);
    const st = replay(mince, ev, '2026-12-30', cook, 'recipe');
    expect(st.stock).toBeCloseTo(200);
    expect(st.frozen).toEqual([{ u: 200, since: '2026-12-15' }]);
    expect(st.history.some((e) => e.type === 'spoiled')).toBe(false);
    expect(st.history.some((e) => e.type === 'frozen')).toBe(true);
    // приготували з морозилки 150 г 30-го: решта 50 г живе 30-го й 31-го, 1-го — зіпсувалось
    const cook2 = cookOf([...cook.items, { date: '2026-12-30', amount: 150, recipeId: 'kofta' }]);
    expect(replay(mince, ev, '2026-12-31', cook2, 'recipe').stock).toBeCloseTo(50);
    expect(replay(mince, ev, '2027-01-01', cook2, 'recipe').stock).toBe(0);
  });
  it('без заморожування залишок фаршу псується', () => {
    const cook = cookOf([{ date: '2026-12-14', amount: 300, recipeId: 'kofta' }]);
    expect(replay(mince, ev, '2026-12-16', cook, 'recipe').stock).toBe(0);
  });
  it('свіже береться раніше за заморожене', () => {
    const ev2 = ev.concat([{ id: 'm2', productId: 'mince', date: '2026-12-20', type: 'bought', value: '1' }]);
    const cook = cookOf([
      { date: '2026-12-15', amount: 500, freeze: true },
      { date: '2026-12-21', amount: 300, recipeId: 'kofta' },
    ]);
    const st = replay(mince, ev2, '2026-12-21', cook, 'recipe');
    expect(st.frozen[0].u).toBeCloseTo(500);
    expect(st.stock).toBeCloseTo(700);
  });
});
