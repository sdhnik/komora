// Меню тижня з Печі: які товари потрібні стравам, що стоять на днях екрана «Тиждень».
// Комора лише читає аркуші recipes (дні) та ingredients (productId). Чисті функції.

const str = (v) => (v === null || v === undefined ? '' : String(v).trim());
const bool = (v) => ['true', '1', 'так'].includes(str(v).toLowerCase());

// Ті самі ключі днів, що в Печі (core/recipes.js parseDays).
const DAY_KEYS = [['нд', 'неділ'], ['пн', 'понеділ'], ['вт', 'вівтор'], ['ср', 'серед'], ['чт', 'четвер'], ['пт', "п'ятниц", 'пятниц'], ['сб', 'субот']];
const hasDay = (v) => str(v).toLowerCase().replace(/[’`ʼ]/g, "'").split(/[,;\s]+/)
  .some((w) => w && DAY_KEYS.some((keys) => keys.some((k) => w.startsWith(k))));

/** productId рядка, якщо він веде на товар Комори ('none' і порожнє — ні). */
const linked = (row) => { const id = str(row.productId); return id && id !== 'none' ? id : ''; };

/**
 * Рядки recipes і ingredients → { inRecipes: [productId…], inMenu: [productId…], dishesWithDay }.
 * inRecipes — товари, що є хоч в одній активній страві; inMenu — у страві з днем у «Тижні».
 * Страва = рецепт + етап: «нд|пн» у days — по частині на етап, без «|» — для всіх етапів.
 * Необов'язкові продукти («за бажанням») товар у меню не тягнуть.
 */
export function menuUseOf(recipes = [], ingredients = []) {
  const stagesOf = new Map(); // recipeId → [{ name, day }]
  for (const r of recipes) {
    const id = str(r.id);
    if (!id || (str(r.active) !== '' && !bool(r.active))) continue;
    const names = str(r.stages).split('|').map((s) => s.trim()).filter(Boolean);
    const stages = names.length ? names : [''];
    const parts = str(r.days).split('|');
    stagesOf.set(id, stages.map((name, i) => ({ name, day: hasDay(parts.length > 1 ? parts[i] : parts[0]) })));
  }
  const inRecipes = new Set();
  const inMenu = new Set();
  for (const row of ingredients) {
    const pid = linked(row);
    const stages = stagesOf.get(str(row.recipeId));
    if (!pid || !stages) continue;
    inRecipes.add(pid);
    const st = str(row.stage);
    const stage = stages.find((s) => s.name === st) ?? (st === '' ? stages[0] : null);
    if (stage?.day && !bool(row.optional)) inMenu.add(pid);
  }
  let dishesWithDay = 0;
  for (const stages of stagesOf.values()) dishesWithDay += stages.filter((s) => s.day).length;
  return { inRecipes: [...inRecipes], inMenu: [...inMenu], dishesWithDay };
}

/**
 * Чи ховати товар зі списку: він є лише в стравах (не позначений «купую й поза рецептами»),
 * і жодна з них не стоїть на дні тижня. Поки в «Тижні» немає жодної страви з днем — нічого не ховаємо.
 */
export function menuFilter(menu) {
  if (!menu?.dishesWithDay) return () => false;
  const inRecipes = new Set(menu.inRecipes);
  const inMenu = new Set(menu.inMenu);
  return (p) => inRecipes.has(p.id) && !inMenu.has(p.id) && !p.outsideRecipes;
}

/** Для картки товару: null — товар не в рецептах; інакше { inMenu }. */
export function menuStatus(menu, productId) {
  if (!menu?.inRecipes?.includes(productId)) return null;
  return { inMenu: menu.inMenu.includes(productId), active: menu.dishesWithDay > 0 };
}

const normName = (s) => str(s).toLowerCase().replace(/[’`ʼ']/g, '').replace(/\s+/g, ' ');

/**
 * Продукти страв Печі без пари в Коморі: рядки ingredients з порожнім productId
 * (з 'none' — свідомо поза Коморою, їх не беремо). → [{ name, recipes }] за кількістю страв.
 */
export function unlinkedOf(ingredients = []) {
  const by = new Map(); // нормалізована назва → { name, ids:Set }
  for (const row of ingredients) {
    const name = str(row.name);
    if (!name || str(row.productId) || !str(row.recipeId)) continue;
    const k = normName(name);
    if (!by.has(k)) by.set(k, { name, ids: new Set() });
    by.get(k).ids.add(str(row.recipeId));
  }
  return [...by.values()].map((x) => ({ name: x.name, recipes: x.ids.size }))
    .sort((a, b) => b.recipes - a.recipes || a.name.localeCompare(b.name, 'uk'));
}

/**
 * Що з unlinkedOf запропонувати додати: без товарів з такою самою назвою (і архівних),
 * без спецій (для них є екран «Спеції для страв»). isSpice(name) → true для спецій.
 */
export function recipeProductsToAdd(unlinked = [], products = [], isSpice = () => false) {
  const have = new Set(products.filter((p) => !p.deleted).map((p) => normName(p.name)));
  return unlinked.filter((x) => !have.has(normName(x.name)) && !isSpice(x.name));
}
