import { Head, Ico, Tile } from './components.jsx';
import { labelTodo, typicalFields, nutritionLine, labelOf, currentCode, hasNutrition } from '../core/nutrition.js';
import { plural } from './format.js';
import { LabelForm } from './LabelForm.jsx';

const recipesLabel = (n) => (n ? `у ${n} ${plural(n, ['рецепті', 'рецептах', 'рецептах'])}` : 'не в рецептах');

/** Екран «Етикетки»: що ще заповнити. */
export function LabelsScreen({ data, act, back, open }) {
  const todo = labelTodo(data.products, data.recipeUse);
  const typical = todo.typical.map((p) => ({ p, f: typicalFields(p) }));

  return (
    <main class="screen no-tabs">
      <Head left={<button class="round" aria-label="Назад" onClick={back}><Ico name="back" size={20} width={2} /></button>} title="Етикетки" sub={`${todo.done} з ${todo.total} заповнено`} />

      <button class="btn-big with-ico" onClick={() => open('scan', { mode: 'labels' })}>
        <Ico name="scan" size={22} color="#fff" width={2} />Сканувати упаковку
      </button>
      <p class="note" style={{ textAlign: 'center' }}>Беріть упаковки з шафи по черзі: програма сама зрозуміє, який це товар</p>

      {typical.length > 0 && (
        <section class="card qblock">
          <div class="label-head"><b>Без етикетки · типові</b><small>{typical.length}</small></div>
          <p class="note" style={{ padding: 0, color: 'var(--ink-2)' }}>Овочі, фрукти, яйця: середні значення з довідника. Вагу штуки можна потім змінити в картці.</p>
          {typical.map(({ p, f }) => (
            <div class="mini-row" key={p.id}>
              <Tile icon={p.icon} />
              <span><b>{p.name}</b><small>{nutritionLine({ ...p, ...f })}{f.gramsPerPiece ? ` · штука ≈ ${f.gramsPerPiece} г` : ''}</small></span>
            </div>
          ))}
          <button class="btn-chip on-soft" onClick={() => act.acceptTypical(typical.map(({ p, f }) => [p, f]))}>
            Прийняти {typical.length > 1 ? `всі ${typical.length}` : ''}
          </button>
        </section>
      )}

      {todo.need.length > 0 && (
        <>
          <div class="section-title"><h2>Потрібна етикетка</h2><span>{todo.need.length} · спершу з рецептів</span></div>
          {todo.need.map(({ product: p, recipes }) => (
            <div class="label-item" key={p.id}>
              <button class="row-hit" aria-label={`Ввести етикетку: ${p.name}`} onClick={() => open('label', { id: p.id })} />
              <Tile icon={p.icon} />
              <span><b>{p.name}</b><small>{recipesLabel(recipes)}</small></span>
              <button class="round soft" aria-label={`Сканувати: ${p.name}`} onClick={() => open('scan', { mode: 'attach', targetId: p.id })}>
                <Ico name="scan" size={20} width={1.9} />
              </button>
            </div>
          ))}
        </>
      )}

      {todo.typical.length === 0 && todo.need.length === 0 && (
        <div class="card empty">Усі етикетки заповнені. Нові товари без калорій з’являться тут.</div>
      )}
    </main>
  );
}

/** Редагування етикетки одного товару (з картки товару). code — етикетка конкретного штрихкоду (марки). */
export function LabelScreen({ data, item, code, act, back, replace }) {
  if (!item) return null;
  const p = item.product;
  if (code) {
    const own = labelOf(p, code);
    return (
      <LabelForm
        title="Етикетка марки"
        sub={`${code} · на 100 г`}
        off={null}
        target={p}
        fixed
        code={code}
        initial={own ?? {}}
        copyFrom={!own && hasNutrition(p) ? { kcal100: p.kcal100, protein100: p.protein100, carbs100: p.carbs100, fat100: p.fat100 } : null}
        products={data.products}
        onClose={back}
        onSave={async ({ fields, brand }) => {
          const f = { ...fields, nutritionSource: 'label' };
          if (code === currentCode(p) || !hasNutrition(p)) await act.saveLabel(p, f, code, { name: brand });
          else await act.saveCodeLabel(p, code, f, { name: brand });
          back();
        }}
      />
    );
  }
  return (
    <LabelForm
      title="Етикетка"
      sub="на 100 г"
      off={null}
      target={p}
      fixed
      products={data.products}
      onClose={back}
      onRescan={() => replace('scan', { mode: 'attach', targetId: p.id, refresh: true })}
      onSave={async ({ fields }) => { await act.saveLabel(p, { ...fields, nutritionSource: p.nutritionSource && fields.kcal100 === p.kcal100 ? p.nutritionSource : 'label' }); back(); }}
    />
  );
}
