import { useState } from 'preact/hooks';
import { Head, Ico, Tile } from './components.jsx';
import { ProductPicker } from './ProductPicker.jsx';
import { suggestProducts, sizeInUnit, typicalFor, hasNutrition, isFood } from '../core/nutrition.js';
import { amount } from './format.js';
import { shrinkPhoto, readLabelPhoto, getGeminiKey } from '../core/labelPhoto.js';

const str = (v) => (typeof v === 'number' && Number.isFinite(v) ? String(v).replace('.', ',') : '');
const toNum = (s) => {
  const t = String(s ?? '').trim().replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : NaN;
};
const ROWS = [['kcal100', 'Енергія', 'ккал'], ['protein100', 'Білки', 'г'], ['carbs100', 'Вуглеводи', 'г'], ['fat100', 'Жири', 'г']];

/**
 * Форма етикетки: поживність на 100 г, упаковка, вага штуки і (якщо товар не заданий) вибір товару.
 * off — дані з Open Food Facts або null; target — товар, якщо він уже відомий; fixed — товар не змінюється.
 * onSave({ target | null, newName, fields, brand, codeSize }) — target null і newName означає «новий товар»;
 * brand — назва марки для етикетки штрихкоду, codeSize — розмір упаковки цієї марки в одиницях товару.
 * initial — цифри для старту замість цифр товару (етикетка конкретного штрихкоду); code — штрихкод цієї етикетки;
 * copyFrom — етикетка іншої марки того ж товару, яку можна взяти одним дотиком.
 */
