import { describe, it, expect } from 'vitest';
import { TYPICAL, typicalFields, codesOf, findByCode, withCode, withoutCode, parseOff, fetchOff, sizeInUnit, labelTodo, recipeUseOf, suggestProducts, nutritionLine, offIcon } from '../src/core/nutrition.js';
import { cookUsage } from '../src/core/cooklog.js';

const P = (o) => ({ id: o.name, unit: 'g', packSize: 500, archived: false, deleted: false, ...o });

describe('штрихкоди', () => {
  it('кілька кодів на товар, один код — один товар', () => {
    const a = P({ name: 'Молоко', barcode: '111, 222' });
    const b = P({ name: 'Кефір', barcode: '' });
    expect(codesOf(a)).toEqual(['111', '222']);
    expect(findByCode([a, b], '222')).toBe(a);
    expect(findByCode([a, b], '333')).toBeNull();
    expect(findByCode([{ ...a, deleted: true }], '111')).toBeNull();
    expect(withCode(b, '4820 000')).toBe('4820000');
    expect(withCode(a, '111')).toBe('111, 222');
    expect(withoutCode(a, '111')).toBe('222');
  });
});

describe('типові значення', () => {
  it('за іконкою; для штучного — вага штуки', () => {
    expect(typicalFields(P({ name: 'Яйця', icon: 'egg', unit: 'pcs' }))).toMatchObject({ kcal100: 143, gramsPerPiece: 55, nutritionSource: 'typical' });
    expect(typicalFields(P({ name: 'Броколі', icon: 'broccoli' })).gramsPerPiece).toBeUndefined();
    expect(typicalFields(P({ name: 'Йогурт', icon: 'yogurt' }))).toBeNull();
    for (const t of Object.values(TYPICAL)) expect(t.kcal).toBeGreaterThanOrEqual(0);
  });

  it('що заповнити: типові окремо, решта — спершу з рецептів', () => {
    const list = [
      P({ name: 'Броколі', icon: 'broccoli' }),
      P({ name: 'Кава', icon: 'coffee' }),
      P({ name: 'Сир', icon: 'cheese' }),
      P({ name: 'Йогурт', icon: 'yogurt', kcal100: 73 }),
      P({ name: 'Старе', icon: 'cheese', archived: true }),
    ];
    const t = labelTodo(list, { Сир: 4 });
    expect(t.total).toBe(4);
    expect(t.done).toBe(1);
    expect(t.typical.map((p) => p.name)).toEqual(['Броколі']);
    expect(t.need.map((x) => x.product.name)).toEqual(['Сир', 'Кава']);
  });

  it('рецепти рахуються без повторів', () => {
    expect(recipeUseOf([{ recipeId: 'a', productId: 'x' }, { recipeId: 'a', productId: 'x' }, { recipeId: 'b', productId: 'x' }, { recipeId: 'b', productId: '' }])).toEqual({ x: 2 });
  });
});

