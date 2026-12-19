// Розпізнавання таблиці «на 100 г» з фото через Gemini (ключ користувача, зберігається лише на цьому пристрої).

const KEY = 'komora.geminiKey';
export const getGeminiKey = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setGeminiKey = (v) => { try { v ? localStorage.setItem(KEY, v.trim()) : localStorage.removeItem(KEY); } catch {} };
/** Ключ для показу: лише останні 4 символи (PK-03, FAM-099). */
export const maskKey = (k) => (k ? `…${String(k).slice(-4)}` : '');
/** Який ключ зберегти після редагування: порожнє поле не видаляє чинний ключ (видалення — окремою кнопкою). */
export const nextKey = (current, draft) => String(draft || '').trim() || current || '';

export const GEMINI_MODEL = 'gemini-flash-latest';
const URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const PROMPT = `This is a photo of a food package. Find the nutrition table and read the column "per 100 g" (or "per 100 ml").
Return energy in kcal (not kJ), protein, carbohydrate (total, not sugars) and fat (total, not saturates) in grams per 100 g.
Also return the product name as printed (short, in the original language) and the net weight/volume of the package.
Use null for anything you cannot read with confidence. Do not guess.`;

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    found: { type: 'BOOLEAN', description: 'a nutrition table is visible' },
    kcal100: { type: 'NUMBER', nullable: true },
    protein100: { type: 'NUMBER', nullable: true },
    carbs100: { type: 'NUMBER', nullable: true },
    fat100: { type: 'NUMBER', nullable: true },
    name: { type: 'STRING', nullable: true },
    netAmount: { type: 'NUMBER', nullable: true },
    netUnit: { type: 'STRING', enum: ['g', 'ml'], nullable: true },
  },
  required: ['found', 'kcal100', 'protein100', 'carbs100', 'fat100'],
};

/** Зменшує фото до maxSide пікселів і повертає base64 JPEG без префікса. */
export async function shrinkPhoto(file, maxSide = 1600) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);

/** Відповідь Gemini → { kcal100, protein100, carbs100, fat100, name, size, unit } або null, якщо таблиці немає. */
export function parseGemini(json) {
  const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
  let d;
  try { d = JSON.parse(text); } catch { return null; }
  if (!d || d.found === false) return null;
  const out = {
    kcal100: num(d.kcal100) === null ? null : Math.round(d.kcal100),
    protein100: num(d.protein100),
    carbs100: num(d.carbs100),
    fat100: num(d.fat100),
    name: typeof d.name === 'string' && d.name.trim() ? d.name.trim() : null,
    size: num(d.netAmount),
    unit: ['g', 'ml'].includes(d.netUnit) ? d.netUnit : null,
  };
  if (out.size === null || out.unit === null) { out.size = null; out.unit = null; }
  return [out.kcal100, out.protein100, out.carbs100, out.fat100].some((v) => v !== null) ? out : null;
}

/** Фото (base64 JPEG) → дані етикетки. Кидає помилку з людським текстом. */
export async function readLabelPhoto(base64, key = getGeminiKey(), fetcher = globalThis.fetch) {
  if (!key) throw new Error('Немає ключа Gemini: додайте його в налаштуваннях');
  let res;
  try {
    res = await fetcher(URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: base64 } }, { text: PROMPT }] }],
        generationConfig: { responseMimeType: 'application/json', responseSchema: SCHEMA, temperature: 0 },
      }),
    });
  } catch {
    throw new Error('Немає зв’язку з Gemini');
  }
  if (res.status === 400 || res.status === 401 || res.status === 403) throw new Error('Gemini не прийняв ключ: перевірте його в налаштуваннях');
  if (res.status === 429) throw new Error('Gemini: ліміт на сьогодні вичерпано, спробуйте пізніше');
  if (!res.ok) throw new Error(`Gemini: помилка ${res.status}`);
  return parseGemini(await res.json());
}
