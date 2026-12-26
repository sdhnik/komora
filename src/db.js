// Локальне сховище: IndexedDB. Це робоча копія даних; Google Sheets лише синхронізується з нею.

import { shopSettings } from 'hospoda-core/shopping';
import { mergeShopRows } from './core/shop.js';
import { openDbSafe, UpdateRequired } from 'hospoda-core';
import { DEFAULT_SETTINGS } from './core/constants.js';
import { todayISO } from './core/dates.js';
import { markRequests } from './core/plan.js';
import { withEdit } from './core/listEdits.js';

// Окрема база від нинішньої Комори на Apps Script («komora»): обидві версії живуть на одному сайті.
const DB_NAME = 'hospoda-komora';
const VERSION = 1;

// Будова бази, яку знає ця версія (PK-04). Якщо колись інша версія Комори відкриє базу новішою,
// ця перевіряє будову й позначку сумісності і за сумнівів лише читає, а не пише.
const STORES = {
  products: { keyPath: 'id' },
  events: { keyPath: 'id', indexes: { productId: { keyPath: 'productId' } } },
  outbox: { keyPath: 'seq', autoIncrement: true },
  meta: { keyPath: null },
};

let dbPromise = null;
// Стан бази цього пристрою: { access: 'full' | 'read' | 'none' | 'closed', reason }.
let access = { access: 'full', reason: '' };
const storageListeners = new Set();

/** Підписатися на події бази Комори: 'blocked' | 'versionchange' | 'terminated'. Повертає відписку. */
export function onKomoraStorage(fn) {
  storageListeners.add(fn);
  return () => storageListeners.delete(fn);
}

const emit = (type, info = {}) => {
  // Інша вкладка оновлює базу або браузер її закрив: це з'єднання більше не пише.
  if (type === 'versionchange' || type === 'terminated') access = { access: 'closed', reason: type };
  for (const fn of storageListeners) {
    try { fn({ type, ...info }); } catch { /* слухач не повинен ламати базу */ }
  }
};

/** Чи може ця версія писати в базу цього пристрою. */
export const komoraStorage = () => ({ ...access });

export function openKomora(name = DB_NAME) {
  if (!dbPromise) {
    dbPromise = openDbSafe({
      name,
      version: VERSION,
      stores: STORES,
      upgrade(db, oldVersion) {
        // Кроки лише додають (правило PK-04): нічого не видаляємо й не перейменовуємо.
        if (oldVersion < 1) {
          db.createObjectStore('products', { keyPath: 'id' });
          const events = db.createObjectStore('events', { keyPath: 'id' });
          events.createIndex('productId', 'productId');
          db.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true });
          db.createObjectStore('meta');
        }
      },
      onEvent: emit,
    }).then((r) => {
      access = { access: r.access, reason: r.reason };
      if (r.access === 'none') {
        throw new UpdateRequired('Дані на цьому пристрої записала новіша Комора. Оновіть застосунок.', { reason: 'local-structure' });
      }
      return r.db;
    });
  }
  return dbPromise;
}

/** З'єднання для запису. Якщо писати не можна, нічого не змінюємо й кидаємо UpdateRequired. */
async function writable() {
  const db = await openKomora();
  if (access.access === 'closed') {
    throw new UpdateRequired('Комору оновлено в іншій вкладці. Перезавантажте сторінку, щоб зберігати зміни.', { reason: 'local-closed' });
  }
  if (access.access !== 'full') {
    throw new UpdateRequired('Дані на цьому пристрої записала новіша Комора. Оновіть застосунок, щоб зберігати зміни.', { reason: 'local-read' });
  }
  return db;
}

/** Кинути UpdateRequired, якщо ця версія не може писати в базу. Перевіряти ДО змін в інших сховищах. */
export async function assertWritable() {
  await writable();
}

