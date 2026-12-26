import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { komoraStorage, onKomoraStorage, migrateIconSet, migrateSpiceIcons, migrateStorage, loadAll, addEvent, undoEvent, saveProduct, deleteProduct, pendingCount, importBackup, exportBackup, saveSettings, saveShopRow, enqueueAll, getMeta, setMeta, setRequestStatus, saveListEdit } from '../db.js';
import { syncNow, localQueueState } from '../sync.js';
import { hospoda, AuthNeeded } from '../hospoda.js';
import { onStorageEvent, createSyncLoop } from 'hospoda-core';
import { updateState, onUpdate, applyUpdate } from '../update.js';
import { noticeOf, heldText } from '../notice.js';
import { matchIcon, hasIcon, SPICE_ICON_IDS, NEW_ICON_IDS, OLD_GENERIC_ICONS, HOUSEHOLD_ICON_IDS, OLD_HOUSEHOLD_ICONS } from '../core/icons.js';
import { legacyMatch } from '../core/icons-legacy.js';
import { buildWeek, replay, forecast, boughtValue, cookOf } from '../core/model.js';
import { cookUsage, deductMode } from '../core/cooklog.js';
import { todayISO, addDays } from '../core/dates.js';
import { shopTrip } from '../core/shop.js';
import { shopDateRow, shopDayRow } from 'hospoda-core/shopping';
import { weekPlanUse, menuWait, shopWeekOf, WAIT_SYNC_MIN } from '../core/plan.js';
import { applyListEdits, editsOf } from '../core/listEdits.js';
import { dateRisks } from '../core/dateRisks.js';
import { TabBar, Toast, Notice } from './components.jsx';
import { ListScreen } from './ListScreen.jsx';
import { CheckScreen } from './CheckScreen.jsx';
import { StockScreen } from './StockScreen.jsx';
import { ProductScreen } from './ProductScreen.jsx';
import { SettingsScreen } from './SettingsScreen.jsx';
import { AddScreen } from './AddScreen.jsx';
import { EditScreen } from './EditScreen.jsx';
import { WelcomeScreen } from './WelcomeScreen.jsx';
import { ScanScreen } from './ScanScreen.jsx';
import { LabelsScreen, LabelScreen } from './LabelsScreen.jsx';
import { guessProduct } from '../core/catalog.js';
import { storagePatch } from '../core/storage.js';
import { draftToProduct } from './ProductForm.jsx';
import { SpicesScreen } from './SpicesScreen.jsx';
import { spiceProduct, existingSpice } from '../core/spices.js';
import { withCode, typicalFields, withLabel, labelOf, useCode, dropCode, hasNutrition } from '../core/nutrition.js';

// Маршрут: вкладка (list | stock) + необов'язковий екран поверх неї.
// Екрани поверх кладуться в history, тож системна кнопка «назад» на Android працює.
const initialRoute = () => history.state?.route ?? { tab: 'list' };

// Старі загальні іконки → нові (якщо назва нічого точнішого не підказала).
const RENAMED_ICONS = {
  bowl: 'yogurt', curd: 'cottage_cheese', grain: 'rice', greens: 'lettuce', herb: 'herbs', berries: 'mixed_berries',
  jar: 'passata', canned: 'canned_food', maple: 'maple_syrup', sweetpotato: 'sweet_potato',
  poultry: 'poultry', meat: 'meat', fish: 'fish', salt: 'salt', olive: 'olive', rice: 'rice', beans: 'beans', nuts: 'nuts', croissant: 'croissant', grapes: 'grapes', tomato: 'tomato', honey: 'honey', pasta: 'pasta',
};

