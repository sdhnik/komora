import { parseBought } from '../core/model.js';
import { useEffect, useRef, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { Head, Ico, SyncButton, Tile, Stepper, useKeptScroll } from './components.jsx';
import { foreignLine } from '../core/translate.js';
import { packLabel, daysLabel, isUrgent, boughtLabel, longDate, plural, sizeEditable, buyDaysLabel, dayNum, numDate } from './format.js';
import { buyDaysOf } from '../core/model.js';
import { menuWait } from '../core/plan.js';
import { shopTrip } from '../core/shop.js';
import { addDays, daysBetween } from '../core/dates.js';
import { ProductPicker } from './ProductPicker.jsx';
import { SizeSheet } from './SizeSheet.jsx';
import { ShopDateSheet } from './ShopDateSheet.jsx';
import { DateRisks } from './DateRisks.jsx';
import { groupByAisle } from '../core/aisles.js';

function useLongPress(onLong, ms = 500) {
  const t = useRef(null);
  const fired = useRef(false);
  const clear = () => clearTimeout(t.current);
  return {
    fired,
    handlers: {
      onPointerDown: () => { fired.current = false; t.current = setTimeout(() => { fired.current = true; onLong(); }, ms); },
      onPointerUp: clear, onPointerLeave: clear, onPointerCancel: clear,
      onContextMenu: (e) => e.preventDefault(),
    },
  };
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Анімація покупки (специфікація, «Дизайн і анімації»):
 * 0–150 мс галочка, 150–400 мс пауза з перекресленою назвою, 400–650 мс картка виїжджає, решта підтягується.
 */
// «14.12–20.12»: тиждень, під меню якого купується план.
const weekRange = (mon) => `${dayNum(mon)}–${dayNum(addDays(mon, 6))}`;

function ItemCard({ x, packs, size, setPacks, onBuy, onOpen, onSize, entering, onRemove = null }) {
  const p = x.product;
  const [phase, setPhase] = useState(null); // null | 'check' | 'fade' | 'out'
  const [hint, setHint] = useState(false);
  const foreign = foreignLine(p);
  // Довгий натиск: підказка з англійською й грецькою назвою (з неї — у картку товару); без перекладу — одразу картка.
  const card = useRef(null);
  // Підказка під карткою, а якщо знизу не вміщається (таб-бар) — над нею. Позиція фіксована, щоб не обрізалась.
  const showHint = () => {
    const r = card.current.getBoundingClientRect();
    const H = 56, gap = 6, bottomBar = 96;
    const below = r.bottom + gap + H <= window.innerHeight - bottomBar;
    setHint({ left: r.left + 8, width: r.width - 16, top: below ? r.bottom + gap : r.top - gap - H, below });
  };
  const press = useLongPress(() => { if (foreign) { if (navigator.vibrate) navigator.vibrate(10); showHint(); } else onOpen(); });
  useEffect(() => {
    if (!hint) return undefined;
    const close = () => setHint(false);
    const t = setTimeout(() => {
      document.addEventListener('pointerdown', close, { once: true });
      window.addEventListener('scroll', close, { once: true, capture: true });
    }, 0);
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', close); window.removeEventListener('scroll', close, { capture: true }); };
  }, [hint]);
  const [bold, grey] = packLabel(p, packs, size);
  const custom = size !== p.packSize;
  const buy = () => {
    if (press.fired.current || phase || onRemove) return;
    if (navigator.vibrate) navigator.vibrate(15);
    if (reduced()) { onBuy(p, packs, size); return; }
    setPhase('check');
    setTimeout(() => setPhase('fade'), 150);
    setTimeout(() => setPhase('out'), 400);
    setTimeout(async () => { await onBuy(p, packs, size); setPhase(null); }, 650);
  };
  return (
    <div class={`slot ${phase === 'out' ? 'gone' : ''} ${entering ? 'enter' : ''}`}>
      <div ref={card} class={`card item ${phase ? `buy-${phase}` : ''}`}>
        {!onRemove && <button class="item-hit" aria-label={`Куплено: ${p.name}`} onClick={buy} {...press.handlers} />}
        <Tile icon={p.icon} />
        <div class="item-main">
          <div>
            <div class="item-name"><b>{p.name}</b></div>
            <div class="days-row">
              {x.state.status === 'learning' && !x.plan && !x.edit?.add && <span class="badge approx" title="Приблизно: програма ще вчиться" aria-label="приблизно">≈</span>}
              {x.edit?.add ? <span class="days plan">додано вручну</span>
                : x.eat ? <span class="days">купую {buyDaysLabel(buyDaysOf(p))}</span>
                : x.plan ? <span class="days plan">{x.plan.pack.name && x.plan.pack.size !== p.packSize ? `бери «${x.plan.pack.name}»` : 'для страв тижня'}</span>
                  : <span class={`days ${isUrgent(x.days) ? 'urgent' : ''}`}>{daysLabel(x.days)}</span>}
            </div>
          </div>
          {sizeEditable(p) ? (
            <button class={`pack pack-btn ${custom ? 'custom' : ''}`} onClick={onSize} aria-label={`Розмір упаковки: ${bold}${grey}`}>
              <b>{bold}</b><span>{grey}</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
            </button>
          ) : (
            <div class="pack"><b>{bold}</b><span>{grey}</span></div>
          )}
        </div>
        {hint && createPortal(
          <div class={`item-hint ${hint.below ? 'below' : 'above'}`} role="status" style={{ left: `${hint.left}px`, width: `${hint.width}px`, top: `${hint.top}px` }} onPointerDown={(e) => e.stopPropagation()}>
            <span lang="en">{foreign}</span>
            <button onClick={() => { setHint(false); onOpen(); }}>Відкрити</button>
          </div>,
          document.body,
        )}
        <div class="item-side">
          {onRemove ? (
            <button class="circle remove" aria-label={`Не купувати: ${p.name}`} onClick={onRemove}><i><Ico name="close" size={14} color="#D2401F" width={2.6} /></i></button>
          ) : <button class={`circle ${phase ? 'done' : ''}`} aria-label={`Куплено: ${p.name}`} onClick={buy}>
            <i><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="tick" d="M5 12.5l4.5 4.5L19 7.5" /></svg></i>
          </button>}
          <Stepper value={packs} onDec={() => setPacks(Math.max(1, packs - 1))} onInc={() => setPacks(packs + 1)} />
        </div>
      </div>
    </div>
  );
}

/** Шторка «Завершити закупи»: позначені позиції плану — «не було в магазині». Спершу позначено всі. */
function FinishSheet({ items, onClose, onDone }) {
  const [off, setOff] = useState({});
  const picked = items.filter((x) => !off[x.product.id]);
  return createPortal(
    <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet sheet-auto" role="dialog" aria-label="Чого не було в магазині">
        <div class="sheet-handle" />
        <div class="sheet-head">
          <b>Чого не було в магазині?</b>
          <button class="round soft" aria-label="Закрити" onClick={onClose}><Ico name="close" size={16} width={2.2} /></button>
        </div>
        <p class="note" style={{ padding: '0 0 4px' }}>Піч замінить страви з цими продуктами на те, що є вдома. Зніми позначку з того, що ще купиш.</p>
        <div class="chips">
          {items.map((x) => {
            const on = !off[x.product.id];
            return (
              <button key={x.product.id} class={on ? 'on' : ''} aria-pressed={on} onClick={() => setOff({ ...off, [x.product.id]: on })}>
                {x.product.name}
              </button>
            );
          })}
        </div>
        <button class="btn-big mid" style={{ marginTop: "12px" }} disabled={!picked.length} onClick={() => onDone(picked.flatMap((x) => x.plan.ids))}>
          {picked.length ? `Не було: ${picked.length}` : 'Нічого не позначено'}
        </button>
      </div>
    </div>,
    document.body,
  );
}

// Точного часу не обіцяємо: GitHub запускає складання із затримкою, інколи на години.
const WAIT_TEXT = {
  today: 'Меню складеться саме, інколи із затримкою в кілька годин. Список з’явиться тут сам, Піч відкривати не треба.',
  auto: 'Меню складеться саме за день до закупів, після 9:00, найпізніше в суботу. Тоді з’явиться й Список.',
  manual: 'Автоматичне складання вимкнено. Складіть меню в Печі, і Список з’явиться.',
};

export function ListScreen({ week, data, pending, sync, account, session, risks = [], act, open }) {
  const scroller = useKeptScroll('list');
  const [packsFor, setPacksFor] = useState({});
  const [sizeFor, setSizeFor] = useState({});
  const [sizing, setSizing] = useState(null);
  const [editing, setEditing] = useState(false); // «Змінити»: додати чи прибрати, дотик не купує
  const [adding, setAdding] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const sizeOf = (x) => sizeFor[x.product.id] ?? x.edit?.size ?? x.plan?.pack.size ?? x.product.packSize;
  // Кількість видно одразу, а в базі вона переживає інший екран і перезапуск.
  const setPacks = (x, n) => {
    setPacksFor((m) => ({ ...m, [x.product.id]: n }));
    act.editList(x.product, { packs: n, size: sizeOf(x) });
  };
  // Змінений розмір рахує кількість наново: ручна кількість була для іншої упаковки.
  const dropPacks = (x, size) => {
    setPacksFor(({ [x.product.id]: _, ...rest }) => rest);
    return act.editList(x.product, { packs: null, size });
  };
  // кількість упаковок під вибраний розмір (якщо кількість не змінювали вручну)
  const packsOf = (x) => {
    const id = x.product.id;
    if (packsFor[id]) return packsFor[id];
    if (x.edit?.packs) return x.edit.packs;
    if (x.edit?.add) return 1;
    if (x.plan) { // під план: рівно скільки бракує на страви, цілими упаковками вибраного розміру
      const size = sizeOf(x);
      return x.product.packType === 'weight' ? 1 : x.plan.sizes?.[size] ?? Math.max(1, Math.ceil(x.need / size - 1e-9));
    }
    const size = sizeOf(x);
    if ( size === x.product.packSize || x.need === null) return x.packs;
    let n = Math.max(1, Math.ceil(x.need / size - 1e-9));
    if (x.product.shelfLifeDays) n = Math.min(n, Math.max(1, Math.floor((x.state.rate * x.product.shelfLifeDays) / size)));
    return n;
  };
  const [dating, setDating] = useState(false);
  const [showBought, setShowBought] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [showOff, setShowOff] = useState(false);
  const boughtIds = new Set(session.map((x) => x.product.id));
  // «Перевір у шафі» — лише в день закупів і напередодні (10 грудня): посеред тижня з нього толку немає.
  const check = daysBetween(week.today, week.trip) <= 1 ? week.check : [];
  const planWeek = week.planWeek ?? null; // тиждень плану Печі, під який купуємо (null — без плану)
  // Комора бачить рецепти Печі, а меню на тиждень закупів ще не складено: Список порожній (10 грудня),
  // лишаються тільки «купую й одразу з'їдаю» на сьогодні. Без Печі (приклади) — як раніше.
  const trip = shopTrip(week.today, { ...data.settings, shop: data.shop });
  // Закупи перенесли, і щось не доживе до страви: звичну дату можна повернути, доки вона не минула.
  const back = trip.usual;
  const canReturn = trip.changed && trip.usual >= week.today;
  const wait = planWeek ? null : menuWait(data, week.today);
  const waitWeek = wait?.week ?? null;
  const list = week.list.filter((x) => (x.edit?.add || !boughtIds.has(x.product.id)) && (!waitWeek || x.eat || x.edit?.add));
  const hidden = waitWeek ? [] : (week.hidden ?? []).filter((x) => !boughtIds.has(x.product.id));
  const listed = new Set(list.map((x) => x.product.id));
  const canAdd = data.products.filter((p) => !p.archived && !listed.has(p.id));
  // Позиції плану, які ще не куплено: «Завершити закупи» питає, чого не було в магазині.
  const planLeft = list.filter((x) => x.plan?.ids?.length);
  const byId = new Map(data.products.map((p) => [p.id, p]));
  const notFound = (data.planUse?.missing || []).filter((r) => r.forWeek === planWeek && byId.has(r.productId));
  // Товари страв, яких немає в меню тижня (Піч, «Тиждень»): згорнуто, купити можна й звідси.
  const offMenu = waitWeek ? [] : (week.offMenu ?? []).filter((x) => !boughtIds.has(x.product.id));
  const total = list.length + session.length;
  const empty = data.products.length === 0;
  // Картки, що з'явились після першого показу (наприклад, після «Скасувати»), в'їжджають назад.
  const seen = useRef(null);
  const ids = list.map((x) => x.product.id);
  const fresh = seen.current ? new Set(ids.filter((id) => !seen.current.has(id))) : new Set();
  useEffect(() => { seen.current = new Set(ids); });

  return (
    <main class="screen shell">
      <Head
        left={<SyncButton pending={pending} connected={!!account.sheetId} status={sync.status} onClick={() => (!account.sheetId ? open('settings') : sync.status === 'auth' ? act.signIn().catch((e) => act.later(e.message)) : act.syncNow())} />}
        title="Список"
        sub={longDate(week.today)}
        right={<button class="round dark" aria-label="Сканувати в магазині" onClick={() => open('scan', { mode: 'shop' })}><Ico name="scan" color="#fff" /></button>}
      />

      {check.length > 0 && (
        <div class="card banner">
          <div class="banner-ico"><Ico name="cabinet" color="#FF6A3D" width={2} /></div>
          <div class="banner-text">
            <b>Перевір у шафі</b>
            <small>{check.length} {plural(check.length, ['товар', 'товари', 'товарів'])}, відповідь одним дотиком</small>
          </div>
          <button class="btn" onClick={() => open('check')}>Почати</button>
        </div>
      )}

      {total > 0 && (
        <div class="card progress">
          <div class="progress-top"><b>Куплено {session.length} з {total}</b><span>ще {list.length}</span></div>
          <div class="track"><i style={{ width: `${Math.round((session.length / total) * 100)}%` }} /></div>
        </div>
      )}

      {!empty && (
        <div class="section-title">
          <h2>{planWeek || waitWeek ? `Купити на ${weekRange(planWeek || waitWeek)}` : 'Купити цього тижня'}</h2>
          <button class="date-btn" aria-label={`Закупи ${numDate(week.trip)}. Змінити дату`} onClick={() => setDating(true)}>
            закупи: <b>{numDate(week.trip)}</b>
          </button>
        </div>
      )}

      <div class={`scroll ${editing ? 'editing' : ''}`} ref={scroller}>
      {risks.length > 0 && <DateRisks risks={risks} names={data.recipeNames} trip={week.trip} back={canReturn ? back : null} onReturn={() => act.setShopDate(trip.week, null)} />}
      {groupByAisle(list, data.settings.aisleOrder).map((g) => (
        <section class="aisle" key={g.id} aria-label={g.name}>
          <h3 class="aisle-title"><span>{g.name}</span><small>{g.items.length}</small></h3>
          {g.items.map((x) => (
            <ItemCard
              key={x.product.id}
              x={x}
              packs={packsOf(x)}
              size={sizeOf(x)}
              setPacks={(n) => setPacks(x, n)}
              onSize={() => setSizing(x)}
              onBuy={act.buy}
              onOpen={() => open('product', { id: x.product.id })}
              entering={fresh.has(x.product.id)}
              onRemove={editing ? () => act.editList(x.product, { hide: true, add: null }) : null}
            />
          ))}
        </section>
      ))}

      {empty && (
        <div class="card empty">
          Поки немає товарів.
          <div style={{ marginTop: '14px' }}><button class="btn" onClick={() => open('add')}>Додати товари</button></div>
        </div>
      )}
      {!empty && waitWeek && (
        <div class="card empty">
          <b>{wait.state === 'today' ? 'Закупи сьогодні, чекаємо на меню' : `Меню на ${weekRange(waitWeek)} ще не складено`}</b>
          <div style={{ marginTop: '8px' }}>{WAIT_TEXT[wait.state]}</div>
          {wait.state === 'today' && account.sheetId && (
            <div style={{ marginTop: '14px' }}><button class="btn" disabled={sync.status === 'syncing'} onClick={() => act.syncNow()}>{sync.status === 'syncing' ? 'Перевіряю…' : 'Перевірити зараз'}</button></div>
          )}
        </div>
      )}
      {!empty && !waitWeek && list.length === 0 && (
        <div class="card empty">{session.length ? 'Усе куплено. До наступних закупів!' : check.length ? 'Спершу пройдіть Перевірку: після неї тут з’явиться список.' : 'Цього тижня купувати нічого не треба.'}</div>
      )}

      {hidden.length > 0 && (
        <>
          <button class="collapse" aria-expanded={showHidden} onClick={() => setShowHidden(!showHidden)}>
            <span>Не купувати цього тижня · {hidden.length}</span><small>{showHidden ? 'згорнути' : 'показати'}</small>
          </button>
          {showHidden && hidden.map((x) => (
            <div class="mini" key={x.product.id}>
              <Tile icon={x.product.icon} />
              <div class="mini-text"><b>{x.product.name}</b><small>прибрано вручну, меню не зміниться</small></div>
              <button class="link-btn" onClick={() => act.editList(x.product, { hide: null })}>Повернути</button>
            </div>
          ))}
        </>
      )}

      {!empty && !editing && (
        <button class="btn-soft finish" onClick={() => setEditing(true)}>Змінити Список</button>
      )}

      {notFound.length > 0 && (
        <>
          <div class="aisle-title"><span>Не було в магазині · {notFound.length}</span></div>
          <p class="note" style={{ padding: '0 4px 6px' }}>Піч замінить страви з цими продуктами.</p>
          {notFound.map((r) => {
            const p = byId.get(r.productId);
            return (
              <div class="mini" key={r.id}>
                <Tile icon={p.icon} />
                <div class="mini-text"><b>{p.name}</b><small>не було</small></div>
                <button class="link-btn" onClick={() => act.requestStatus([r.id], 'open')}>Повернути</button>
              </div>
            );
          })}
        </>
      )}

      {offMenu.length > 0 && !editing && (
        <>
          <button class="collapse" aria-expanded={showOff} onClick={() => setShowOff(!showOff)}>
            <span>Не в меню цього тижня · {offMenu.length}</span><small>{showOff ? 'згорнути' : 'показати'}</small>
          </button>
          {showOff && offMenu.map((x) => (
            <ItemCard
              key={x.product.id}
              x={x}
              packs={packsOf(x)}
              size={sizeOf(x)}
              setPacks={(n) => setPacks(x, n)}
              onSize={() => setSizing(x)}
              onBuy={act.buy}
              onOpen={() => open('product', { id: x.product.id })}
            />
          ))}
        </>
      )}

      {session.length > 0 && (
        <>
          <button class="collapse" aria-expanded={showBought} onClick={() => setShowBought(!showBought)}>
            <span>Куплено · {session.length}</span><small>{showBought ? 'згорнути' : 'показати'}</small>
          </button>
          {showBought && session.map((x) => (
            <div class="mini" key={x.product.id}>
              <Tile icon={x.product.icon} />
              <div class="mini-text"><b class="strike">{x.product.name}</b><small>{boughtLabel(x.product, parseBought(x.event.value, x.product).packs, parseBought(x.event.value, x.product).size)}</small></div>
              <button class="link-btn" onClick={() => act.undo(x.event)}>Повернути</button>
            </div>
          ))}
        </>
      )}
      {planLeft.length > 0 && !editing && (
        <button class="btn-soft finish" onClick={() => setFinishing(true)}>Завершити закупи</button>
      )}
      </div>
      {editing && (
        <div class="edit-bar">
          <button class="btn-soft" onClick={() => setAdding(true)}><Ico name="plus" size={18} width={2.4} />Додати товар</button>
          <button class="btn-big mid" onClick={() => setEditing(false)}>Готово</button>
        </div>
      )}
      {finishing && (
        <FinishSheet
          items={planLeft}
          onClose={() => setFinishing(false)}
          onDone={async (ids) => { setFinishing(false); await act.requestStatus(ids, 'missing'); }}
        />
      )}
      {adding && createPortal(
        <ProductPicker
          products={canAdd}
          title="Що додати до Списку?"
          onClose={() => setAdding(false)}
          onPick={async (p) => {
            setAdding(false);
            setPacksFor(({ [p.id]: _, ...rest }) => rest);
            await act.editList(p, { add: true, hide: null });
          }}
        />,
        document.body,
      )}
      {dating && (
        <ShopDateSheet today={week.today} settings={{ ...data.settings, shop: data.shop }} onPick={act.setShopDate} onClose={() => setDating(false)} />
      )}
      {sizing && (
        <SizeSheet
          x={sizing}
          size={sizeOf(sizing)}
          onClose={() => setSizing(null)}
          onPick={(size) => {
            dropPacks(sizing, size);
            setSizeFor({ ...sizeFor, [sizing.product.id]: size });
            setSizing(null);
          }}
          onMakeDefault={async (size) => {
            const { [sizing.product.id]: _, ...rest } = sizeFor;
            setSizeFor(rest);
            setSizing(null);
            if (sizing.edit?.size) await dropPacks(sizing, null);
            await act.saveEdit(sizing.product, { packSize: size });
          }}
        />
      )}
    </main>
  );
}