/** Тільки для тестів: закрити й забути з'єднання. */
export async function _reset() {
  if (dbPromise) {
    try { (await dbPromise).close(); } catch { /* база не відкрилась */ }
  }
  dbPromise = null;
  access = { access: 'full', reason: '' };
}

const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
const now = () => new Date().toISOString();
// Монотонний порядок запису: події в межах однієї мілісекунди не плутаються.
let lastSeq = 0;
const nextSeq = () => { let n = Date.now() * 1000; if (n <= lastSeq) n = lastSeq + 1; lastSeq = n; return n; };

/** Усі товари бази, разом із видаленими. */
export async function loadProducts() {
  const db = await openKomora();
  return db.getAll('products');
}

export async function loadAll() {
  const db = await openKomora();
  const [products, events, settings, cooklog, recipeUse, menuUse, recipeUnlinked, planUse, recipeNames, freezer, shopRows, autoMenu, listEdits] = await Promise.all([
    db.getAll('products'),
    db.getAll('events'),
    db.get('meta', 'settings'),
    db.get('meta', 'cooklog'),
    db.get('meta', 'recipeUse'),
    db.get('meta', 'menuUse'),
    db.get('meta', 'recipeUnlinked'),
    db.get('meta', 'planUse'),
    db.get('meta', 'recipeNames'),
    db.get('meta', 'freezer'),
    db.get('meta', 'shopRows'),
    db.get('meta', 'autoMenu'),
    db.get('meta', 'listEdits'),
  ]);
  const live = products.filter((p) => !p.deleted);
  events.sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  const own = { ...DEFAULT_SETTINGS, ...settings };
  // shop — спільна дата закупів (settings таблиці); shoppingDay цього телефона діє, поки спільного дня немає
  return { products: live, events, settings: own, shop: shopSettings(shopRows || [], own.shoppingDay), cooklog: cooklog || [], recipeUse: recipeUse || {}, menuUse: menuUse || null, recipeUnlinked: recipeUnlinked || [], planUse: planUse || null, recipeNames: recipeNames || {}, freezer: freezer || [], autoMenu: !!autoMenu, listEdits: listEdits || null };
}

/** Записує подію і ставить її в чергу на синхронізацію. Повертає подію. */
export async function addEvent(productId, type, value = null, date = todayISO()) {
  const db = await writable();
  const event = { id: uid(), productId, date, type, value, createdAt: now(), seq: nextSeq() };
  const tx = db.transaction(['events', 'outbox'], 'readwrite');
  await Promise.all([
    tx.objectStore('events').put(event),
    tx.objectStore('outbox').add({ kind: 'event', data: event }),
    tx.done,
  ]);
  return event;
}

/**
 * «Немає вдома» з Книги рецептів → подія «закінчилось» на день готування.
 * id події виводиться з запису журналу, тож повторна синхронізація (і таблиця) дублів не дасть.
 * Подія звичайна: її видно в історії товару і можна скасувати. Повертає кількість нових подій.
 */
export async function addCookEvents(log) {
  const db = await writable();
  const tx = db.transaction(['events', 'outbox', 'products'], 'readwrite');
  let n = 0;
  for (const entry of log) {
    for (const productId of entry.missing) {
      const id = `cook-${entry.id}-${productId}`;
      const p = await tx.objectStore('products').get(productId);
      if (!p || p.deleted || (await tx.objectStore('events').get(id))) continue;
      const event = { id, productId, date: entry.date, type: 'ranOut', value: null, createdAt: now(), seq: nextSeq() };
      await tx.objectStore('events').put(event);
      await tx.objectStore('outbox').add({ kind: 'event', data: event });
      n++;
    }
  }
  await tx.done;
  return n;
}

/** Скасування — це теж подія: журнал лише дописується. */
export const undoEvent = (event) => addEvent(event.productId, 'undone', event.id);

/**
 * Створює або оновлює товар. Новий товар отримує подію `added`.
 * base — товар, яким його бачив екран: записується лише те, що відрізняється від нього, а решта береться з бази.
 * Так екран, відкритий до синхронізації, не повертає старих значень поверх щойно отриманих.
 */