export function LabelForm({ title, sub, off, target, fixed, products, onSave, onClose, onRescan, saveLabel = 'Зберегти', initial, code, copyFrom }) {
  const base = off ?? initial ?? (target && hasNutrition(target) ? target : {});
  const [vals, setVals] = useState(() => Object.fromEntries(ROWS.map(([k]) => [k, str(base[k])])));
  const suggestions = fixed ? [] : suggestProducts(products, off?.name ?? '', 2, off?.icon);
  const [chosen, setChosen] = useState(() => target ?? suggestions[0] ?? null);
  const [isNew, setIsNew] = useState(!fixed && !target && suggestions.length === 0 && !!off);
  const [newName, setNewName] = useState(() => (off?.name ?? '').split(' · ')[0]);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const [brand, setBrand] = useState(() => off?.name ?? initial?.name ?? '');

  const p = isNew ? null : chosen;
  const offSize = p ? sizeInUnit(off, p) : null;
  const sizeDiffers = offSize && Math.abs(offSize - p.packSize) > 1e-9;
  const [packChoice, setPackChoice] = useState('new');
  const pcs = p?.unit === 'pcs';
  const [piece, setPiece] = useState(() => str(target?.gramsPerPiece ?? (target && typicalFor(target)?.piece)));

  const nums = Object.fromEntries(ROWS.map(([k]) => [k, toNum(vals[k])]));
  const pieceNum = toNum(piece);
  const bad = Object.values(nums).some((v) => Number.isNaN(v)) || Number.isNaN(pieceNum);
  // Побутовий товар (паста, рушники, мило): калорій немає, зберігаємо лише штрихкод і марку.
  const nonFood = !isNew && !!p && !isFood(p);
  const valid = !bad && (nonFood || nums.kcal100 !== null) && (isNew ? newName.trim().length > 0 : !!p);

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    const fields = nonFood ? {} : { ...nums, nutritionSource: off ? 'off' : 'label' };
    if (pieceNum && !nonFood) fields.gramsPerPiece = pieceNum; // і для нештучного: рецепти можуть рахувати кубиками, скибками
    if (sizeDiffers && packChoice === 'new') fields.packSize = offSize;
    try { await onSave({ target: isNew ? null : p, newName: newName.trim(), fields, brand: brand.trim() || undefined, codeSize: offSize || initial?.packSize || undefined }); } finally { setBusy(false); }
  };

  const [photo, setPhoto] = useState(null); // { busy } | { error } | { ok } | null
  const fromPhoto = async (file) => {
    if (!file) return;
    setPhoto({ busy: true });
    try {
      const r = await readLabelPhoto(await shrinkPhoto(file));
      if (!r) { setPhoto({ error: 'Таблицю не знайдено. Сфотографуйте ближче, щоб «100 г» було видно чітко' }); return; }
      setVals((v) => Object.fromEntries(ROWS.map(([k]) => [k, r[k] === null ? v[k] : str(r[k])])));
      if (r.name && !newName.trim()) setNewName(r.name);
      if (!fixed && !target && r.name && !chosen) setIsNew(true);
      const miss = ROWS.filter(([k]) => r[k] === null).map(([, l]) => l.toLowerCase());
      setPhoto({ ok: miss.length ? `Не прочитано: ${miss.join(', ')}. Введіть вручну` : 'Звірте числа з етикеткою' });
    } catch (e) {
      setPhoto({ error: e.message });
    }
  };

  const pick = (x) => { setChosen(x); setIsNew(false); setPicker(false); setPiece(str(x.gramsPerPiece ?? typicalFor(x)?.piece)); };

  return (
    <main class="screen no-tabs">
      <Head left={<button class="round" aria-label="Закрити" onClick={onClose}><Ico name="close" size={20} width={2} /></button>} title={title} sub={sub} />

      {off && (
        <div class="card label-src">
          <b>{off.name}</b>
          <small>{off.kcal100 == null ? 'у базі є, але без калорій: введіть з етикетки' : off.size ? `на етикетці ${amount(off.size, off.unit)}` : 'Open Food Facts'}</small>
        </div>
      )}
      {fixed && p && (
        <div class="card label-src row-like">
          <Tile icon={p.icon} />
          <span><b>{p.name}</b>{onRescan && <small>дані з етикетки або Open Food Facts</small>}</span>
          {onRescan && <button class="round soft" aria-label="Сканувати ще раз" onClick={onRescan}><Ico name="scan" size={20} width={1.9} /></button>}
        </div>
      )}

      {!nonFood && off?.kcal100 == null && (
        <label class={`card photo-btn ${photo?.busy ? 'busy' : ''}`}>
          <input type="file" accept="image/*" capture="environment" hidden disabled={photo?.busy} onChange={(e) => { fromPhoto(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
          <span class="tile soft"><Ico name="camera" size={22} width={1.9} /></span>
          <span>
            <b>{photo?.busy ? 'Читаю етикетку…' : 'Фото таблиці'}</b>
            <small class={photo?.error ? 'err' : ''}>{photo?.error ?? photo?.ok ?? (getGeminiKey() ? 'Сфотографуйте таблицю «на 100 г», числа заповняться самі' : 'Потрібен ключ Gemini в налаштуваннях')}</small>
            <small>Фото обробляється Google Gemini. Знімайте лише етикетку продукту</small>
          </span>
        </label>
      )}
      {!nonFood && off?.kcal100 == null && copyFrom && (
        <button class="card photo-btn" onClick={() => setVals(Object.fromEntries(ROWS.map(([k]) => [k, str(copyFrom[k])])))}>
          <span class="tile soft"><Ico name="tag" size={22} width={1.9} /></span>
          <span><b>Такі самі, як в іншої марки?</b><small>Взяти {copyFrom.name ? `«${copyFrom.name}»: ` : ''}{str(copyFrom.kcal100)} ккал</small></span>
        </button>
      )}
      {!nonFood && off?.kcal100 == null && p && typicalFor(p) && (
        <button class="card photo-btn" onClick={() => { const t = typicalFor(p); setVals({ kcal100: str(t.kcal), protein100: str(t.protein), carbs100: str(t.carbs), fat100: str(t.fat) }); }}>
          <span class="tile soft"><Ico name="tag" size={22} width={1.9} /></span>
          <span><b>Таблиці немає?</b><small>Взяти типові значення для «{p.name}»: {typicalFor(p).kcal} ккал</small></span>
        </button>
      )}
      {nonFood && <p class="note">Побутовий товар: калорії не потрібні, збережуться штрихкод і марка.</p>}
      {!nonFood && <div class="card qblock">
        <div class="label-head"><b>На 100 г</b><small>{off ? 'звірте з етикеткою' : 'колонка «100 г» на етикетці'}</small></div>
        {ROWS.map(([k, label, unit]) => (
          <label class="label-row" key={k}>
            <span>{label}</span>
            <input inputmode="decimal" placeholder="—" value={vals[k]} class={Number.isNaN(nums[k]) ? 'bad' : ''} onInput={(e) => setVals({ ...vals, [k]: e.currentTarget.value })} />
            <i>{unit}</i>
          </label>
        ))}
      </div>}

      {code && (
        <div class="card qblock">
          <label class="name-field">
            <span>Марка</span>
            <input value={brand} placeholder="необов’язково" onInput={(e) => setBrand(e.currentTarget.value)} />
          </label>
        </div>
      )}

      {!fixed && (
        <div class="card qblock">
          <b>Який це товар у Коморі?</b>
          {suggestions.map((x) => (
            <button key={x.id} class={`pick-opt ${!isNew && chosen?.id === x.id ? 'on' : ''}`} aria-pressed={!isNew && chosen?.id === x.id} onClick={() => pick(x)}>
              <Tile icon={x.icon} /><span><b>{x.name}</b><small>{hasNutrition(x) ? 'етикетка вже є, оновиться' : 'схоже за назвою'}</small></span>
            </button>
          ))}
          {chosen && !suggestions.some((x) => x.id === chosen.id) && (
            <button class={`pick-opt ${!isNew ? 'on' : ''}`} aria-pressed={!isNew} onClick={() => setIsNew(false)}>
              <Tile icon={chosen.icon} /><span><b>{chosen.name}</b><small>{hasNutrition(chosen) ? 'етикетка вже є, оновиться' : 'без етикетки'}</small></span>
            </button>
          )}
          {isNew && (
            <label class="name-field">
              <span>Назва нового товару</span>
              <input value={newName} onInput={(e) => setNewName(e.currentTarget.value)} />
            </label>
          )}
          <div class="two">
            <button class="btn-chip" onClick={() => setPicker(true)}>Інший товар…</button>
            <button class={`btn-chip ${isNew ? 'on' : ''}`} aria-pressed={isNew} onClick={() => setIsNew(true)}>Новий товар</button>
          </div>
        </div>
      )}

      {sizeDiffers && (
        <div class="card qblock">
          <b>Упаковка: у Коморі {amount(p.packSize, p.unit)}, тут {amount(offSize, p.unit)}</b>
          <div class="two">
            <button class={`btn-chip ${packChoice === 'new' ? 'on' : ''}`} aria-pressed={packChoice === 'new'} onClick={() => setPackChoice('new')}>Тепер {amount(offSize, p.unit)}</button>
            <button class={`btn-chip ${packChoice === 'keep' ? 'on' : ''}`} aria-pressed={packChoice === 'keep'} onClick={() => setPackChoice('keep')}>Лишити {amount(p.packSize, p.unit)}</button>
          </div>
        </div>
      )}

      {!nonFood && (
        <div class="card qblock">
          <label class="label-row" style={{ borderBottom: 0 }}>
            <span>Вага однієї штуки</span>
            <input inputmode="decimal" placeholder="—" value={piece} class={Number.isNaN(pieceNum) ? 'bad' : ''} onInput={(e) => setPiece(e.currentTarget.value)} />
            <i>г</i>
          </label>
          <small class="note" style={{ padding: 0 }}>{pcs ? 'Для штучного: щоб Піч рахувала калорії, а грами з рецептів ставали штуками в Коморі' : 'Якщо в рецептах це рахується штуками (кубик, скибка, пакетик) — щоб Піч рахувала калорії. Інакше лишіть порожнім'}</small>
        </div>
      )}

      <div style={{ marginTop: 'auto', paddingTop: '8px' }}>
        <button class="btn-big" disabled={!valid || busy} style={{ background: valid ? undefined : '#C9CDC8' }} onClick={save}>
          {valid ? (nonFood ? 'Зберегти без етикетки' : saveLabel) : nums.kcal100 === null ? 'Вкажіть калорії' : bad ? 'Перевірте числа' : 'Виберіть товар'}
        </button>
      </div>
      {picker && <ProductPicker products={products} onPick={pick} onClose={() => setPicker(false)} />}
    </main>
  );
}
