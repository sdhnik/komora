import { describe, it, expect } from 'vitest';
import { parseGemini, readLabelPhoto } from '../src/core/labelPhoto.js';

const reply = (obj) => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(obj) }] } }] });

describe('фото етикетки', () => {
  it('розбирає відповідь Gemini', () => {
    const r = parseGemini(reply({ found: true, kcal100: 119.4, protein100: 17.6, carbs100: 0.8, fat100: 5, name: 'Quark 5%', netAmount: 275, netUnit: 'g' }));
    expect(r).toEqual({ kcal100: 119, protein100: 17.6, carbs100: 0.8, fat100: 5, name: 'Quark 5%', size: 275, unit: 'g' });
  });
  it('null, якщо таблиці немає або все порожнє', () => {
    expect(parseGemini(reply({ found: false, kcal100: null, protein100: null, carbs100: null, fat100: null }))).toBeNull();
    expect(parseGemini(reply({ found: true, kcal100: null, protein100: null, carbs100: null, fat100: null }))).toBeNull();
    expect(parseGemini({})).toBeNull();
  });
  it('без ключа — зрозуміла помилка', async () => {
    await expect(readLabelPhoto('x', '')).rejects.toThrow(/ключа/);
  });
  it('шле фото з ключем і розбирає відповідь', async () => {
    let sent;
    const fetcher = async (url, opts) => { sent = { url, opts }; return { ok: true, status: 200, json: async () => reply({ found: true, kcal100: 50, protein100: 1, carbs100: 2, fat100: 3 }) }; };
    const r = await readLabelPhoto('AAA', 'k1', fetcher);
    expect(r.kcal100).toBe(50);
    expect(sent.opts.headers['x-goog-api-key']).toBe('k1');
    expect(JSON.parse(sent.opts.body).contents[0].parts[0].inline_data.data).toBe('AAA');
  });
  it('поганий ключ і ліміт', async () => {
    const f = (status) => async () => ({ ok: false, status, json: async () => ({}) });
    await expect(readLabelPhoto('x', 'k', f(400))).rejects.toThrow(/ключ/);
    await expect(readLabelPhoto('x', 'k', f(429))).rejects.toThrow(/ліміт/);
  });
});