export async function saveProduct(fields, { addedDate, base } = {}) {
  const db = await writable();
  const isNew = !fields.id;
  let product = { archived: false, ...fields, id: fields.id || uid(), updatedAt: now() };
  const tx = db.transaction(['products', 'outbox'], 'readwrite');
  const prev = isNew ? null : await tx.objectStore('products').get(product.id);
  if (prev && base) product = { ...prev, ...Object.fromEntries(changedFields(base, product).map((k) => [k, product[k]])), updatedAt: product.updatedAt };
  // У таблицю йдуть лише змінені поля: стара копія товару на цьому пристрої не стирає того,
  // що інший пристрій уже записав (калорії з телефона, коли комп'ютер міняє іконку).
  const changed = prev ? changedFields(prev, product) : null;
  await Promise.all([
    tx.objectStore('products').put(product),
    tx.objectStore('outbox').add({ kind: 'product', data: product, ...(changed ? { changed, base: valuesOf(prev, changed) } : {}) }),
    tx.done,
  ]);
  if (isNew) await addEvent(product.id, 'added', null, addedDate);
  return product;
}

const same = (a, b) => (a === null || a === undefined ? '' : String(a)) === (b === null || b === undefined ? '' : String(b));

/** Значення полів до зміни: за ними ядро бачить, чи не змінив їх тим часом інший пристрій. */
const valuesOf = (p, keys) => Object.fromEntries(keys.map((k) => [k, p[k] ?? '']));

/** Поля, якими товар відрізняється від попередньої версії (без updatedAt). */
export function changedFields(prev, next) {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  return [...keys].filter((k) => k !== 'id' && k !== 'updatedAt' && !same(prev[k], next[k]));
}

/** Відправити наявні поля товару ще раз (лише ці поля, з новим часом зміни). */
export async function resendFields(id, keys) {
  const db = await writable();
  const tx = db.transaction(['products', 'outbox'], 'readwrite');
  const p = await tx.objectStore('products').get(id);
  if (!p || !keys.length) { await tx.done; return false; }
  const product = { ...p, updatedAt: now() };
  await Promise.all([
    tx.objectStore('products').put(product),
    tx.objectStore('outbox').add({ kind: 'product', data: product, changed: keys }),
    tx.done,
  ]);
  return true;
}

/** Видалення назавжди: позначка deleted, щоб видалення дійшло і до таблиці. */
export async function deleteProduct(id) {
  const db = await openKomora();
  const p = await db.get('products', id);
  if (p) await saveProduct({ ...p, deleted: true });
}

export async function getMeta(key) {
  const db = await openKomora();
  return db.get('meta', key);
}

export async function setMeta(key, value) {
  const db = await writable();
  await db.put('meta', value, key);
}

/** Поставити в чергу все локальне (при підключенні нової таблиці). */
export async function enqueueAll() {
  const db = await writable();
  const [products, events] = await Promise.all([db.getAll('products'), db.getAll('events')]);
  const tx = db.transaction('outbox', 'readwrite');
  for (const p of products) tx.store.add({ kind: 'product', data: p });
  for (const e of events) tx.store.add({ kind: 'event', data: e });
  await tx.done;
}

/** Перехід на новий словник іконок: оновлює автоматичні та зниклі іконки. */
export async function migrateIconSet(key, { match, legacyMatch, hasIcon, renamed }) {
  const db = await writable();
  if (await db.get('meta', key)) return 0;
  let n = 0;
  for (const p of await db.getAll('products')) {
    if (p.deleted) continue;
    const auto = match(p.name);
    const gone = !hasIcon(p.icon);
    const wasAuto = p.icon === legacyMatch(p.name) || renamed[p.icon] !== undefined;
    let icon = p.icon;
    if (auto && (gone || wasAuto)) icon = auto;
    else if (gone) icon = renamed[p.icon] ?? 'cart';
    if (icon !== p.icon) { await saveProduct({ ...p, icon }); n++; }
  }
  await db.put('meta', true, key);
  return n;
}

