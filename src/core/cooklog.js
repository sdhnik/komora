// Журнал готування з Печі (вкладка cooklog). Комора лише читає його: грами списуються із залишку
// (з COOK.deductFrom) і уточнюють швидкість, «Немає вдома» стає подією «закінчилось».
// Розрахунок спільний з Піччю — у ядрі.
export { parseCooklog, cookUsage, deductMode, perGram } from 'hospoda-core/stock';
