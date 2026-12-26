import { createPortal } from 'preact/compat';
import { Ico } from './components.jsx';
import { ShopCalendar } from './ShopCalendar.jsx';
import { shortDate } from './format.js';
import { shopChoice } from '../core/shop.js';

/** Шторка: дата закупів лише на цей тиждень (дотик до дати в заголовку Списку). */
export function ShopDateSheet({ today, settings, onPick, onClose }) {
  const { week, trip, usual, options, missed } = shopChoice(today, settings);
  const pick = (w, date) => { onPick(w, date); onClose(); };
  return createPortal(
    <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet sheet-auto" role="dialog" aria-label="Дата закупів">
        <div class="sheet-handle" />
        <div class="sheet-head">
          <div>
            <b>Коли закупи?</b>
            <p class="note" style={{ padding: 0 }}>Лише на цей тиждень. Меню не зміниться.</p>
          </div>
          <button class="round soft" aria-label="Закрити" onClick={onClose}><Ico name="close" size={16} width={2.2} /></button>
        </div>
        <ShopCalendar week={week} today={today} choice={{ trip, usual, options }} onPick={(d) => pick(week, d)} />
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
