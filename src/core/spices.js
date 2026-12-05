// Набір спецій для страв Печі (зібрано з «Набору страв» в архітектурі, 5 грудня).
// Кожна — окремий товар у шафі: пачка в грамах, вистачає надовго, типові значення з nutrition.js.

export const SPICE_KIT = [
  { name: 'Перець чорний мелений', icon: 'spices', packSize: 50, for: 'майже всі основні страви' },
  { name: 'Паприка', icon: 'spices', packSize: 50, for: 'чилбир, гірос, сувлакі, курячі стегна, курка з нутом, чилі' },
  { name: 'Кмин (зіра)', icon: 'spices', packSize: 50, for: 'чилі, фалафель, муджадара, плов, курка з нутом, томатний суп із нутом' },
  { name: 'Коріандр мелений', icon: 'spices', packSize: 50, for: 'афеліа, фалафель, каррі' },
  { name: 'Куркума', icon: 'spices', packSize: 50, for: 'куряче каррі, плов' },
  { name: 'Каррі', icon: 'spices', packSize: 50, for: 'куряче каррі' },
  { name: 'Пластівці чилі', icon: 'spices', packSize: 30, for: 'чилі, пад-тай, паста з креветками' },
  { name: 'Імбир мелений', icon: 'spices', packSize: 30, for: 'курка теріякі, каррі, курка в арахісовому соусі' },
  { name: 'Кориця', icon: 'cinnamon', packSize: 50, for: 'вівсянка, рисова каша, Dutch baby, банановий хліб, мусака' },
  { name: 'Мускатний горіх', icon: 'spices', packSize: 30, for: 'мусака, макаронія ту фурну' },
  { name: 'Орегано', icon: 'dried_herbs', packSize: 20, for: 'сувлакі, гірос, кефтедес, піца, болоньєзе, паста з тунцем, курка з лимоном' },
  { name: 'Чебрець', icon: 'dried_herbs', packSize: 20, for: 'запечена риба, курячі стегна з бататом, рагу' },
  { name: 'Розмарин', icon: 'dried_herbs', packSize: 20, for: 'курячі стегна з картоплею, печена картопля' },
  { name: 'М’ята сушена', icon: 'dried_herbs', packSize: 20, for: 'кефтедес, тзатзикі, халумі' },
  { name: 'Базилік сушений', icon: 'dried_herbs', packSize: 20, for: 'томатний суп, болоньєзе, піца на тортильї' },
  { name: 'Лавровий лист', icon: 'dried_herbs', packSize: 10, for: 'супи, бульйон, тушкована яловичина, голубці, рагу' },
  { name: 'Ванільний цукор', icon: 'sugar', packSize: 50, for: 'вафлі, френч-тост, банановий хліб, сирна запіканка' },
];

/** Товар з набору (без id) — для saveProduct. */
export const spiceProduct = (s) => ({
  name: s.name, icon: s.icon, packType: 'pack', packSize: s.packSize, unit: 'g',
  daysPerPack: 60, storage: 'cupboard', shelfLifeDays: null, pantry: true,
});

const norm = (s) => String(s).toLowerCase().replace(/[’'`ʼ]/g, '').replace(/\s+/g, ' ').trim();
/** Наявний товар з такою самою назвою (без архівних і видалених). */
export const existingSpice = (products, s) => products.find((p) => !p.deleted && norm(p.name) === norm(s.name)) ?? null;
