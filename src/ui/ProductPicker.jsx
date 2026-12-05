import { useState } from 'preact/hooks';
import { Ico, Tile } from './components.jsx';
import { hasNutrition, isLive, isFood } from '../core/nutrition.js';

/** Шторка: вибір товару з каталогу (з пошуком). */
export function ProductPicker({ products, title = 'Який це товар?', onPick, onClose }) {
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const list = products
    .filter(isLive)
    .filter((p) => !query || p.name.toLowerCase().includes(query))
    .sort((a, b) => Number(hasNutrition(a)) - Number(hasNutrition(b)) || a.name.localeCompare(b.name, 'uk'));
  return (
    <div class="sheet-wrap" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div class="sheet" role="dialog" aria-label={title}>
        <div class="sheet-handle" />
        <div class="sheet-head">
          <b>{title}</b>
          <button class="round soft" aria-label="Закрити" onClick={onClose}><Ico name="close" size={16} width={2.2} /></button>
        </div>
        <div class="search" style={{ paddingTop: '10px' }}>
          <label>
            <span style={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>Пошук товару</span>
            <Ico name="search" size={18} color="#6E736F" width={2} />
            <input type="search" placeholder="Пошук" value={q} onInput={(e) => setQ(e.currentTarget.value)} style={{ background: 'var(--soft)', boxShadow: 'none' }} />
          </label>
        </div>
        <div class="sheet-body">
          <div class="pick-list">
            {list.map((p) => (
              <button key={p.id} onClick={() => onPick(p)}>
                <Tile icon={p.icon} />
                <span><b>{p.name}</b>{isFood(p) && <small>{hasNutrition(p) ? 'етикетка заповнена' : 'без етикетки'}</small>}</span>
              </button>
            ))}
            {list.length === 0 && <p class="note" style={{ padding: '16px 4px' }}>Нічого не знайдено</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
