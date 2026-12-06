import { useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Head, Ico, SyncButton, Tile, useKeptScroll } from './components.jsx';
import { daysLabel, isUrgent, plural, dayMonth, buyDaysLabel } from './format.js';
import { buyDaysOf } from '../core/model.js';
import { labelTodo } from '../core/nutrition.js';
import { sortByAisle } from '../core/aisles.js';

const GROUPS = [
  ['now', 'Цього тижня', '#FF6A3D'],
  ['next', 'Наступного тижня', '#EDA82F'],
  ['stock', 'Є запас', '#3FA374'],
  ['unknown', 'Залишок невідомий', '#A4A9A5'],
  ['eat', 'Купую й одразу з’їдаю', '#C9CDC8'],
];

function Row({ x, color, onBuy, onOpen }) {
  const p = x.product;
  const [done, setDone] = useState(false);
  const width = x.days === null ? 0 : Math.max(4, Math.min(100, Math.round((x.days / 30) * 100)));
  return (
    <div class="row">
      <button class="row-hit" aria-label={`Відкрити: ${p.name}`} onClick={onOpen} />
      <Tile icon={p.icon} />
      <div class="row-main">
        <div class="item-name"><b>{p.name}</b>{x.state.status === 'learning' && <span class="badge">вчиться</span>}</div>
        {x.eat ? <div class="days">у списку {buyDaysLabel(buyDaysOf(p))}</div> : (
          <>
            <div class={`days ${isUrgent(x.days) ? 'urgent' : ''}`}>{daysLabel(x.days)}</div>
            <div class="bar"><i style={{ width: `${width}%`, background: color }} /></div>
          </>
        )}
      </div>
      <button
        class={`circle ${done ? 'done' : ''}`}
        aria-label={`Купив: ${p.name}`}
        onClick={() => { if (navigator.vibrate) navigator.vibrate(15); setDone(true); setTimeout(() => { setDone(false); onBuy(p, 1); }, 300); }}
      >
        <i><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="tick" d="M5 12.5l4.5 4.5L19 7.5" /></svg></i>
      </button>
    </div>
  );
}

