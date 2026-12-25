import { menuStatus } from '../core/menu.js';
import { parseBought, buyDaysOf, isEatNow } from '../core/model.js';
import { spoilReason, packRows } from '../core/spoil.js';
import { useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Head, Ico, Tile } from './components.jsx';
import { ProductPicker } from './ProductPicker.jsx';
import { isoWeekday } from '../core/dates.js';
import { nutritionLine, codesOf, currentCode, labelOf, codeLine } from '../core/nutrition.js';
import { foreignLine } from '../core/translate.js';
import { AISLES, aisleOf, aisleName, autoAisle } from '../core/aisles.js';
import { amount, daysLabel, isUrgent, packLabel, rateLabel, boughtLabel, STORAGE_LABEL, CHECK_OPTIONS, CHECK_LABEL, shortDay, WEEKDAY_SHORT, buyDaysLabel, stockLabel } from './format.js';

const DOT = { added: '#C9CDC8', bought: '#FF6A3D', checked: '#EDA82F', ranOut: '#141414', cooked: '#3FA374', spoiled: '#B5483A', frozen: '#4A90C2' };
const GROUP_COLOR = { now: '#FF6A3D', next: '#EDA82F', stock: '#3FA374', unknown: '#C9CDC8' };

// грами й мілілітри цілі; кілограми, літри й штуки — до сотих (350 г із «кг» не стають 400)
const roundUnits = (v, unit) => (['g', 'ml'].includes(unit) ? Math.round(v) : Math.round(v * 100) / 100);

const units = (v, p) => amount(roundUnits(v, p.unit), p.unit);

const REASON = {
  opened: (r) => `відкрито ${r.exact ? '' : 'не пізніше '}${shortDay(r.date)}, після відкриття ${r.days} дн.`,
  thawed: (r) => `розморожено ${shortDay(r.date)}, далі живе ${r.days} дн.`,
  bought: (r) => `куплено ${shortDay(r.date)}, термін ${r.days} дн.`,
  term: () => 'минув термін придатності',
};

const reasonText = (r) => REASON[r.why](r);

function describe(e, p, today, names = {}, all = []) {
  const date = e.date === today ? 'сьогодні' : shortDay(e.date);
  if (e.type === 'added') return { date, title: 'Додано', note: '' };
  if (e.type === 'bought') return { date, title: 'Купили', note: boughtLabel(p, parseBought(e.value, p).packs, parseBought(e.value, p).size) };
  if (e.type === 'ranOut') return { date, title: 'Закінчилось', note: '' };
  if (e.type === 'checked') return { date, title: 'Перевірка', note: CHECK_LABEL[e.value] ?? '' };
  // Приготовано в Печі й зіпсоване за терміном — не події журналу, а висновок із нього (див. replay).
  if (e.type === 'cooked') return { date, title: `Приготовано: −${amount(roundUnits(e.value, p.unit), p.unit)}`, note: names[e.recipeId] || '' };
  if (e.type === 'frozen') return { date, title: `У морозилку: ${amount(roundUnits(e.value, p.unit), p.unit)}`, note: 'заморожено в Печі' };
  if (e.type === 'spoiled') return { date, title: `Мабуть, зіпсувалось: ${amount(roundUnits(e.value, p.unit), p.unit)}`, note: reasonText(spoilReason(e, p, all)) };
  return { date, title: e.type, note: '' };
}

