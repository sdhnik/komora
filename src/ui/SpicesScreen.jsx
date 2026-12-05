import { useState } from 'preact/hooks';
import { Head, Ico, Tile } from './components.jsx';
import { SPICE_KIT, existingSpice } from '../core/spices.js';

/** Спеції для страв Печі: позначити, що є вдома, і що купити. */
export function SpicesScreen({ data, act, back }) {
  const [pick, setPick] = useState({}); // name → 'have' | 'buy'
  const [busy, setBusy] = useState(false);
  const rows = SPICE_KIT.map((s) => ({ s, p: existingSpice(data.products, s) }));
  const chosen = rows.filter(({ s }) => pick[s.name]);
  const have = chosen.filter(({ s }) => pick[s.name] === 'have').length;
  const buy = chosen.length - have;
  const set = (name, v) => setPick({ ...pick, [name]: pick[name] === v ? undefined : v });
  const all = (v) => setPick(Object.fromEntries(rows.map(({ s }) => [s.name, v])));

  const save = async () => {
    if (!chosen.length || busy) return;
    setBusy(true);
    try {
      await act.addSpices(chosen.map(({ s }) => ({ spice: s, have: pick[s.name] === 'have' })));
      back();
    } finally { setBusy(false); }
  };

  return (
    <main class="screen no-tabs">
      <Head left={<button class="round" aria-label="Назад" onClick={back}><Ico name="back" size={20} width={2} /></button>} title="Спеції для страв" sub={`${SPICE_KIT.length} з рецептів Печі`} />
      <p class="note" style={{ padding: '0 4px' }}>Позначте, що вже є вдома. Решту позначте «Купити», і вона з’явиться в Списку.</p>
      <div class="two" style={{ marginBottom: '10px' }}>
        <button class="btn-chip" onClick={() => all('have')}>Усе є</button>
        <button class="btn-chip" onClick={() => all('buy')}>Усе купити</button>
      </div>
      <div class="spice-list">
        {rows.map(({ s, p }) => (
          <div class="spice-row card" key={s.name}>
            <Tile icon={s.icon} />
            <span><b>{s.name}</b><small>{p && !p.archived ? 'вже в Запасах · ' : ''}{s.for}</small></span>
            <div class="spice-seg" role="group" aria-label={s.name}>
              <button class={pick[s.name] === 'have' ? 'on have' : ''} aria-pressed={pick[s.name] === 'have'} onClick={() => set(s.name, 'have')}>Є</button>
              <button class={pick[s.name] === 'buy' ? 'on buy' : ''} aria-pressed={pick[s.name] === 'buy'} onClick={() => set(s.name, 'buy')}>Купити</button>
            </div>
          </div>
        ))}
      </div>
      <div class="sticky-save">
        <button class="btn-big" disabled={!chosen.length || busy} style={{ background: chosen.length ? undefined : '#C9CDC8' }} onClick={save}>
          {chosen.length ? `Зберегти: є ${have}, купити ${buy}` : 'Позначте спеції'}
        </button>
      </div>
    </main>
  );
}