export function StockScreen({ week, data, pending, sync, account, act, open }) {
  const scroller = useKeptScroll('stock');
  const [q, setQ] = useState('');
  const [showArchive, setShowArchive] = useState(false);
  const [adding, setAdding] = useState(false);
  const labels = labelTodo(data.products, data.recipeUse);
  const labelsLeft = labels.typical.length + labels.need.length;
  const query = q.trim().toLowerCase();
  const match = (x) => !query || x.product.name.toLowerCase().includes(query);
  const [showLearn, setShowLearn] = useState(false);
  const isKnown = (x) => x.state.status === 'known' || x.eat;
  const byName = (a, b) => a.product.name.localeCompare(b.product.name, 'uk');
  const knownRows = week.items.filter(isKnown).sort(byName);
  const learnRows = week.items.filter((x) => !isKnown(x)).sort((a, b) => b.state.cycles - a.state.cycles || byName(a, b));
  const learning = learnRows.length;
  const archived = data.products.filter((p) => p.archived);
  const groups = GROUPS.map(([id, title, color]) => ({ id, title, color, rows: sortByAisle(week.groups[id].filter(match), data.settings.aisleOrder) })).filter((g) => g.rows.length);

  return (
    <main class="screen shell">
      <Head
        left={<SyncButton pending={pending} connected={!!account.sheetId} status={sync.status} onClick={() => (!account.sheetId ? open('settings') : sync.status === 'auth' ? act.signIn().catch((e) => act.later(e.message)) : act.syncNow())} />}
        title="Запаси"
        sub={`${week.total} ${plural(week.total, ['товар', 'товари', 'товарів'])}`}
        right={<button class="round" aria-label="Налаштування" onClick={() => open('settings')}><Ico name="gear" /></button>}
      />

      <div class="search">
        <label>
          <span style={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Пошук товару</span>
          <Ico name="search" size={18} color="#6E736F" width={2} />
          <input type="search" placeholder="Пошук" value={q} onInput={(e) => setQ(e.currentTarget.value)} />
        </label>
        <button class="round dark" aria-label="Додати товари" aria-haspopup="dialog" onClick={() => setAdding(true)}>
          <Ico name="plus" size={18} color="#fff" width={2.2} />
        </button>
      </div>

      {!query && labelsLeft > 0 && labels.total > 0 && (
        <button class="card banner labels-banner" onClick={() => open('labels')}>
          <div class="banner-ico"><Ico name="tag" color="#FF6A3D" width={2} /></div>
          <div class="banner-text">
            <b>Етикетки</b>
            <small>заповнено {labels.done} з {labels.total}</small>
            <div class="bar"><i style={{ width: `${Math.round((labels.done / labels.total) * 100)}%`, background: 'var(--accent)' }} /></div>
          </div>
          <span class="btn">Почати</span>
        </button>
      )}

      <div class="scroll" ref={scroller}>
      {!query && learning > 0 && (
        <div class="card learn">
          <button class="learn-head" aria-expanded={showLearn} onClick={() => setShowLearn(!showLearn)}>
            <div class="progress-top">
              <b>Програма знає {week.known} з {week.total}</b>
              <span>{learning} {plural(learning, ['вчиться', 'вчаться', 'вчаться'])} · {showLearn ? 'згорнути' : 'які?'}</span>
            </div>
            <div class="learn-dots">{week.items.map((x, i) => <i key={i} class={i < week.known ? 'on' : ''} />)}</div>
          </button>
          {showLearn && (
            <div class="learn-list">
              <p>«Знає» — товар пройшов два повні цикли «купили → закінчилось», і програма вже знає, на скільки його вистачає. Поки вчиться, прогноз приблизний.</p>
              {[['Вчиться', learnRows], ['Знає', knownRows]].map(([title, rows]) => rows.length > 0 && (
                <div key={title}>
                  <b>{title} · {rows.length}</b>
                  <div class="learn-names">
                    {rows.map((x) => (
                      <button key={x.product.id} onClick={() => open('product', { id: x.product.id })}>
                        {x.product.name}{x.state.status === 'learning' && !x.eat ? <small> {x.state.cycles} з 2</small> : null}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}


      {groups.map((g) => (
        <section key={g.id} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          <div class="group-title"><i style={{ background: g.color }} /><h2>{g.title}</h2><span>{g.rows.length}</span></div>
          {g.rows.map((x) => (
            <Row key={x.product.id} x={x} color={g.color} onBuy={act.buy} onOpen={() => open('product', { id: x.product.id })} />
          ))}
        </section>
      ))}

      {week.total === 0 && !query && (
        <div class="card empty">
          Поки немає товарів.
          <div style={{ marginTop: '14px' }}><button class="btn" onClick={() => open('add')}>Додати товари</button></div>
        </div>
      )}
      {query && groups.length === 0 && <div class="card empty">Нічого не знайдено</div>}

      {!query && archived.length > 0 && (
        <>
          <button class="collapse" style={{ marginTop: '14px' }} aria-expanded={showArchive} onClick={() => setShowArchive(!showArchive)}>
            <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}><Ico name="archive" size={18} width={1.8} />Архів · {archived.length}</span>
            <small>{showArchive ? 'згорнути' : 'показати'}</small>
          </button>
          {showArchive && archived.map((p) => (
            <div class="mini" key={p.id}>
              <button class="row-hit" style={{ position: 'static', width: 'auto', height: 'auto', padding: 0 }} aria-label={`Відкрити: ${p.name}`} onClick={() => open('product', { id: p.id })}>
                <Tile icon={p.icon} />
              </button>
              <div class="mini-text"><b>{p.name}</b><small>в архіві з {dayMonth(p.updatedAt.slice(0, 10))}</small></div>
              <button class="link-btn" onClick={() => act.archive(p, false)}>Повернути</button>
            </div>
          ))}
        </>
      )}
      </div>
      {adding && createPortal(
        <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && setAdding(false)}>
          <div class="sheet sheet-auto" role="dialog" aria-label="Додати">
            <div class="sheet-handle" />
            <div class="sheet-head"><b>Додати</b></div>
            <button class="add-opt" onClick={() => { setAdding(false); open('scan', { mode: 'add' }); }}>
              <span style={{ background: '#FFEDE5' }}><Ico name="scan" size={24} color="#FF6A3D" width={2} /></span>
              <span><b>Сканувати штрихкод</b><small>знайде товар або додасть новий разом з етикеткою</small></span>
            </button>
            <button class="add-opt" onClick={() => { setAdding(false); open('add'); }}>
              <span style={{ background: '#E8F3E5' }}><Ico name="rows" size={24} color="#2E7D57" width={2} /></span>
              <span><b>Ввести назви</b><small>кілька товарів списком</small></span>
            </button>
            <button class="add-opt" onClick={() => { setAdding(false); open('spices'); }}>
              <span style={{ background: '#F9EEDA' }}><Ico name="tag" size={24} color="#B8401C" width={2} /></span>
              <span><b>Спеції для страв</b><small>позначте, що є, а решта піде в список</small></span>
            </button>
            <button class="btn-ghost" onClick={() => setAdding(false)}>Скасувати</button>
          </div>
        </div>,
        document.body,
      )}
    </main>
  );
}
