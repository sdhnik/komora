import { useState } from 'preact/hooks';
import { Ico, Tile, Stepper } from './components.jsx';
import { Scanner, detectInFile, canScan } from './Scanner.jsx';
import { LabelForm } from './LabelForm.jsx';
import { ProductPicker } from './ProductPicker.jsx';
import { findByCode, fetchOff, hasNutrition, nutritionLine, normCode, labelOf, currentCode } from '../core/nutrition.js';
import { packLabel } from './format.js';

const TITLES = { labels: 'Етикетки', add: 'Сканер', attach: 'Новий штрихкод', shop: 'Магазин' };

/**
 * Сканер штрихкодів. mode:
 *  labels — заповнення етикеток підряд; add — з кнопки «+»; attach — додати код товару targetId; shop — у Списку.
 */
export function ScanScreen({ mode = 'add', targetId, refresh, data, week, act, back, open, replace }) {
  const products = data.products;
  const target = targetId ? products.find((p) => p.id === targetId) : null;
  const [step, setStep] = useState({ kind: 'camera' });
  const [digits, setDigits] = useState(null); // null — поле прихована
  const [saved, setSaved] = useState([]); // збережене за цей раз: { product, before }
  const [note, setNote] = useState(null);

  const flash = (text) => { setNote(text); setTimeout(() => setNote((n) => (n === text ? null : n)), 2500); };
  const toCamera = () => setStep({ kind: 'camera' });

  const lookup = async (code, forProduct) => {
    setStep({ kind: 'loading', code });
    let off = null;
    let offline = false;
    let why = '';
    try { off = await fetchOff(code); } catch (e) { offline = true; why = navigator.onLine ? (e?.message || 'помилка мережі') : 'немає інтернету'; }
    setStep({ kind: 'label', code, off, target: forProduct ?? null, offline, why });
  };

  const onCode = async (raw) => {
    const code = normCode(raw);
    if (!code || step.kind !== 'camera') return;
    setDigits(null);
    const known = findByCode(products, code);

    if (mode === 'shop') {
      if (known) setStep({ kind: 'buy', product: known, packs: packsFor(known), code });
      else setStep({ kind: 'unknownShop', code });
      return;
    }
    if (mode === 'attach') {
      if (!target) return back();
      // Свій код: ця марка зараз удома (а без етикетки — заповнити її).
      if (known?.id === target.id && !refresh) {
        if (!labelOf(target, code)) { lookup(code, target); return; }
        if (code !== currentCode(target)) await act.useCode(target, code);
        else act.later('Ця марка вже зараз удома');
        return back();
      }
      if (known && known.id !== target.id) { setStep({ kind: 'move', code, from: known }); return; }
      lookup(code, target); // нова марка: своя етикетка
      return;
    }
    if (known) {
      if (mode === 'add') { replace('product', { id: known.id }); return; }
      if (labelOf(known, code)) { flash(`Вже є: ${known.name}`); return; }
      lookup(code, known);
      return;
    }
    lookup(code, null);
  };

  const inList = (p) => week.list.find((x) => x.product.id === p.id);
  const packsFor = (p) => inList(p)?.packs ?? 1;

  // ---------- форма етикетки ----------
  if (step.kind === 'label') {
    const fixed = !!step.target;
    // Етикетка конкретної марки: старт з її цифр (нова марка — з порожніх), інша марка — одним дотиком.
    const own = step.target && step.code ? labelOf(step.target, step.code) : null;
    const cur = step.target && currentCode(step.target);
    const copyFrom = step.target && step.code && !own && hasNutrition(step.target) ? { ...(cur ? labelOf(step.target, cur) : {}), kcal100: step.target.kcal100, protein100: step.target.protein100, carbs100: step.target.carbs100, fat100: step.target.fat100 } : null;
    return (
      <LabelForm
        key={step.code}
        title={step.off ? 'Знайдено' : 'З етикетки'}
        sub={step.off ? `Open Food Facts · ${step.code}${step.off.kcal100 == null ? ' · без калорій' : step.off.prepared ? ' · у приготованому вигляді' : ''}` : step.offline ? `${step.code} · ${step.why}: введіть з етикетки` : `${step.code} · немає в Open Food Facts`}
        off={step.off}
        target={step.target}
        fixed={fixed}
        products={products}
        code={step.code}
        initial={step.target && step.code ? own ?? {} : undefined}
        copyFrom={copyFrom}
        saveLabel={mode === 'labels' ? 'Зберегти й далі' : 'Зберегти'}
        onClose={mode === 'attach' ? back : toCamera}
        onSave={async ({ target: t, newName, fields, brand, codeSize }) => {
          const before = t ? { ...t } : null;
          const p = t
            ? await act.saveLabel(t, fields, step.code, { name: brand, packSize: codeSize })
            : await act.createFromLabel(newName, fields, step.code, brand ? { ...step.off, name: brand } : step.off, { packSize: codeSize });
          if (mode === 'labels') {
            setSaved([{ product: p, before }, ...saved]);
            toCamera();
          } else if (mode === 'attach') back();
          else if (t) replace('product', { id: p.id });
          else replace('edit', { id: p.id });
        }}
      />
    );
  }

  const last = saved[0];
  return (
    <main class="screen no-tabs scan-screen">
      <header class="head">
        <button class="round glass" aria-label="Закрити" onClick={back}><Ico name="close" size={20} color="#fff" width={2} /></button>
        <div class="head-title">
          <b>{TITLES[mode]}</b>
          <small>{mode === 'attach' && target ? target.name : mode === 'labels' ? (saved.length ? `заповнено ${saved.length} за цей раз` : 'беріть упаковки по черзі') : mode === 'shop' ? 'знайде товар у списку' : 'наведіть на штрихкод'}</small>
        </div>
        <span />
      </header>

      <Scanner onCode={onCode} paused={step.kind !== 'camera'} />
      <p class="scan-hint">{step.kind === 'loading' ? 'Шукаю в Open Food Facts…' : 'Наведіть на штрихкод'}<small>Тримайте телефон на відстані 15–20 см. Дотик до кадру — фокус ще раз</small></p>

      {note && <div class="scan-note" role="status">{note}</div>}

      {mode === 'labels' && last && (
        <div class="scan-last">
          <Tile icon={last.product.icon} />
          <span><b>Збережено: {last.product.name}</b><small>{nutritionLine(last.product)}</small></span>
          <button onClick={async () => { await act.undoLabel(last.product, last.before); setSaved(saved.slice(1)); }}>Скасувати</button>
        </div>
      )}

      {digits === null ? (
        <div class="two scan-alt">
          {canScan() && (
            <label class="btn-white">
              <input type="file" accept="image/*" capture="environment" hidden onChange={async (e) => {
                const f = e.currentTarget.files?.[0];
                e.currentTarget.value = '';
                if (!f) return;
                const code = await detectInFile(f).catch(() => null);
                if (code) onCode(code); else flash('На фото штрихкод не знайдено. Сфотографуйте ближче й рівно');
              }} />
              Сфотографувати
            </label>
          )}
          <button class="btn-white" onClick={() => setDigits('')}>Ввести цифри</button>
        </div>
      ) : (
        <form class="digits" onSubmit={(e) => { e.preventDefault(); if (normCode(digits).length >= 8) onCode(digits); }}>
          <label><span class="sr">Цифри штрихкоду</span><input inputmode="numeric" autofocus placeholder="4820…" value={digits} onInput={(e) => setDigits(e.currentTarget.value)} /></label>
          <button class="btn" disabled={normCode(digits).length < 8}>Знайти</button>
        </form>
      )}
      {mode !== 'shop' && (
        <button class="scan-link" onClick={() => setStep({ kind: 'label', code: null, off: null, target: target ?? null })}>Без штрихкоду: ввести з етикетки</button>
      )}

      {step.kind === 'move' && (
        <Sheet title="Цей штрихкод уже в іншому товарі" onClose={toCamera}>
          <div class="sheet-prod"><Tile icon={step.from.icon} /><span><b>{step.from.name}</b><small>Перенести штрихкод у «{target.name}»?</small></span></div>
          <div class="two">
            <button class="btn-soft flat" onClick={toCamera}>Скасувати</button>
            <button class="btn-big mid" onClick={async () => { const t = await act.moveCode(step.from, target, step.code); if (!labelOf(t, step.code) || refresh) lookup(step.code, t); else back(); }}>Перенести</button>
          </div>
        </Sheet>
      )}

      {step.kind === 'buy' && (
        <Sheet title={null} onClose={toCamera}>
          <div class="sheet-prod">
            <Tile icon={step.product.icon} />
            <span><b>{step.product.name}</b>{inList(step.product) ? <small class="ok">є в списку · {packLabel(step.product, step.packs).join('')}</small> : <small>Не в списку. Купили?</small>}</span>
          </div>
          <div class="buy-qty"><span>Скільки взяли?</span><Stepper value={step.packs} onDec={() => setStep({ ...step, packs: Math.max(1, step.packs - 1) })} onInc={() => setStep({ ...step, packs: step.packs + 1 })} /></div>
          <button class="btn-big" onClick={async () => { await act.buy(step.product, step.packs, labelOf(step.product, step.code)?.packSize ?? step.product.packSize, step.code); toCamera(); }}>Куплено</button>
          <button class="btn-ghost" onClick={toCamera}>Скасувати</button>
        </Sheet>
      )}

      {step.kind === 'unknownShop' && (
        <ProductPicker
          products={products}
          title="Незнайомий штрихкод. Що це?"
          onClose={toCamera}
          onPick={async (p) => {
            const fresh = await act.attachCode(p, step.code, { quiet: true });
            setStep({ kind: 'buy', product: fresh, packs: packsFor(p), code: step.code });
          }}
        />
      )}
    </main>
  );
}

function Sheet({ title, onClose, children }) {
  return (
    <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet sheet-auto" role="dialog" aria-label={title ?? 'Товар'}>
        <div class="sheet-handle" />
        {title && <div class="sheet-head"><b>{title}</b></div>}
        {children}
      </div>
    </div>
  );
}
