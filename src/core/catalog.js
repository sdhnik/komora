// Словник товарів: за назвою підставляє відповіді майстра.
// k — основи слів у нижньому регістрі (пошук за підрядком, перший збіг виграє, тому конкретніші вище).
// lasts — на скільки вистачає однієї упаковки: '2-3d' | 'week' | '2w' | 'month' | 'longer'.
// Для piece замість lasts — perWeek (штук на тиждень). shelf — термін зберігання, днів (null = без обмежень).

import { matchIcon, hasIcon, FALLBACK_ICON } from './icons.js';
import { STORAGE_SHELF } from './constants.js';
import { storageDefaults } from './storage.js';

const C = (k, icon, packType, packSize, unit, lasts, storage, shelf = undefined, perWeek = undefined) =>
  ({ k: k.split(' '), icon, packType, packSize, unit, lasts, storage, shelf, perWeek });

export const CATALOG = [
  // побут і гігієна — першими, щоб «пакети для заморожування» чи «засіб для ванни» не впіймали ключі продуктів
  C('посудомий', 'dishwasher_tablets', 'package', 40, 'pcs', 'month', 'cupboard', null),
  C('таблетк', 'toilet_tablets', 'package', 4, 'pcs', 'month', 'cupboard', null),
  C('губк', 'dish_sponges', 'package', 5, 'pcs', 'month', 'cupboard', null),
  C('морозилк заморожуван', 'freezer_bags', 'package', 1, 'pcs', 'longer', 'cupboard', null),
  C('унітаз', 'toilet_cleaner', 'bottle', 750, 'ml', 'month', 'cupboard', null),
  C('посуд фейрі', 'dishwashing_liquid', 'bottle', 500, 'ml', 'month', 'cupboard', null),
  C('прання пральн', 'laundry_detergent', 'bottle', 1.5, 'l', 'month', 'cupboard', null),
  C('кондиціонер білизн', 'fabric_softener', 'bottle', 1.5, 'l', 'month', 'cupboard', null),
  C('рота', 'mouthwash', 'bottle', 500, 'ml', 'month', 'cupboard', null),
  C('скла вікон дзеркал', 'glass_cleaner', 'bottle', 500, 'ml', 'month', 'cupboard', null),
  C('підлог', 'floor_cleaner', 'bottle', 1, 'l', 'month', 'cupboard', null),
  C('накип', 'limescale_remover', 'bottle', 500, 'ml', 'longer', 'cupboard', null),
  C('ванни ванна умивальн раковин', 'bath_cleaner', 'bottle', 500, 'ml', 'month', 'cupboard', null),
  C('освіжувач', 'air_freshener', 'bottle', 300, 'ml', 'month', 'cupboard', null),
  C('шампун', 'shampoo', 'bottle', 400, 'ml', 'month', 'cupboard', null),
  C('душу душа', 'shower_gel', 'bottle', 400, 'ml', 'month', 'cupboard', null),
  C('дезодорант антиперспірант', 'deodorant', 'bottle', 150, 'ml', 'month', 'cupboard', null),
  C('гоління', 'shaving_foam', 'bottle', 200, 'ml', 'month', 'cupboard', null),
  C('бритв лез касет', 'razor_cartridges', 'package', 4, 'pcs', 'month', 'cupboard', null),
  C('ватн вушн', 'cotton_swabs', 'package', 200, 'pcs', 'longer', 'cupboard', null),
  C('щітк', 'toothbrush', 'package', 1, 'pcs', 'longer', 'cupboard', null),
  C('нитк', 'dental_floss', 'package', 1, 'pcs', 'longer', 'cupboard', null),
  C('зубн', 'toothpaste', 'package', 75, 'ml', 'month', 'cupboard', null),
  C('фольг', 'aluminum_foil', 'package', 1, 'pcs', 'longer', 'cupboard', null),
  C('плівк', 'cling_film', 'package', 1, 'pcs', 'longer', 'cupboard', null),
  C('пергамент випікан', 'baking_paper', 'package', 1, 'pcs', 'longer', 'cupboard', null),
  C('мікрофібр', 'microfiber_cloths', 'package', 3, 'pcs', 'longer', 'cupboard', null),
  C('смітт сміттєв мусор', 'trash_bags', 'package', 30, 'pcs', 'month', 'cupboard', null),
  C('вологі', 'wet_wipes', 'package', 1, 'pcs', 'month', 'cupboard', null),
  C('туалетн', 'toilet_paper', 'package', 8, 'pcs', 'month', 'cupboard', null),
  C('паперов', 'paper_towels', 'package', 2, 'pcs', 'month', 'cupboard', null),
  C('кухонн рушник', 'kitchen_towels', 'package', 2, 'pcs', 'longer', 'cupboard', null),
  C('серветк', 'paper', 'package', 1, 'pcs', 'month', 'cupboard', null),
  C('рідк', 'liquid_soap', 'bottle', 300, 'ml', 'month', 'cupboard', null),
  C('мило', 'soap', 'package', 1, 'pcs', 'month', 'cupboard', null),
  C('засіб миюч чистящ гель', 'lotion', 'bottle', 500, 'ml', 'month', 'cupboard', null),
  // специфічні продукти страв Печі (перед загальними словами: «молок», «лосос», «арахіс»)
  C('кокосов', 'coconut', 'jar', 400, 'ml', 'month', 'cupboard', null),
  C('халумі халлумі', 'halloumi', 'package', 225, 'g', '2w', 'fridge', 30),
  C('слабосол копчен', 'salmon', 'package', 150, 'g', 'week', 'fridge', 10),
  C('кревет', 'shrimp', 'package', 500, 'g', '2w', 'freezer', 90),
  C('баклажан', 'eggplant', 'piece', 1, 'pcs', undefined, 'fridge', 7, 1),
  C('тахін', 'tahini', 'jar', 300, 'g', 'longer', 'cupboard', null),
  C('гірчиц', 'mustard', 'jar', 200, 'g', 'longer', 'fridge', 90),
  C('арахісов паст горіхов паст', 'nuts', 'jar', 350, 'g', 'month', 'cupboard', null),
  C('кунжут', 'nuts', 'pack', 100, 'g', 'longer', 'cupboard', null),
  // молочне
  C('йогурт', 'bowl', 'package', 500, 'g', 'week', 'fridge', 14),
  C('кефір ряжан', 'milk', 'bottle', 1, 'l', '2-3d', 'fridge', 7),
  C('молок', 'milk', 'bottle', 1, 'l', '2-3d', 'fridge', 7),
  C('масло вершков вершкове', 'butter', 'pack', 200, 'g', '2w', 'fridge', 30),
  C('збиті збит', 'sour_cream', 'bottle', 250, 'g', 'week', 'fridge', 14),
  C('вершк', 'milk', 'package', 200, 'ml', 'week', 'fridge', 7),
  C('сметан', 'milk', 'jar', 350, 'g', 'week', 'fridge', 10),
  C('кисломол творог сирн', 'curd', 'pack', 250, 'g', '2-3d', 'fridge', 5),
  C('моцарел', 'cheese', 'package', 125, 'g', 'week', 'fridge', 7),
  C('сир сирок бринз', 'cheese', 'chunk', 250, 'g', 'week', 'fridge', 14),
  C('маргарин', 'butter', 'pack', 250, 'g', '2w', 'fridge', 30),
  C('яйц яйце', 'egg', 'tray', 10, 'pcs', '2w', 'fridge', 28),
  // хліб і крупи
  C('тортиль лаваш піта', 'flatbread', 'package', 6, 'pcs', '2w', 'cupboard', null),
  C('хліб батон багет', 'bread', 'loaf', 1, 'pcs', '2-3d', 'cupboard', 4),
  C('круасан булк випічк', 'croissant', 'package', 4, 'pcs', '2-3d', 'cupboard', 4),
  C('гречк', 'rice', 'pack', 1, 'kg', '2w', 'cupboard', null),
  C('рис', 'rice', 'pack', 1, 'kg', '2w', 'cupboard', null),
  C('булгур кус кіноа пшон перлов кукурудзян', 'grain', 'pack', 500, 'g', '2w', 'cupboard', null),
  C('вівсян пластівц гранол мюслі', 'bowl', 'pack', 500, 'g', '2w', 'cupboard', null),
  C('борошн', 'grain', 'pack', 1, 'kg', 'month', 'cupboard', null),
  C('макарон спагеті паст локшин', 'pasta', 'pack', 500, 'g', '2w', 'cupboard', null),
  // м'ясо і риба
  C('фарш', 'meat', 'weight', 500, 'g', 'week', 'freezer', 90),
  C('свинин яловичин телятин баранин м’яс м\'яс мяс', 'meat', 'weight', 500, 'g', 'week', 'freezer', 90),
  C('курк курят стегн крильц філе індич', 'poultry', 'weight', 1, 'kg', 'week', 'freezer', 90),
  C('бекон шинк', 'bacon', 'package', 200, 'g', 'week', 'fridge', 10),
  C('ковбас сосиск сардельк', 'bacon', 'package', 400, 'g', 'week', 'fridge', 10),
  C('лосос сьомг форел', 'fish', 'weight', 300, 'g', 'week', 'freezer', 90),
  C('риб скумбр оселед хек минтай тунец', 'fish', 'weight', 500, 'g', 'week', 'freezer', 90),
  // овочі
  C('батат', 'sweetpotato', 'piece', 1, 'pcs', undefined, 'cupboard', 21, 2),
  C('перець солодк болгарськ', 'pepper', 'piece', 1, 'pcs', undefined, 'fridge', 10, 2),
  C('печериц гриб', 'mushroom', 'package', 250, 'g', 'week', 'fridge', 5),
  C('броколі цвітн', 'broccoli', 'package', 1, 'kg', '2w', 'freezer', 90),
  C('квашен', 'jar', 'jar', 500, 'g', 'month', 'fridge', 60),
  C('капуст', 'greens', 'weight', 1, 'kg', 'month', 'fridge', 28),
  C('салат шпинат рукол', 'greens', 'package', 1, 'pcs', 'week', 'fridge', 5),
  C('кріп петрушк зелень базилік кінз', 'herb', 'package', 1, 'pcs', 'week', 'fridge', 7),
  C('картопл картошк', 'potato', 'weight', 1, 'kg', 'week', 'cupboard', 30),
  C('помідор томат черрі', 'tomato', 'weight', 500, 'g', 'week', 'fridge', 7),
  C('кабач цукіні', 'zucchini', 'piece', 1, 'pcs', undefined, 'fridge', 10, 2),
  C('огір', 'cucumber', 'weight', 500, 'g', 'week', 'fridge', 7),
  C('морк', 'carrot', 'weight', 1, 'kg', '2w', 'fridge', 21),
  C('цибул', 'onion', 'weight', 1, 'kg', '2w', 'cupboard', 30),
  C('часник', 'garlic', 'piece', 1, 'pcs', undefined, 'cupboard', 60, 1),
  C('буряк', 'carrot', 'weight', 1, 'kg', '2w', 'fridge', 21),
  // фрукти
  C('банан', 'banana', 'piece', 1, 'pcs', undefined, 'cupboard', 7, 7),
  C('яблук груш', 'apple', 'weight', 1, 'kg', 'week', 'fridge', 21),
  C('лимон лайм', 'lemon', 'piece', 1, 'pcs', undefined, 'fridge', 21, 2),
  C('апельсин мандарин грейпфрут', 'lemon', 'weight', 1, 'kg', 'week', 'cupboard', 14),
  C('заморож ягод', 'berries', 'package', 500, 'g', '2w', 'freezer', 90),
  C('ягод полуниц чорниц малин', 'berries', 'package', 250, 'g', '2-3d', 'fridge', 4),
  C('виноград', 'grapes', 'weight', 500, 'g', '2-3d', 'fridge', 5),
  C('ізюм', 'grapes', 'pack', 250, 'g', '2w', 'cupboard', null),
  C('авокадо', 'avocado', 'piece', 1, 'pcs', undefined, 'cupboard', 7, 1),
  C('горіх арахіс мигдал кешью', 'nuts', 'pack', 200, 'g', 'month', 'cupboard', null),
  C('олив маслин', 'olive', 'jar', 300, 'g', 'month', 'cupboard', null),
  // напої
  C('кав', 'coffee', 'pack', 250, 'g', '2w', 'cupboard', null),
  C('какао', 'coffee', 'pack', 250, 'g', 'month', 'cupboard', null),
  C('чай', 'tea', 'pack', 100, 'g', 'month', 'cupboard', null),
  C('сік соки нектар', 'juice', 'package', 1, 'l', 'week', 'cupboard', null),
  C('вода мінерал', 'juice', 'bottle', 1.5, 'l', '2-3d', 'cupboard', null),
  // консерви і бобові
  C('тунець консерв', 'canned', 'jar', 1, 'pcs', 'week', 'cupboard', null),
  C('нут квасол сочевиц горох', 'beans', 'pack', 500, 'g', 'month', 'cupboard', null),
  C('пасата passata томатн', 'tomato', 'package', 700, 'g', 'week', 'cupboard', null),
  C('соус', 'jar', 'bottle', 250, 'ml', 'month', 'cupboard', null),
  // солодке і бакалія
  C('сироп', 'maple', 'bottle', 250, 'ml', 'month', 'cupboard', null),
  C('мед', 'honey', 'jar', 400, 'g', 'month', 'cupboard', null),
  C('варенн джем', 'honey', 'jar', 300, 'g', 'month', 'fridge', 60),
  C('шоколад цукерк', 'choco', 'pack', 100, 'g', 'week', 'cupboard', null),
  C('печив крекер', 'cookie', 'pack', 200, 'g', 'week', 'cupboard', null),
  C('олія', 'olive', 'bottle', 1, 'l', 'month', 'cupboard', null),
  C('цукор', 'salt', 'pack', 1, 'kg', 'month', 'cupboard', null),
  C('сіль', 'salt', 'pack', 1, 'kg', 'longer', 'cupboard', null),
  C('спеці приправ кмин паприк орегано кориц лавр', 'salt', 'pack', 50, 'g', 'longer', 'cupboard', null),
];

