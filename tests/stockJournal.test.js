// FAM-061: залишки Комори за спільним з Піччю й ядром журналом. Рядки таблиці — у будь-якому порядку.
import { describe, it, expect } from 'vitest';
import journal from './fixtures/stock-journal.json';
import { replay as coreReplay } from 'hospoda-core/stock';
import { replay, cookOf } from '../src/core/model.js';
import { cookUsage, deductMode, parseCooklog } from '../src/core/cooklog.js';
import { parseEvent, parseProduct } from '../src/sync.js';

const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const shuffled = (list, seed) => { const R = rng(seed); return list.map((x) => [R(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x); };
const products = journal.products.map(parseProduct);
const freezer = journal.freezer.filter((f) => f.status === 'frozen').map((f) => ({ ...f, grams: Number(f.grams) }));
const usage = cookUsage(journal.cooklog.map(parseCooklog), products, freezer);
const orders = Array.from({ length: 20 }, (_, i) => (i ? shuffled(journal.events, i) : [...journal.events].reverse()).map(parseEvent));
const sorted = [...journal.events].sort((a, b) => Number(a.seq) - Number(b.seq)).map(parseEvent);

describe('спільний журнал запасів', () => {
  it.each(Object.keys(journal.expected))('на %s: без термінів понад 10 днів і упаковок — як у Комори 0.34', (date) => {
    for (const events of orders) for (const [id, want] of Object.entries(journal.expected[date])) {
      const p = products.find((x) => x.id === id);
      const st = coreReplay(p, events, date, cookOf(usage, id), deductMode(p, journal.inRecipes));
      if (want.stock === null) expect(st.stock).toBe(null); else expect(st.stock, id).toBeCloseTo(want.stock, 5);
      expect(st.rate, id).toBeCloseTo(want.rate, 5);
    }
  });
  it.each(Object.keys(journal.expected))('на %s: з термінами й упаковками порядок рядків не впливає', (date) => {
    for (const p of products) {
      const state = (events) => replay(p, events, date, cookOf(usage, p.id), deductMode(p, journal.inRecipes));
      const want = state(sorted);
      for (const events of orders) expect(state(events)).toEqual(want);
    }
  });
});
