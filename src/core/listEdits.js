// Ручні зміни Списку на один тиждень закупів: додати товар, не купувати, змінити кількість.
// Це лише рішення «що взяти в магазині»: подій, залишків, запитів Печі й меню вони не змінюють.
// Живуть на цьому пристрої (meta 'listEdits'), у таблицю не йдуть. Чисті функції.

/** Знімок у базі: { week, items: { productId: { add?, hide?, packs?, size?, at } } }. Інший тиждень — порожньо. */
export const editsOf = (saved, week) => (saved?.week === week ? saved.items || {} : {});

/** Нова зміна товару поверх попередніх. Поле зі значенням null прибирається; порожня зміна зникає; минулий тиждень теж. */
export function withEdit(saved, week, productId, patch, at) {
  const items = { ...editsOf(saved, week) };
  const next = Object.fromEntries(Object.entries({ ...items[productId], ...patch }).filter(([k, v]) => k !== 'at' && v !== null && v !== undefined));
  if (Object.keys(next).length) items[productId] = { ...next, at };
  else delete items[productId];
  return { week, items };
}

/**
 * Накласти зміни на тиждень (buildWeek): → week з виправленими list, offMenu і hidden (прибране вручну).
 * Покупка після зміни її виконує: далі товар живе за звичайними правилами. Скасована покупка повертає зміну.
 */
export function applyListEdits(week, edits, events = []) {
  const undone = new Set(events.filter((e) => e.type === 'undone').map((e) => String(e.value)));
  const lastBuy = new Map();
  for (const e of events) {
    if (e.type !== 'bought' || undone.has(String(e.id))) continue;
    const at = e.createdAt || `${e.date}T23:59:59.999Z`;
    if (!(lastBuy.get(e.productId) >= at)) lastBuy.set(e.productId, at);
  }
  const editOf = (x) => {
    const e = edits[x.product.id];
    return e && !(lastBuy.get(x.product.id) >= e.at) ? e : null;
  };
  const edited = (x) => {
    const e = editOf(x);
    return e ? { ...x, ...(e.packs ? { packs: e.packs } : {}), edit: e } : x;
  };
  const inList = new Set(week.list.map((x) => x.product.id));
  const added = week.items.filter((x) => editOf(x)?.add && !inList.has(x.product.id))
    .map((x) => edited({ ...x, packs: 1 }));
  const addedIds = new Set(added.map((x) => x.product.id));
  return {
    ...week,
    list: week.list.filter((x) => !editOf(x)?.hide).map(edited).concat(added),
    hidden: week.list.filter((x) => editOf(x)?.hide),
    offMenu: week.offMenu.filter((x) => !addedIds.has(x.product.id)).map(edited),
  };
}
