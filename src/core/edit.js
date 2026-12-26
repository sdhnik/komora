// Форма товару може бути відкрита довго: тим часом синхронізація приносить зміни з інших пристроїв.

const same = (a, b) => String(a ?? '') === String(b ?? '');

/** Поля, які людина справді змінила у формі: before — форма в момент відкриття, after — у момент збереження. */
export function editedFields(before, after) {
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  return Object.fromEntries([...keys].filter((k) => !same(before[k], after[k])).map((k) => [k, after[k]]));
}