/** Відповіді майстра за назвою. `known: false` — словник товар не впізнав. */
export function guessProduct(name) {
  const n = (name || '').toLowerCase();
  const hit = CATALOG.find((c) => c.k.some((k) => k && n.includes(k)));
  if (hit) {
    const icon = matchIcon(name) ?? (hasIcon(hit.icon) ? hit.icon : FALLBACK_ICON);
    const t = storageDefaults({ icon, storage: hit.storage, packType: hit.packType });
    const shelf = hit.shelf === undefined ? (t.shelf ?? STORAGE_SHELF[hit.storage]) : hit.shelf;
    return {
      known: true, icon, packType: hit.packType, packSize: hit.packSize, unit: hit.unit,
      lasts: hit.lasts ?? 'week', perWeek: hit.perWeek ?? 7, storage: hit.storage, shelfLifeDays: shelf,
      openDays: t.open ?? null, freezable: !!t.freeze,
      pantry: isPantry(hit),
    };
  }
  const icon = matchIcon(name) ?? FALLBACK_ICON;
  const t = storageDefaults({ icon, storage: 'cupboard', packType: 'package' });
  return {
    known: false, icon, packType: 'package', packSize: 1, unit: 'pcs',
    lasts: 'week', perWeek: 7, storage: 'cupboard', shelfLifeDays: t.shelf ?? null, openDays: t.open ?? null, freezable: !!t.freeze, pantry: false,
  };
}

/** Запас за замовчуванням: довго стоїть у шафі (крупи, олія, спеції) або банка/пляшка. */
function isPantry(c) {
  return c.storage === 'cupboard' && (['2w', 'month', 'longer'].includes(c.lasts) || c.packType === 'jar' || c.packType === 'bottle');
}