/** Спеції й трави з загальною іконкою отримують власну (Fluent Spices). Разово, за ключем у meta. */
export async function migrateSpiceIcons(key, { match, generic, fresh }) {
  const db = await writable();
  if (await db.get('meta', key)) return 0;
  let n = 0;
  for (const p of await db.getAll('products')) {
    if (p.deleted || !generic.has(p.icon)) continue;
    const icon = match(p.name);
    if (icon && fresh.has(icon) && icon !== p.icon) { await saveProduct({ ...p, icon }); n++; }
  }
  await db.put('meta', true, key);
  return n;
}

/**
 * Одноразово уточнює зберігання наявних товарів за іконкою (термін, відкрита упаковка, заморожування):
 * див. storagePatch у core/storage.js. Повертає кількість змінених товарів.
 */
export async function migrateStorage(key, patchOf) {
  const db = await writable();
  if (await db.get('meta', key)) return 0;
  let n = 0;
  for (const p of await db.getAll('products')) {
    if (p.deleted) continue;
    const patch = patchOf(p);
    if (patch) { await saveProduct({ ...p, ...patch }); n++; }
  }
  await db.put('meta', true, key);
  return n;
}

/** Статус запитів плану (buyRequests): у знімок planUse одразу і в чергу на таблицю. */
export async function setRequestStatus(ids, status) {
  if (!ids.length) return;
  // Без id таблиця не знає, який рядок змінити (умова з порожнім значенням зупинила б усю чергу).
  // Таку позначку не записуємо зовсім і кажемо про це, а не губимо мовчки.
  if (ids.some((id) => String(id ?? '').trim() === '')) throw new Error('Не вдалося позначити: у запиту плану немає id');
  const db = await writable();
  const tx = db.transaction(['meta', 'outbox'], 'readwrite');
  const meta = tx.objectStore('meta');
  const planUse = await meta.get('planUse');
  const updatedAt = now();
  await Promise.all([
    meta.put(markRequests(planUse, ids, status), 'planUse'),
    ...ids.map((id) => tx.objectStore('outbox').add({ kind: 'request', data: { id, status, updatedAt }, base: { status: status === 'missing' ? 'open' : 'missing' } })),
    tx.done,
  ]);
}

/**
 * План тижня, щойно прочитаний з таблиці. Позначки «Не було», поставлені під час читання, ще в черзі,
 * тож у прочитаному їх немає — накладаємо їх, щоб вони не зникали з екрана.
 */
export async function savePlanUse(planUse) {
  const db = await writable();
  const tx = db.transaction(['meta', 'outbox'], 'readwrite');
  const queued = (await tx.objectStore('outbox').getAll()).filter((o) => o.kind === 'request' && o.data?.id);
  await tx.objectStore('meta').put(queued.reduce((p, o) => markRequests(p, [o.data.id], o.data.status), planUse), 'planUse');
  await tx.done;
}

/** Ручна зміна Списку на тиждень закупів (core/listEdits): лише на цьому пристрої, без черги на таблицю. */
export async function saveListEdit(week, productId, patch) {
  const db = await writable();
  const tx = db.transaction('meta', 'readwrite');
  await tx.store.put(withEdit(await tx.store.get('listEdits'), week, productId, patch, now()), 'listEdits');
  await tx.done;
}

/** Черга синхронізації. */
export async function readOutbox() {
  const db = await openKomora();
  return db.getAll('outbox');
}

export async function clearOutbox(seqs) {
  const db = await writable();
  const tx = db.transaction('outbox', 'readwrite');
  for (const s of seqs) tx.store.delete(s);
  await tx.done;
}

