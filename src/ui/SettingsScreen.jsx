import { VERSION as CORE_VERSION } from 'hospoda-core';
import { useRef, useState } from 'preact/hooks';
import { Head, Ico, Stepper } from './components.jsx';
import { dayMonth, plural } from './format.js';
import { GoogleSignIn } from './SyncForm.jsx';
import { todayISO } from '../core/dates.js';
import { getGeminiKey, setGeminiKey, maskKey, nextKey } from '../core/labelPhoto.js';
import { aisleOrder, aisleName, moveAisle } from '../core/aisles.js';

const when = (iso) => {
  if (!iso) return 'ще не було';
  const d = new Date(iso);
  const hm = d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' });
  const day = todayISO(d);
  return day === todayISO() ? `сьогодні о ${hm}` : `${dayMonth(day)} о ${hm}`;
};

const DAYS = [[1, 'Пн', 'Понеділок'], [2, 'Вт', 'Вівторок'], [3, 'Ср', 'Середа'], [4, 'Чт', 'Четвер'], [5, 'Пт', 'Пʼятниця'], [6, 'Сб', 'Субота'], [7, 'Нд', 'Неділя']];

export function SettingsScreen({ data, pending, sync, account, act, back, open }) {
  const s = data.settings;
  const [sureRestore, setSureRestore] = useState(null);
  const [sureWipe, setSureWipe] = useState(false);
  const [error, setError] = useState('');
  const file = useRef(null);

  const onFile = async (e) => {
    const f = e.currentTarget.files?.[0];
    e.currentTarget.value = '';
    if (!f) return;
    try {
      setError('');
      setSureRestore(JSON.parse(await f.text()));
    } catch {
      setError('Не вдалося прочитати файл');
    }
  };
  const restore = async () => {
    try {
      await act.restoreFile(sureRestore);
      setSureRestore(null);
    } catch (err) {
      setError(err.message);
      setSureRestore(null);
    }
  };

  return (
    <main class="screen no-tabs">
      <Head left={<button class="round" aria-label="Назад" onClick={back}><Ico name="back" size={20} width={2} /></button>} title="Налаштування" />

      <h2 class="set-title">Покупки</h2>
      <div class="card set-card">
        <div>
          <b>День покупок</b>
          <small>Якщо магазин зачинено, ідіть напередодні: список той самий</small>
        </div>
        <div class="days7">
          {DAYS.map(([n, short, full]) => (
            <button key={n} class={s.shoppingDay === n ? 'on' : ''} aria-pressed={s.shoppingDay === n} aria-label={full} onClick={() => act.saveSettings({ shoppingDay: n })}>{short}</button>
          ))}
        </div>
        <div class="set-row">
          <div><b>Запас днів</b><small>Брати понад тиждень, на випадок затримки</small></div>
          <Stepper value={s.bufferDays} onDec={() => act.saveSettings({ bufferDays: Math.max(0, s.bufferDays - 1) })} onInc={() => act.saveSettings({ bufferDays: Math.min(3, s.bufferDays + 1) })} />
        </div>
      </div>

      <h2 class="set-title">Порядок відділів</h2>
      <div class="card set-card">
        <small style={{ marginTop: 0 }}>Список іде в цьому порядку. Поставте відділи так, як ви йдете своїм магазином.</small>
        <div class="aisle-order">
          {aisleOrder(s.aisleOrder).map((id, i, all) => (
            <div key={id}>
              <i class="n">{i + 1}</i>
              <span>{aisleName(id)}</span>
              <button aria-label={`${aisleName(id)}: вище`} disabled={i === 0} onClick={() => act.saveSettings({ aisleOrder: moveAisle(s.aisleOrder, id, -1) })}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
              </button>
              <button aria-label={`${aisleName(id)}: нижче`} disabled={i === all.length - 1} onClick={() => act.saveSettings({ aisleOrder: moveAisle(s.aisleOrder, id, 1) })}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
              </button>
            </div>
          ))}
        </div>
      </div>

      <h2 class="set-title">Google і таблиця «Господа»</h2>
      {!account.sheetId ? (
        <div class="card set-card">
          <div class="set-row" style={{ border: 0, paddingTop: 0 }}>
            <div class="set-ico" style={{ background: '#EEF0EC' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#A4A9A5" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7z" /></svg>
            </div>
            <div style={{ flex: 1 }}><b>Не підключено</b><small>{pending} {plural(pending, ['зміна чекає', 'зміни чекають', 'змін чекають'])} на відправку</small></div>
          </div>
          <GoogleSignIn onSignIn={() => act.signIn()} />
          <p class="note" style={{ padding: 0, textAlign: 'left' }}>Таблицю «Господа» на вашому Google Drive створить перший застосунок, у який ви ввійдете. Піч бачить ту саму таблицю.</p>
        </div>
      ) : (
        <div class="card set-card">
          <div class="set-row" style={{ border: 0, paddingTop: 0 }}>
            <div class="set-ico" style={{ background: sync.status === 'error' || sync.status === 'auth' || sync.status === 'held' ? '#FFEDE5' : '#E3F2E8' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={sync.status === 'error' || sync.status === 'auth' || sync.status === 'held' ? '#D2401F' : '#2E7D57'} stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 9.5H7z" />
                {sync.status === 'error' || sync.status === 'auth' || sync.status === 'held' ? <path d="M12 10.5v3M12 15.8v.01" stroke-width="2" /> : <path d="M9.5 13.5l2 2 3.5-3.5" />}
              </svg>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <b>{!account.signedIn ? 'Вхід минув' : sync.status === 'syncing' ? 'Синхронізую…' : sync.status === 'error' ? 'Помилка синхронізації' : sync.status === 'held' ? 'Відправлено не все' : 'Синхронізовано'}</b>
              <small>{!account.signedIn ? 'Google пускає на годину. Увійдіть ще раз, щоб відправити зміни' : sync.status === 'error' || sync.status === 'held' ? sync.error : `Останній раз ${when(sync.lastSync)}${pending ? ` · ${pending} ${plural(pending, ['зміна чекає', 'зміни чекають', 'змін чекають'])}` : ' · нічого не чекає'}`}</small>
            </div>
          </div>
          <div class="kv">
            <div><span>Акаунт</span><b>{account.email || '—'}</b></div>
            <div><span>Таблиця</span><b><a href={`https://docs.google.com/spreadsheets/d/${account.sheetId}/edit`} target="_blank" rel="noopener" class="sheet-link">Відкрити «Господа»<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg></a></b></div>
            {sync.eventsTotal !== null && <div><span>Подій у таблиці</span><b>{sync.eventsTotal}</b></div>}
          </div>
          {!account.signedIn ? (
            <GoogleSignIn cta="Увійти ще раз" onSignIn={() => act.signIn()} />
          ) : (
            <div class="two">
              <button class="btn-dark" disabled={sync.status === 'syncing'} onClick={act.syncNow}>{sync.status === 'syncing' ? 'Зачекайте…' : 'Синхронізувати'}</button>
              <button class="btn-soft" style={{ height: '48px', borderRadius: '14px', boxShadow: 'none', background: '#F3F4F1' }} onClick={act.signOut}>Вийти</button>
            </div>
          )}
        </div>
      )}

      <h2 class="set-title">Каталог</h2>
      <div class="card set-list">
        <button onClick={() => open('labels')}>
          <Ico name="tag" size={22} width={1.8} />
          <span><b>Етикетки</b><small>Калорії, білки, вуглеводи, жири і штрихкоди товарів</small></span>
        </button>
        <GeminiKey />
      </div>

      <h2 class="set-title">Резервна копія</h2>
      <div class="card set-list">
        <button onClick={act.backup}>
          <Ico name="download" size={22} width={1.8} />
          <span><b>Зберегти копію у файл</b><small>{s.lastBackupAt ? `Остання: ${dayMonth(s.lastBackupAt.slice(0, 10))}` : 'Ще не зберігали'}</small></span>
        </button>
        <button onClick={() => file.current?.click()}>
          <Ico name="upload" size={22} width={1.8} />
          <span><b>Відновити з файлу</b><small>Замінить поточні дані</small></span>
        </button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={onFile} />
      </div>
      {sureRestore && (
        <div class="card confirm">
          <p>Замінити всі поточні дані копією {sureRestore.exportedAt ? `від ${dayMonth(sureRestore.exportedAt.slice(0, 10))}` : ''}? Товарів у копії: {sureRestore.products?.length ?? 0}.</p>
          <div class="two">
            <button class="btn-soft" onClick={() => setSureRestore(null)}>Скасувати</button>
            <button class="btn-big" style={{ height: '52px', fontSize: '15px', borderRadius: '16px' }} onClick={restore}>Відновити</button>
          </div>
        </div>
      )}
      {error && <p class="note" style={{ color: '#D2401F' }}>{error}</p>}

      <h2 class="set-title">Інше</h2>
      <div class="card set-list">
        <button class="danger" onClick={() => (sureWipe ? (act.wipe(), setSureWipe(false)) : setSureWipe(true))}>
          <Ico name="trash" size={22} width={1.8} />
          <span><b>{sureWipe ? 'Точно видалити все?' : 'Видалити всі дані'}</b><small>{sureWipe ? 'Натисніть ще раз. Спершу краще зберегти копію' : 'Товари, історію і налаштування'}</small></span>
        </button>
      </div>

      <p class="note" style={{ textAlign: 'center', paddingTop: '10px' }}>Комора {__APP_VERSION__} · ядро {CORE_VERSION}</p>
    </main>
  );
}

function GeminiKey() {
  const [key, setKey] = useState(getGeminiKey);
  const [edit, setEdit] = useState(false);
  const [draft, setDraft] = useState('');
  if (!edit) {
    return (
      <button onClick={() => { setDraft(''); setEdit(true); }}>
        <Ico name="camera" size={22} width={1.8} />
        <span><b>Фото етикеток</b><small>{key ? `Ключ Gemini додано · ${maskKey(key)}` : 'Додайте ключ Gemini, щоб числа читались з фото'}</small></span>
      </button>
    );
  }
  // PK-03 (FAM-099): поле відкривається порожнім, ключ не показується; «Скасувати» й порожнє поле ключ не видаляють.
  const save = () => { setGeminiKey(nextKey(key, draft)); setKey(getGeminiKey()); setDraft(''); setEdit(false); };
  const remove = () => { setGeminiKey(''); setKey(getGeminiKey()); setDraft(''); setEdit(false); };
  return (
    <div class="key-edit">
      <b>Ключ Gemini</b>
      <small>{key ? `Зараз додано ключ ${maskKey(key)}. Щоб замінити, вставте новий.` : 'Ключа ще немає.'} Створіть безкоштовний ключ на <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com/apikey</a> і вставте сюди. Він зберігається лише на цьому телефоні. Фото етикеток з цим ключем обробляє Google Gemini. Порада: у Google Cloud обмежте ключ лише Generative Language API і сайтом sdhnik.github.io.</small>
      <input type="password" value={draft} placeholder={key ? 'Новий ключ' : 'AIza…'} autocomplete="off" autocapitalize="off" spellcheck={false} onInput={(e) => setDraft(e.currentTarget.value)} />
      <div class="two">
        <button class="btn-dark" disabled={!draft.trim()} onClick={save}>Зберегти</button>
        <button class="btn-soft" style={{ height: '48px', borderRadius: '14px', boxShadow: 'none', background: '#F3F4F1' }} onClick={() => { setDraft(''); setEdit(false); }}>Скасувати</button>
      </div>
      {key && <button class="btn-soft" style={{ height: '40px', borderRadius: '14px', boxShadow: 'none', background: 'transparent' }} onClick={remove}>Видалити ключ</button>}
    </div>
  );
}