export function App() {
  const [data, setData] = useState(null);
  const [pending, setPending] = useState(0);
  const [route, setRoute] = useState(initialRoute);
  const [toast, setToast] = useState(null);
  const [today, setToday] = useState(todayISO());
  const timer = useRef(null);
  const [sync, setSync] = useState({ status: 'idle', error: null, lastSync: null, eventsTotal: null });
  // Обліковий запис Google і таблиця «Господа»: { email, signedIn, sheetId, pending }.
  const [account, setAccount] = useState({ email: '', signedIn: false, sheetId: '', pending: 0 });
  // Оновлення й сумісність (PK-04): плашка «Є нова версія», зміни, що чекають, база лише для читання.
  const [compat, setCompat] = useState({ update: updateState(), storageEvent: '', held: 0, heldReason: '' });
  // База цього пристрою незнайома цій версії: показуємо лише плашку, а не порожній екран.
  const [fatal, setFatal] = useState(null);

  // Скільки змін чекають і чому: локальна черга Комори й черга ядра. Без мережі.
  const heldOf = async (st) => {
    const local = await localQueueState();
    return { held: local.held + (st.held || 0), heldReason: local.heldReason || st.heldReason || '' };
  };
  const reload = async () => {
    try {
      const [d, n, st] = await Promise.all([loadAll(), pendingCount(), hospoda.status()]);
      const h = await heldOf(st);
      setData(d);
      setAccount(st);
      setPending(n + st.pending);
      // База відкрилась: «закрийте інші вкладки» більше не актуальне.
      setCompat((c) => ({ ...c, ...h, storageEvent: c.storageEvent === 'blocked' ? '' : c.storageEvent }));
      setToday(todayISO());
    } catch (err) {
      if (err?.name === 'UpdateRequired') setFatal(err);
      else throw err;
    }
  };
  const refreshPending = async () => {
    const [n, st] = await Promise.all([pendingCount(), hospoda.status()]);
    const h = await heldOf(st);
    setAccount(st);
    setPending(n + st.pending);
    setCompat((c) => ({ ...c, ...h }));
  };

  // Синхронізація: тиха у фоні; при ручному запуску — з повідомленням.
  const syncOnce = async (manual = false) => {
    const st = await hospoda.status();
    if (!st.sheetId) return null;
    if (!st.signedIn) {
      setSync((x) => ({ ...x, status: 'auth', error: 'Потрібно увійти в Google' }));
      setAccount(st);
      return null;
    }
    setSync((x) => ({ ...x, status: 'syncing' }));
    try {
      const r = await syncNow(hospoda);
      const meta = await getMeta('syncState');
      // Частина змін чекає (оновлення чи виправлення): не кажемо «Синхронізовано».
      const held = r?.held || 0;
      const heldMsg = held ? heldText(held, r.heldReason) : null;
      setSync({ status: held ? 'held' : 'ok', error: heldMsg, lastSync: meta?.lastSync ?? null, eventsTotal: r?.eventsTotal ?? null });
      // Меню, закупи чи дата могли змінитися й без нових подій, тож екран оновлюється після кожної синхронізації.
      if (r) await reload();
      else await refreshPending();
      if (manual) showToast(heldMsg || 'Синхронізовано');
      return true;
    } catch (err) {
      const auth = err instanceof AuthNeeded;
      setSync((x) => ({ ...x, status: auth ? 'auth' : 'error', error: auth ? 'Потрібно увійти в Google' : err.message }));
      await refreshPending();
      if (manual) showToast(auth ? 'Потрібно увійти в Google' : err.message);
      return auth ? null : false;
    }
  };
  // Прохання під час синхронізації чекає на свою чергу, а після помилки спроба повторюється сама (createSyncLoop).
  const latest = useRef(null);
  latest.current = syncOnce;
  const loop = useRef(null);
  loop.current ||= createSyncLoop({ run: (manual) => latest.current(manual) });
  const runSync = (manual = false) => loop.current.request(manual);

  /** Вхід (лише з дотику) → таблиця «Господа» → усе локальне в чергу, якщо цей пристрій ще не писав у неї. */
  const signIn = async () => {
    await hospoda.signIn();
    const sheet = await hospoda.connect();
    if ((await getMeta('linkedSheet')) !== sheet.id) {
      await enqueueAll();
      await setMeta('linkedSheet', sheet.id);
    }
    await reload();
    await runSync(true);
  };

  useEffect(() => {
    hospoda.init()
      .then(() => migrateIconSet('migr-icons-3', { match: matchIcon, legacyMatch, hasIcon, renamed: RENAMED_ICONS }))
      .then(() => migrateSpiceIcons('migr-spice-icons-1', { match: matchIcon, generic: new Set(['spices', 'dried_herbs', 'sugar', 'herbs']), fresh: SPICE_ICON_IDS }))
      .then(() => migrateSpiceIcons('migr-new-icons-1', { match: matchIcon, generic: OLD_GENERIC_ICONS, fresh: NEW_ICON_IDS }))
      .then(() => migrateSpiceIcons('migr-household-icons-1', { match: matchIcon, generic: OLD_HOUSEHOLD_ICONS, fresh: HOUSEHOLD_ICON_IDS }))
      .then(() => migrateStorage('migr-storage-1', storagePatch))
      .catch(() => {}).then(() => reload()).then(() => runSync());
    getMeta('syncState').then((m) => m?.lastSync && setSync((x) => ({ ...x, lastSync: m.lastSync, eventsTotal: m.eventsTotal ?? null })));
    const onPop = (e) => setRoute(e.state?.route ?? { tab: 'list' });
    const onVisible = () => document.visibilityState === 'visible' && reload().then(() => runSync());
    const onOnline = () => runSync();
    const stopUpdate = onUpdate((update) => setCompat((c) => ({ ...c, update })));
    const onStorage = (e) => setCompat((c) => ({ ...c, storageEvent: e.type === 'incompatible' ? c.storageEvent : e.type }));
    const stopCoreStorage = onStorageEvent(onStorage);
    const stopLocalStorage = onKomoraStorage(onStorage);
    // Токен Google живе годину: перший дотик після паузи сам продовжує вхід, без кнопки «Увійти».
    const stopKeep = hospoda.keepSignedIn(() => runSync());
    window.addEventListener('popstate', onPop);
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      loop.current.stop();
      stopKeep();
      stopUpdate();
      stopCoreStorage();
      stopLocalStorage();
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  // Є нові зміни — відправляємо за кілька секунд (кілька дотиків поспіль підуть разом).
  useEffect(() => {
    if (!pending || !account.sheetId || !account.signedIn) return;
    const t = setTimeout(() => runSync(), 2500);
    return () => clearTimeout(t);
  }, [pending, account.sheetId, account.signedIn]);

  // Закупи сьогодні, а меню ще немає: доки Комора відкрита, раз на кілька хвилин перевіряємо, чи воно з'явилося.
  const waiting = !!data && menuWait(data, today)?.state === 'today';
  useEffect(() => {
    if (!waiting || !account.sheetId) return;
    const t = setInterval(() => document.visibilityState === 'visible' && runSync(), WAIT_SYNC_MIN * 60000);
    return () => clearInterval(t);
  }, [waiting, account.sheetId]);

  const settings = useMemo(() => data && { ...data.settings, shop: data.shop }, [data]);
  const usage = useMemo(() => data && cookUsage(data.cooklog, data.products, data.freezer), [data]);
  // План тижня з Печі: якщо підтверджено, меню й кількості беруться з нього.
  const planNow = useMemo(() => data && weekPlanUse(data.planUse, today, shopTrip(today, settings).trip, data.events, data.products), [data, today]);
  const week = useMemo(() => {
    if (!data) return data;
    const built = buildWeek(data.products, data.events, settings, today, usage, planNow?.menu ?? data.menuUse, planNow?.requests ?? null, planNow?.counted ?? null, planNow?.dishes ?? null);
    return applyListEdits(built, editsOf(data.listEdits, shopWeekOf(built.trip)), data.events);
  }, [data, today, usage, planNow]);

  // Чого з цих закупів не вистачить до страви через термін: видно, щойно змінили дату, з будь-якого пристрою.
  const risks = useMemo(() => {
    if (!data || !planNow?.dishes) return [];
    const { trip, next, usual } = shopTrip(today, settings);
    return dateRisks({ dishes: planNow.dishes, products: data.products, events: data.events, usage, trip, next, usual });
  }, [data, today, usage, planNow]);

  // Що куплено в цей похід: з дня перед закупами, а посеред тижня — за сьогодні.
  const session = useMemo(() => {
    if (!week) return [];
    const eve = addDays(week.trip, -1);
    const start = today < eve ? today : eve;
    const out = [];
    for (const x of week.items) {
      const buys = x.state.history.filter((e) => e.type === 'bought' && e.date >= start);
      if (buys.length) out.push({ ...x, event: buys[buys.length - 1] });
    }
    return out;
  }, [week, today]);

  const navigate = (next) => {
    history.pushState({ route: next }, '');
    setRoute(next);
    window.scrollTo(0, 0);
  };
  const open = (screen, extra = {}) => navigate({ tab: route.tab, screen, ...extra });
  // Замінити поточний екран, не додаючи кроку в історію (сканер → картка товару).
  const replace = (screen, extra = {}) => {
    const next = { tab: route.tab, screen, ...extra };
    history.replaceState({ route: next }, '');
    setRoute(next);
    window.scrollTo(0, 0);
  };
  const back = () => (history.state?.route?.screen ? history.back() : setRoute({ tab: route.tab }));
  const setTab = (tab) => {
    history.replaceState({ route: { tab } }, '');
    setRoute({ tab });
    window.scrollTo(0, 0);
  };

  const showToast = (text, undo) => {
    clearTimeout(timer.current);
    setToast({ text, undo });
    timer.current = setTimeout(() => setToast(null), 6000);
  };
  const withUndo = (text, ev) =>
    showToast(text, async () => {
      clearTimeout(timer.current);
      setToast(null);
      await undoEvent(ev);
      reload();
    });

  const act = {
    // code — відсканований у магазині штрихкод: калорії товару тепер з етикетки цієї марки.
    buy: async (p, packs, size, code = null) => {
      const patch = code ? useCode(p, code) : null;
      if (patch) await saveProduct({ ...p, ...patch }, { base: p });
      const ev = await addEvent(p.id, 'bought', boughtValue(packs, size, p));
      await reload();
      withUndo(`Куплено: ${p.name}`, ev);
    },
    undo: async (ev) => { await undoEvent(ev); reload(); },
    // «Не було в магазині»: Піч перебудує страви без цих товарів; «Повернути» — назад у Список.
    requestStatus: async (ids, status) => { await setRequestStatus(ids, status); await reload(); },
    // Ручна зміна Списку на цей тиждень: залишків, запитів Печі й меню не чіпає.
    editList: async (p, patch) => { await saveListEdit(shopWeekOf(week.trip), p.id, patch); await reload(); },
    answer: async (p, value) => { await addEvent(p.id, 'checked', value); await reload(); },
    ranOut: async (p) => {
      const ev = await addEvent(p.id, 'ranOut');
      await reload();
      withUndo(`${p.name}: додано в список`, ev);
    },
    refine: async (p, value) => {
      const ev = await addEvent(p.id, 'checked', value);
      await reload();
      withUndo('Залишок уточнено', ev);
    },
    archive: async (p, archived) => {
      await saveProduct({ ...p, archived }, { base: p });
      if (!archived) await addEvent(p.id, 'added'); // повернений товар вчиться заново
      await reload();
      showToast(archived ? `${p.name}: в архіві` : `${p.name}: повернуто`);
    },
    remove: async (p) => {
      await deleteProduct(p.id);
      back();
      await reload();
      showToast(`${p.name}: видалено`);
    },
    later: (what) => showToast(what),
    syncNow: () => runSync(true),
    signIn: async ({ restore = false } = {}) => {
      if (restore) await saveSettings({ ...(await loadAll()).settings, welcomed: true });
      await signIn();
    },
    signOut: async () => {
      await hospoda.signOut();
      setSync({ status: 'idle', error: null, lastSync: null, eventsTotal: null });
      await reload();
      showToast('Ви вийшли з Google');
    },
    saveSettings: async (patch) => {
      await saveSettings({ ...data.settings, ...patch });
      await reload();
    },
    // Дата закупів: звичний день і разова зміна тижня. Меню й покупок це не чіпає, лише коли й на що купуємо.
    setShopDay: async (day) => {
      await saveSettings({ ...data.settings, shoppingDay: day });
      await saveShopRow(shopDayRow(day));
      await reload();
    },
    setShopDate: async (week, date) => {
      await saveShopRow(shopDateRow(week, date, data.shop));
      await reload();
    },
    backup: async () => {
      const copy = await exportBackup();
      const blob = new Blob([JSON.stringify(copy, null, 1)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `komora-${today}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      await saveSettings({ ...data.settings, lastBackupAt: new Date().toISOString() });
      await reload();
      showToast('Копію збережено');
    },
    // picks: [{ spice, have: true | false }] — є вдома чи купити
    addSpices: async (picks) => {
      let toBuy = 0;
      for (const { spice, have } of picks) {
        let p = existingSpice(data.products, spice);
        if (!p) p = await saveProduct({ ...spiceProduct(spice), ...(typicalFields({ ...spiceProduct(spice) }) ?? {}) });
        else if (p.archived) p = await saveProduct({ ...p, archived: false }, { base: p });
        if (have) await addEvent(p.id, 'checked', 'more');
        else { await addEvent(p.id, 'ranOut'); toBuy += 1; }
      }
      await reload();
      showToast(toBuy ? `Спеції додано, у списку: ${toBuy}` : 'Спеції додано');
    },
    addProducts: async (list) => {
      for (const fields of list) await saveProduct(fields);
      await reload();
    },
    // ---------- етикетки ----------
    // Етикетка з упаковки в руках: з кодом — це марка «зараз удома»; без коду — правка поточних цифр.
    saveLabel: async (p, fields, code = null, { name, packSize } = {}) => {
      const saved = await saveProduct({ ...p, ...withLabel(p, code, fields, { name, packSize }) }, { base: p });
      await reload();
      return saved;
    },
    // Етикетка іншої марки з картки товару: цифри товару міняються, лише якщо це поточна марка.
    saveCodeLabel: async (p, code, fields, { name, packSize } = {}) => {
      const saved = await saveProduct({ ...p, ...withLabel(p, code, fields, { name, packSize, makeCurrent: !hasNutrition(p) }) }, { base: p });
      await reload();
      showToast('Збережено');
      return saved;
    },
    useCode: async (p, code) => {
      const patch = useCode(p, code);
      if (!patch) return p;
      const saved = await saveProduct({ ...p, ...patch }, { base: p });
      await reload();
      showToast(`Зараз удома: ${labelOf(saved, code)?.name ?? code}`);
      return saved;
    },
    dropCode: async (p, code) => {
      const before = { ...p };
      const after = await saveProduct({ ...p, ...dropCode(p, code) }, { base: p });
      await reload();
      showToast('Штрихкод видалено', async () => { clearTimeout(timer.current); setToast(null); await saveProduct(before, { base: after }); await reload(); });
    },
    createFromLabel: async (name, fields, code, off, { packSize } = {}) => {
      const guess = guessProduct(name);
      const draft = { name, ...guess };
      if (off?.size && off.unit && !['piece', 'loaf'].includes(guess.packType)) Object.assign(draft, { packSize: off.size, unit: off.unit, packType: guess.packType === 'weight' ? 'package' : guess.packType });
      const base = { ...draftToProduct(draft), barcode: '' };
      const saved = await saveProduct({ ...base, ...fields, ...(code ? withLabel(base, code, fields, { name: off?.name, packSize }) : {}) });
      await reload();
      showToast(`Додано: ${name}`);
      return saved;
    },
    undoLabel: async (p, before) => {
      if (before) await saveProduct(before, { base: p });
      else await deleteProduct(p.id);
      await reload();
    },
    attachCode: async (p, code, { quiet = false } = {}) => {
      const saved = await saveProduct({ ...p, barcode: withCode(p, code) }, { base: p });
      await reload();
      if (!quiet) showToast(`Штрихкод додано: ${p.name}`);
      return saved;
    },
    // Код переходить разом з етикеткою своєї марки.
    moveCode: async (from, to, code) => {
      const label = labelOf(from, code);
      await saveProduct({ ...from, ...dropCode(from, code) }, { base: from });
      const patch = label
        ? withLabel(to, code, { ...label, nutritionSource: from.nutritionSource ?? 'label' }, { name: label.name, packSize: label.packSize, makeCurrent: !hasNutrition(to) })
        : { barcode: withCode(to, code) };
      delete patch.name;
      delete patch.packSize;
      const saved = await saveProduct({ ...to, ...patch }, { base: to });
      await reload();
      showToast(`Штрихкод перенесено: ${to.name}`);
      return saved;
    },
    acceptTypical: async (pairs) => {
      for (const [p, f] of pairs) await saveProduct({ ...p, ...f }, { base: p });
      await reload();
      showToast(`Заповнено: ${pairs.length}`);
    },
    saveEdit: async (p, fields) => {
      await saveProduct({ ...p, ...fields }, { base: p });
      await reload();
      showToast('Збережено');
    },
    startFresh: async () => {
      await saveSettings({ ...data.settings, welcomed: true });
      await reload();
      navigate({ tab: 'list', screen: 'add' });
    },
    restoreFile: async (backup) => {
      await importBackup(backup);
      const restored = (await loadAll()).settings;
      await saveSettings({ ...restored, welcomed: true });
      if ((await hospoda.status()).sheetId) await enqueueAll(); // відновлене має дійти й до таблиці
      await reload();
      showToast('Дані відновлено');
      runSync();
    },
    wipe: async () => {
      await importBackup({ app: 'komora', products: [], events: [], settings: { ...data.settings, welcomed: false } });
      setRoute({ tab: 'list' });
      await reload();
    },
  };

  // Дія не вдалась (наприклад, ця версія не може писати в базу): кажемо про це. Помилку передаємо далі,
  // щоб екран не закрився й введене не зникло.
  for (const [k, f] of Object.entries(act)) {
    act[k] = async (...args) => {
      try {
        return await f(...args);
      } catch (err) {
        if (!(err instanceof AuthNeeded)) showToast(err?.message || 'Не вдалося');
        throw err;
      }
    };
  }

  const notice = noticeOf('Комора', { ...compat, localAccess: komoraStorage().access, coreAccess: account.storage?.access, writeBlockedBy: account.writeBlockedBy });
  const onNotice = () => (notice?.action === 'update' ? applyUpdate() : window.location.reload());

  if (fatal) {
    return (
      <main class="screen">
        <Notice notice={notice || { text: 'Потрібне оновлення', small: fatal.message }} onAction={onNotice} />
      </main>
    );
  }
  // Поки база відкривається (наприклад, її тримає стара вкладка) — плашка замість порожнього екрана.
  if (!data || !week) return notice ? <main class="screen"><Notice notice={notice} onAction={onNotice} /></main> : null;

  const itemFor = (id) => {
    const found = week.items.find((x) => x.product.id === id);
    if (found) return found;
    const p = data.products.find((x) => x.id === id);
    if (!p) return null;
    const state = replay(p, data.events, today, cookOf(usage, id), deductMode(p, (planNow?.menu ?? data.menuUse)?.inRecipes));
    return { product: p, state, ...forecast(p, state, settings, today) };
  };

  const common = { week, data, today, pending, sync, account, act, open, back, replace };
  let screen;
  if (!data.settings.welcomed && data.products.length === 0 && route.screen !== 'add') {
    return (
      <>
        <Notice notice={notice} onAction={onNotice} />
        <WelcomeScreen act={act} />
        <Toast toast={toast} low />
      </>
    );
  }
  if (route.screen === 'add') screen = <AddScreen {...common} />;
  else if (route.screen === 'edit') screen = <EditScreen {...common} key={route.id} item={itemFor(route.id)} />;
  else if (route.screen === 'check') screen = <CheckScreen {...common} />;
  else if (route.screen === 'product') screen = <ProductScreen {...common} item={itemFor(route.id)} />;
  else if (route.screen === 'settings') screen = <SettingsScreen {...common} />;
  else if (route.screen === 'spices') screen = <SpicesScreen {...common} />;
  else if (route.screen === 'labels') screen = <LabelsScreen {...common} />;
  else if (route.screen === 'label') screen = <LabelScreen {...common} key={`${route.id}-${route.code ?? ''}`} item={itemFor(route.id)} code={route.code} />;
  else if (route.screen === 'scan') screen = <ScanScreen {...common} key={`${route.mode}-${route.targetId ?? ''}`} mode={route.mode} targetId={route.targetId} refresh={route.refresh} />;
  else if (route.tab === 'stock') screen = <StockScreen {...common} />;
  else screen = <ListScreen {...common} session={session} risks={risks} />;

  const tabs = !route.screen;
  return (
    <>
      {/* Лише на головних вкладках: на екрані введення плашка не спокушає перезавантажити посеред правки. */}
      {tabs && <Notice notice={notice} onAction={onNotice} />}
      {screen}
      {tabs && <TabBar tab={route.tab} onTab={setTab} />}
      <Toast toast={toast} low={!tabs} />
    </>
  );
}
