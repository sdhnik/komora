import { createPortal } from 'preact/compat';
import { Ico } from './components.jsx';
import { dayNum, shortDate } from './format.js';
import { shopChoice } from '../core/shop.js';
import { addDays } from '../core/dates.js';

const range = (w) => `${dayNum(w)} – ${dayNum(addDays(w, 6))}`;

/** Шторка: дата закупів лише на цей тиждень (дотик до дати в заголовку Списку). */
export function ShopDateSheet({ today, settings, onPick, onClose }) {
  const { week, trip, usual, options, missed } = shopChoice(today, settings);
  const pick = (w, date) => { onPick(w, date); onClose(); };
  return createPortal(
    <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet sheet-auto" role="dialog" aria-label="Дата закупів">
        <div class="sheet-handle" />
        <div class="sheet-head">
          <b>Закупи на {range(week)}</b>
          <button class="round soft" aria-label="Закрити" onClick={onClose}><Ico name="close" size={16} width={2.2} /></button>
        </div>
        <p class="note" style={{ padding: '0 0 4px' }}>Лише на цей тиждень. Меню й уже куплене не зміняться.</p>
        <div class="chips">
          {options.map((d) => (
            <button key={d} class={d === trip ? 'on' : ''} aria-pressed={d === trip} onClick={() => pick(week, d)}>
              {d === today ? 'сьогодні, ' : ''}{shortDate(d)}{d === usual ? ' · звичний день' : ''}
            </button>
          ))}
        </div>
        {missed && (
          <button class="btn-ghost" style={{ color: '#E0532A' }} onClick={() => pick(missed.week, null)}>
            Не їздили {shortDate(missed.trip)}? Повернути закупи на {shortDate(missed.usual)}
          </button>
        )}
      </div>
    </div>,
    document.body,
  );
}