export function ProductScreen({ item, data, today, act, back, open }) {
  const [menu, setMenu] = useState(false);
  const [refine, setRefine] = useState(false);
  const [sure, setSure] = useState(false);
  const [codeSheet, setCodeSheet] = useState(null); // штрихкод, для якого відкрито дії
  const [moving, setMoving] = useState(null);
  const [aisleSheet, setAisleSheet] = useState(false);
  const menuInfo = item && menuStatus(data?.menuUse, item.product.id);
  if (!item) {
    return (
      <main class="screen no-tabs">
        <Head left={<button class="round" aria-label="Назад" onClick={back}><Ico name="back" size={20} width={2} /></button>} title="Товар" />
        <div class="card empty">Товар не знайдено</div>
      </main>
    );
  }
  const p = item.product;
  const st = item.state;
  const [bold, grey] = packLabel(p, 1);
  const width = item.days === null ? 0 : Math.max(3, Math.min(100, Math.round((item.days / 30) * 100)));
  const events = [...st.history].reverse().slice(0, 8);
  const eat = isEatNow(p);
  const packs = eat ? null : packRows(st);
  const days = buyDaysOf(p);
  const codes = codesOf(p);
  const cur = currentCode(p);
  // Увімкнути «одразу з'їдаю»: день останньої покупки, а без неї — сьогодні.
  const lastBuy = [...st.history].reverse().find((e) => e.type === 'bought');
  const toggleDay = (d) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort();
    if (next.length) act.saveEdit(p, { buyDays: next.join(',') });
  };

  return (
    <main class="screen no-tabs">
      <div style={{ position: 'relative' }}>
        <Head
          left={<button class="round" aria-label="Назад" onClick={back}><Ico name="back" size={20} width={2} /></button>}
          title="Товар"
          right={
            <button class="round" aria-label="Інші дії" aria-expanded={menu} onClick={() => { setMenu(!menu); setSure(false); }}>
              <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.8" fill="#141414" /><circle cx="12" cy="12" r="1.8" fill="#141414" /><circle cx="19" cy="12" r="1.8" fill="#141414" /></svg>
            </button>
          }
        />
        {menu && (
          <div class="menu">
            <button onClick={() => { setMenu(false); open('edit', { id: p.id }); }}><Ico name="edit" size={18} width={1.8} />Редагувати</button>
            {!p.archived && <button onClick={() => { setMenu(false); act.archive(p, true); }}><Ico name="archive" size={18} width={1.8} />В архів</button>}
            {p.archived && <button onClick={() => { setMenu(false); act.archive(p, false); }}><Ico name="archive" size={18} width={1.8} />Повернути з архіву</button>}
            {p.archived && (
              <button class="danger" onClick={() => (sure ? act.remove(p) : setSure(true))}>
                <Ico name="trash" size={18} width={1.8} />{sure ? 'Точно видалити?' : 'Видалити назавжди'}
              </button>
            )}
          </div>
        )}
      </div>

      <div class="card hero">
        <Tile icon={p.icon} />
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <h1>{p.name}</h1>
        </div>
        {foreignLine(p) && <div class="hero-foreign" lang="en">{foreignLine(p)}</div>}
        {p.archived ? <span class="badge">в архіві</span> : st.status === 'learning' && !eat && <span class="badge">вчиться</span>}
        {eat ? (
          <div style={{ fontSize: '17px', fontWeight: 600 }}>У списку {buyDaysLabel(days)}</div>
        ) : (
          <>
            <div style={{ fontSize: '17px', fontWeight: 600, color: isUrgent(item.days) ? '#D2401F' : undefined }}>
              {daysLabel(item.days).replace(/^./, (c) => c.toUpperCase())}
            </div>
            <div class="track"><i style={{ width: `${width}%`, background: GROUP_COLOR[item.group] }} /></div>
          </>
        )}
      </div>

      {!p.archived && !eat && (
        <div class="two">
          <button class="btn-big" style={{ height: '52px', fontSize: '15px', borderRadius: '16px' }} onClick={() => act.ranOut(p)}>Закінчилось</button>
          <button class="btn-soft" aria-expanded={refine} onClick={() => setRefine(!refine)}>Уточнити залишок</button>
        </div>
      )}

      {refine && (
        <div class="refine">
          <p>На скільки ще вистачить?</p>
          {CHECK_OPTIONS.map((o) => (
            <button key={o.id} onClick={() => { setRefine(false); act.refine(p, o.id); }}>
              <span>{o.label}</span><span class="radio" />
            </button>
          ))}
        </div>
      )}

      <div class="card params">
        <div><span>Упаковка</span><b>{bold}{grey}</b></div>
        {!eat && <div><span>Вистачає</span><b>{rateLabel(p, st.rate)}</b></div>}
        {!eat && stockLabel(p, st.stock) && <div><span>Удома</span><b>{stockLabel(p, st.stock)}</b></div>}
        {packs?.opened.map((l, i) => (
          <div key={`o${i}`}><span>Відкрито {l.exact ? '' : 'не пізніше '}{shortDay(l.since)}</span><b class="nowrap">{units(l.u, p)}{l.until ? `, до ${l.exact ? '' : '≈ '}${shortDay(l.until)}` : ''}</b></div>
        ))}
        {packs?.sealed.map((l, i) => (
          <div key={`s${i}`}><span>Закрито</span><b class="nowrap">{l.packs > 1 ? `${l.packs} × ` : ''}{units(l.packs > 1 ? l.size : l.u, p)}{l.until ? `, до ${shortDay(l.until)}` : ''}</b></div>
        ))}
        {packs?.unknown > 1e-6 && <div><span>Дата відкриття невідома</span><b class="nowrap">{units(packs.unknown, p)}</b></div>}
        {packs?.unsure > 1e-6 && (
          <button class="param-link" onClick={() => setRefine(true)}>
            <span><span>Готували з кількох упаковок</span><b>Уточнити наявність</b></span>
            <Ico name="chevron" size={16} color="#6E736F" width={2.2} />
          </button>
        )}
        <button class="param-link" onClick={() => setAisleSheet(true)}>
          <span><span>Відділ у магазині</span><b>{aisleName(aisleOf(p))}</b></span>
          <Ico name="chevron" size={16} color="#6E736F" width={2.2} />
        </button>
        <div><span>Зберігання</span><b class="nowrap">{STORAGE_LABEL[p.storage] ?? '—'}{p.shelfLifeDays ? ` · ${p.shelfLifeDays} дн.` : ''}</b></div>
        {p.openDays ? <div><span>Після відкриття</span><b class="nowrap">{p.openDays} дн.</b></div> : null}
        {p.freezable && <div><span>Залишок</span><b class="nowrap">можна заморозити</b></div>}
        {st.frozen?.length > 0 && <div><span>У морозилці</span><b class="nowrap">{amount(roundUnits(st.frozen.reduce((a, l) => a + l.u, 0), p.unit), p.unit)} · з {shortDay(st.frozen.map((l) => l.since).sort()[0])}</b></div>}
        {!eat && <div>
          <span>Навчання</span>
          <b>
            {st.status === 'known' ? 'знаю' : (
              <>
                <span class="cycles" aria-hidden="true"><i class={st.cycles >= 1 ? 'on' : ''} /><i class={st.cycles >= 2 ? 'on' : ''} /></span>
                {st.cycles} з 2 циклів
              </>
            )}
          </b>
        </div>}
      </div>

      {menuInfo && !eat && (
        <div class="card qblock">
          <b>Купую й поза рецептами?</b>
          <div class="chips">
            {[[true, 'Так'], [false, 'Лише для страв']].map(([v, label]) => (
              <button key={label} class={!!p.outsideRecipes === v ? 'on' : ''} aria-pressed={!!p.outsideRecipes === v} onClick={() => !!p.outsideRecipes !== v && act.saveEdit(p, { outsideRecipes: v })}>{label}</button>
            ))}
          </div>
          <span class="pantry-hint">
            {p.outsideRecipes ? 'Товар у списку завжди, як звичайний.'
              : !menuInfo.active ? 'У «Тижні» Печі ще немає страв з днями, тож товар у списку як звичайний.'
              : menuInfo.inMenu ? 'Є в стравах меню цього тижня, тож товар у списку.'
              : 'Його страв немає в меню цього тижня: товар у списку згорнуто в «Не в меню».'}
          </span>
        </div>
      )}

      <div class="card params">
        <button class="param-link" onClick={() => open('label', { id: p.id })}>
          <span><span>Етикетка, на 100 г</span><b>{nutritionLine(p) ?? 'не заповнено'}</b></span>
          <Ico name="chevron" size={16} color="#6E736F" width={2.2} />
        </button>
        <div>
          <span>Штрихкоди</span>
          <span class="codes">{codes.length === 0 && <b>—</b>}<button class="link-btn" onClick={() => open('scan', { mode: 'attach', targetId: p.id })}>+ додати</button></span>
        </div>
        {codes.map((c) => (
          <button key={c} class="param-link code-row" onClick={() => setCodeSheet(c)}>
            <span><span class="code-num">{c}</span><b>{codeLine(p, c)}{c === cur && codes.length > 1 ? <i class="now-badge">зараз удома</i> : null}</b></span>
            <Ico name="chevron" size={16} color="#6E736F" width={2.2} />
          </button>
        ))}
      </div>

      {!p.archived && (
        <div class="card qblock">
          <b>Купую й одразу з’їдаю?</b>
          <div class="chips">
            {[[true, 'Так'], [false, 'Ні, це запас']].map(([v, label]) => (
              <button key={label} class={eat === v ? 'on' : ''} aria-pressed={eat === v} onClick={() => eat !== v && act.saveEdit(p, { buyDays: v ? String(lastBuy ? isoWeekday(lastBuy.date) : isoWeekday(today)) : '' })}>{label}</button>
            ))}
          </div>
          {eat && (
            <div class="chips weekdays" role="group" aria-label="Дні, коли товар у списку">
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <button key={d} class={days.includes(d) ? 'on' : ''} aria-pressed={days.includes(d)} onClick={() => toggleDay(d)}>{WEEKDAY_SHORT[d]}</button>
              ))}
            </div>
          )}
          <span class="pantry-hint">
            {eat ? 'Товар з’являється у списку лише в ці дні й зникає, щойно його купили. Залишок і перевірка йому не потрібні.'
              : 'Для того, що не лежить удома: купили й одразу з’їли.'}
          </span>
        </div>
      )}

      {codeSheet && createPortal(
        <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && setCodeSheet(null)}>
          <div class="sheet sheet-auto" role="dialog" aria-label="Штрихкод">
            <div class="sheet-handle" />
            <div class="sheet-head"><b>{codeSheet}</b></div>
            <div class="sheet-prod"><Tile icon={p.icon} /><span><b>{labelOf(p, codeSheet)?.name ?? p.name}</b><small>{labelOf(p, codeSheet) ? nutritionLine(labelOf(p, codeSheet)) ?? 'етикетка є' : 'без етикетки'}{codeSheet === cur ? ' · зараз удома' : ''}</small></span></div>
            {codeSheet !== cur && labelOf(p, codeSheet) && (
              <button class="add-opt" onClick={() => { act.useCode(p, codeSheet); setCodeSheet(null); }}>
                <span style={{ background: '#FFEDE5' }}><Ico name="check" size={22} color="#FF6A3D" width={2} /></span>
                <span><b>Зараз удома ця марка</b><small>калорії рахуватимуться з її етикетки</small></span>
              </button>
            )}
            <button class="add-opt" onClick={() => { const c = codeSheet; setCodeSheet(null); open('label', { id: p.id, code: c }); }}>
              <span style={{ background: '#E8F3E5' }}><Ico name="tag" size={22} color="#2E7D57" width={2} /></span>
              <span><b>{labelOf(p, codeSheet) ? 'Етикетка' : 'Заповнити етикетку'}</b><small>калорії, білки, вуглеводи, жири на 100 г</small></span>
            </button>
            <button class="add-opt" onClick={() => { setMoving(codeSheet); setCodeSheet(null); }}>
              <span style={{ background: '#F9EEDA' }}><Ico name="rows" size={22} color="#B8401C" width={2} /></span>
              <span><b>Перенести до іншого товару</b><small>якщо код додано не туди</small></span>
            </button>
            <button class="add-opt" onClick={() => { act.dropCode(p, codeSheet); setCodeSheet(null); }}>
              <span style={{ background: '#F3E4E1' }}><Ico name="trash" size={22} color="#D2401F" width={2} /></span>
              <span><b>Видалити штрихкод</b><small>разом з етикеткою цієї марки</small></span>
            </button>
            <button class="btn-ghost" onClick={() => setCodeSheet(null)}>Скасувати</button>
          </div>
        </div>,
        document.body,
      )}
      {aisleSheet && createPortal(
        <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && setAisleSheet(false)}>
          <div class="sheet sheet-auto" role="dialog" aria-label="Відділ у магазині">
            <div class="sheet-handle" />
            <div class="sheet-head"><b>Відділ у магазині</b></div>
            <div class="aisle-pick">
              {AISLES.map((a) => {
                const on = aisleOf(p) === a.id;
                const auto = autoAisle(p.icon) === a.id;
                return (
                  <button key={a.id} class={on ? 'on' : ''} aria-pressed={on} onClick={() => { setAisleSheet(false); if (!on) act.saveEdit(p, { aisle: auto ? '' : a.id }); }}>
                    <span>{a.name}</span>{auto && <small>за іконкою</small>}
                  </button>
                );
              })}
            </div>
            <button class="btn-ghost" onClick={() => setAisleSheet(false)}>Скасувати</button>
          </div>
        </div>,
        document.body,
      )}
      {moving && (
        <ProductPicker
          products={data.products.filter((x) => x.id !== p.id)}
          title="До якого товару перенести?"
          onClose={() => setMoving(null)}
          onPick={async (to) => { const c = moving; setMoving(null); await act.moveCode(p, to, c); }}
        />
      )}

      <div class="section-title"><h2>Історія</h2></div>
      <div class="card history">
        {events.length === 0 && <small>Подій ще немає</small>}
        {events.map((e, i) => {
          const d = describe(e, p, today, data?.recipeNames, st.history);
          return (
            <div key={e.id + (e.synthetic ? `-${i}` : '')}>
              <span class="d">{d.date}</span>
              <span class="dot" style={{ background: DOT[e.type] ?? '#C9CDC8' }} />
              <div><b>{d.title}</b>{d.note && <small>{d.note}</small>}</div>
            </div>
          );
        })}
      </div>
    </main>
  );
}
