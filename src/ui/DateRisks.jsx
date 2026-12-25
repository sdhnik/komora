import { Ico } from './components.jsx';
import { dayNum, shortDate } from './format.js';

/** Картка Списку: до яких страв не доживе куплене в день закупів trip. Меню й Список сама не змінює. */
export function DateRisks({ risks, names = {}, trip, back, onReturn }) {
  return (
    <section class="card risks" aria-label="Бракуватиме для страви">
      <div class="risks-head">
        <div class="banner-ico"><Ico name="calendar" color="#FF6A3D" width={2} /></div>
        <div class="banner-text">
          <b>Бракуватиме для страви</b>
          <small>Заміни страву в Печі або докупи перед готуванням</small>
        </div>
      </div>
      {risks.map((r) => (
        <div class="risk" key={`${r.date}/${r.recipeId}`}>
          <b>{shortDate(r.date)} · {names[r.recipeId] || 'страва'}</b>
          {r.products.map((p) => <small key={p.id}>{p.name}: {p.until ? `куплене ${dayNum(trip)} придатне до ${dayNum(p.until)}` : `удома не вистачить, а закупи аж ${dayNum(trip)}`}</small>)}
        </div>
      ))}
      {back && <button class="btn-soft" onClick={onReturn}>Повернути закупи на {shortDate(back)}</button>}
    </section>
  );
}
