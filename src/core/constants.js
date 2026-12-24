// Константи моделі. Значення узгоджені в специфікації.

// Числа обліку запасів спільні з Піччю — у ядрі.
export { CHECK_DAYS, LEARN, COOK } from 'hospoda-core/stock';

/** Відповіді майстра «На скільки вистачає однієї?», у днях. */
export const LASTS_DAYS = { '2-3d': 2.5, week: 7, '2w': 14, month: 30, longer: 60 };

/** Терміни зберігання за замовчуванням, днів (null = без обмежень). */
export const STORAGE_SHELF = { cupboard: null, fridge: 7, freezer: 90 };

export const PACK_TYPES = ['piece', 'weight', 'bottle', 'pack', 'tray', 'package', 'loaf', 'chunk', 'jar'];
export const UNITS = ['g', 'kg', 'ml', 'l', 'pcs'];
export const STORAGES = ['cupboard', 'fridge', 'freezer'];
export const EVENT_TYPES = ['added', 'bought', 'checked', 'ranOut', 'undone'];

export const DEFAULT_SETTINGS = { shoppingDay: 7, bufferDays: 1, lastBackupAt: null, welcomed: false, aisleOrder: null };

/** Скільки днів після прогнозованого нуля товар «знаю» вважається підозрілим. */
export const OVERDUE_DAYS = 7;