describe('Open Food Facts', () => {
  const json = {
    status: 1,
    product: {
      product_name: 'Йогурт грецький 2%', brands: 'Ферма, Інша',
      nutriments: { 'energy-kcal_100g': 73.4, proteins_100g: 8, carbohydrates_100g: 3.61, fat_100g: 2 },
      product_quantity: '400', product_quantity_unit: 'g',
    },
  };

  it('розбирає відповідь', () => {
    expect(parseOff(json)).toEqual({ name: 'Йогурт грецький 2% · Ферма', kcal100: 73, protein100: 8, carbs100: 3.6, fat100: 2, size: 400, unit: 'g', prepared: false, icon: null });
    expect(parseOff({ status: 0 })).toBeNull();
    const kj = parseOff({ status: 1, product: { product_name: 'X', nutriments: { energy_100g: 418.4 } } });
    expect(kj.kcal100).toBe(100);
    expect(kj.size).toBeNull();
    const kj2 = parseOff({ status: 1, product: { product_name: 'X', nutriments: { 'energy-kj_100g': 836.8 } } });
    expect(kj2.kcal100).toBe(200);
    const coffee = parseOff({ status: 1, product: { product_name: 'Кава', nutriments: { 'energy-kcal_prepared_100g': 2, 'proteins_prepared_100g': 0.1 } } });
    expect(coffee).toMatchObject({ kcal100: 2, protein100: 0.1, prepared: true });
    const empty = parseOff({ status: 1, product: { product_name: 'Кава', nutriments: {} } });
    expect(empty.kcal100).toBeNull();
  });

  it('категорія OFF → іконка й підказка наявного товару', () => {
    expect(offIcon(['en:beverages', 'en:coffees', 'en:ground-coffees'])).toBe('coffee');
    expect(offIcon(['en:dairies', 'en:cheeses', 'en:quarks'])).toBe('cottage_cheese');
    expect(offIcon([])).toBeNull();
    const coffee = { id: 'c', name: 'Кава мелена', icon: 'coffee', unit: 'g', packSize: 250 };
    expect(suggestProducts([coffee], 'Lavazza Qualità Rossa', 2, 'coffee')).toEqual([coffee]);
    expect(suggestProducts([coffee], 'Lavazza Qualità Rossa', 2, null)).toEqual([]);
  });

  it('запит: знайдено, немає, помилка', async () => {
    const ok = await fetchOff('482 0', async (url) => { expect(url).toContain('/product/4820.json'); return { ok: true, status: 200, json: async () => json }; });
    expect(ok.kcal100).toBe(73);
    expect(await fetchOff('1', async () => ({ ok: false, status: 404 }))).toBeNull();
    await expect(fetchOff('1', async () => ({ ok: false, status: 500 }))).rejects.toThrow();
  });

  it('розмір з етикетки в одиницях товару', () => {
    const off = parseOff(json);
    expect(sizeInUnit(off, P({ name: 'a', unit: 'g' }))).toBe(400);
    expect(sizeInUnit(off, P({ name: 'a', unit: 'kg' }))).toBe(0.4);
    expect(sizeInUnit(off, P({ name: 'a', unit: 'ml' }))).toBeNull();
    expect(sizeInUnit(off, P({ name: 'a', unit: 'pcs' }))).toBeNull();
  });

  it('підказує товар за назвою, спершу без етикетки', () => {
    const list = [P({ name: 'Йогурт питний', kcal100: 60 }), P({ name: 'Йогурт грецький' }), P({ name: 'Молоко' })];
    expect(suggestProducts(list, 'Йогурт грецький 2% · Ферма').map((p) => p.name)).toEqual(['Йогурт грецький', 'Йогурт питний']);
  });

  it('рядок для картки', () => {
    expect(nutritionLine(P({ name: 'a', kcal100: 73, protein100: 8, carbs100: 3.6, fat100: 2 }))).toBe('73 ккал · Б 8 · В 3,6 · Ж 2');
    expect(nutritionLine(P({ name: 'a' }))).toBeNull();
  });
});

describe('журнал готування для штучного', () => {
  it('грами стають штуками через вагу штуки', () => {
    const log = [{ date: '2026-12-01', used: [{ productId: 'e', grams: 110 }, { productId: 't', grams: 80 }] }];
    const u = cookUsage(log, [{ id: 'e', unit: 'pcs', gramsPerPiece: 55 }, { id: 't', unit: 'pcs' }]);
    expect(u.byProduct.get('e')).toEqual([{ date: '2026-12-01', amount: 2 }]);
    expect(u.byProduct.has('t')).toBe(false);
  });
});

describe('спеції', () => {
  it('за назвою, інакше середнє', async () => {
    const { typicalFor } = await import('../src/core/nutrition.js');
    expect(typicalFor({ name: 'Імбир мелений', icon: 'spices' }).kcal).toBe(335);
    expect(typicalFor({ name: 'Перець чилі', icon: 'spices' }).kcal).toBe(282);
    expect(typicalFor({ name: 'Перець чорний мелений', icon: 'spices' }).kcal).toBe(251);
    expect(typicalFor({ name: 'Спеції до плову', icon: 'spices' }).kcal).toBe(290);
    expect(typicalFor({ name: 'Перець', icon: 'pepper' }).kcal).not.toBe(251);
  });
});