/** Зливає дані з таблиці: нові події додаються, товар оновлюється, якщо віддалений новіший. */
export async function mergeRemote(events, products) {
  const db = await writable();
  const tx = db.transaction(['events', 'products', 'outbox'], 'readwrite');
  // Товари, чиї зміни ще чекають відправки, не чіпаємо: їх відправить наступна синхронізація.
  const pending = new Set((await tx.objectStore('outbox').getAll()).filter((o) => o.kind === 'product').map((o) => String(o.data.id)));
  let addedEvents = 0;
  let changedProducts = 0;
  for (const e of events) {
    if (!(await tx.objectStore('events').get(e.id))) {
      await tx.objectStore('events').put(e);
      addedEvents++;
    }
  }
  for (const p of products) {
    const local = await tx.objectStore('products').get(p.id);
    // Черга вже відправлена, тож таблиця — правда: беремо товар, якщо в ній він інший,
    // навіть коли час зміни тут новіший (раніше такий товар лишався зі старими полями).
    if (!local) {
      await tx.objectStore('products').put(p);
      changedProducts++;
    } else if (!pending.has(p.id) && Object.keys(p).some((k) => !same(p[k], local[k]))) {
      await tx.objectStore('products').put({ ...local, ...p });
      changedProducts++;
    }
  }
  await tx.done;
  return { addedEvents, changedProducts };
}

export async function saveSettings(settings) {
  const db = await writable();
  await db.put('meta', settings, 'settings');
}

/**
 * Зміна спільної дати закупів: рядок settings (звичний день або дата тижня) одразу тут і в чергу до таблиці.
 * Пізніша зміна цього ж рядка замінює попередню.
 */
export async function saveShopRow(row) {
  const db = await writable();
  const tx = db.transaction(['meta', 'outbox'], 'readwrite');
  const meta = tx.objectStore('meta');
  await meta.put(mergeShopRows((await meta.get('shopRows')) || [], [row]), 'shopRows');
  await tx.objectStore('outbox').add({ kind: 'setting', data: row });
  await tx.done;
}

/** Рядки settings з таблиці: з кожної пари лишається пізніша зміна, тож ще не відправлена звідси не губиться. */
export async function mergeShop(rows) {
  const db = await writable();
  const tx = db.transaction('meta', 'readwrite');
  const next = mergeShopRows((await tx.store.get('shopRows')) || [], rows);
  await tx.store.put(next, 'shopRows');
  await tx.done;
  return next;
}

export async function pendingCount() {
  const db = await openKomora();
  return db.count('outbox');
}

/** Резервна копія: товари, події й налаштування (без старого ключа Apps Script, якщо він лишився). */
export async function exportBackup() {
  const { products, events, settings } = await loadAll();
  const { syncKey, syncUrl, ...safe } = settings;
  return { app: 'komora', version: 1, exportedAt: now(), products, events, settings: safe };
}

export async function importBackup(data) {
  if (!data || data.app !== 'komora' || !Array.isArray(data.products) || !Array.isArray(data.events)) {
    throw new Error('Це не резервна копія Комори');
  }
  const db = await writable();
  const tx = db.transaction(['products', 'events', 'meta', 'outbox'], 'readwrite');
  await tx.objectStore('products').clear();
  await tx.objectStore('events').clear();
  await tx.objectStore('outbox').clear(); // стара черга не повинна піти в таблицю
  await tx.objectStore('meta').delete('syncState');
  await tx.objectStore('meta').delete('shopRows'); // невідправлені зміни дати закупів зникли разом із чергою
  await tx.objectStore('meta').delete('listEdits');
  for (const p of data.products) await tx.objectStore('products').put(p);
  for (const e of data.events) await tx.objectStore('events').put(e);
  // вхід у Google і таблиця живуть у ядрі й не залежать від копії
  const { syncUrl, syncKey, ...restored } = data.settings || {};
  await tx.objectStore('meta').put({ ...DEFAULT_SETTINGS, ...restored }, 'settings');
  await tx.done;
}

/** Просимо браузер не видаляти дані самостійно. */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* не критично */ }
}
