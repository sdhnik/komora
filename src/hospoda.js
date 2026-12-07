// Ядро Господи: вхід через Google і таблиця «Господа» (спільна з Піччю й Безміном).
import { createHospoda, TABS } from 'hospoda-core';

export { AuthNeeded } from 'hospoda-core';
// Колонки, яких ще немає в схемі ядра, на якому стоїть Комора (aisle — з ядра 1.9.0, openDays і freezable — з 1.10.0;
// решта вже є в 1.8.0): додаються в кінець, повтори відкидаються.
function withCols(tabs, extra) {
  const out = { ...tabs };
  for (const [tab, cols] of Object.entries(extra)) out[tab] = [...tabs[tab], ...cols.filter((c) => !tabs[tab].includes(c))];
  return out;
}

export const hospoda = createHospoda({ app: 'komora', tabs: withCols(TABS, { products: ['outsideRecipes', 'buyDays', 'codeLabels', 'codeNow', 'aisle', 'openDays', 'freezable'] }) });
