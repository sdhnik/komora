// Набір спецій для страв Печі (зібрано з «Набору страв» в архітектурі, 5 грудня).
// Кожна — окремий товар у шафі: пачка в грамах, вистачає надовго, типові значення з nutrition.js.

export const SPICE_KIT = [
  { name: 'Перець чорний мелений', icon: 'black_pepper_ground', packSize: 50, for: 'майже всі основні страви' },
  { name: 'Паприка', icon: 'paprika', packSize: 50, for: 'чилбир, гірос, сувлакі, курячі стегна, курка з нутом, чилі' },
  { name: 'Кмин (зіра)', icon: 'cumin', packSize: 50, for: 'чилі, фалафель, муджадара, плов, курка з нутом, томатний суп із нутом' },
  { name: 'Коріандр мелений', icon: 'ground_coriander', packSize: 50, for: 'афеліа, фалафель, каррі' },
  { name: 'Куркума', icon: 'turmeric', packSize: 50, for: 'куряче каррі, плов' },
  { name: 'Каррі', icon: 'curry', packSize: 50, for: 'куряче каррі' },
  { name: 'Пластівці чилі', icon: 'chili_flakes', packSize: 30, for: 'чилі, пад-тай, паста з креветками' },
  { name: 'Імбир мелений', icon: 'ground_ginger', packSize: 30, for: 'курка теріякі, каррі, курка в арахісовому соусі' },
  { name: 'Кориця', icon: 'cinnamon', packSize: 50, for: 'вівсянка, рисова каша, Dutch baby, банановий хліб, мусака' },
  { name: 'Мускатний горіх', icon: 'nutmeg', packSize: 30, for: 'мусака, макаронія ту фурну' },
  { name: 'Орегано', icon: 'oregano', packSize: 20, for: 'сувлакі, гірос, кефтедес, піца, болоньєзе, паста з тунцем, курка з лимоном' },
  { name: 'Чебрець', icon: 'thyme', packSize: 20, for: 'запечена риба, курячі стегна з бататом, рагу' },
  { name: 'Розмарин', icon: 'rosemary', packSize: 20, for: 'курячі стегна з картоплею, печена картопля' },
  { name: 'М’ята сушена', icon: 'dried_mint', packSize: 20, for: 'кефтедес, тзатзикі, халумі' },
  { name: 'Базилік сушений', icon: 'dried_basil', packSize: 20, for: 'томатний суп, болоньєзе, піца на тортильї' },
  { name: 'Лавровий лист', icon: 'bay_leaf', packSize: 10, for: 'супи, бульйон, тушкована яловичина, голубці, рагу' },
  { name: 'Ванільний цукор', icon: 'vanilla_sugar', packSize: 50, for: 'вафлі, френч-тост, банановий хліб, сирна запіканка' },
];

/** Товар з набору (без id) — для saveProduct. */
export const spiceProduct = (s) => ({
  name: s.name, icon: s.icon, packType: 'pack', packSize: s.packSize, unit: 'g',
  daysPerPack: 60, storage: 'cupboard', shelfLifeDays: null, pantry: true,
});

const norm = (s) => String(s).toLowerCase().replace(/[’'`ʼ]/g, '').replace(/\s+/g, ' ').trim();
/** Наявний товар з такою самою назвою (без архівних і видалених). */
export const existingSpice = (products, s) => products.find((p) => !p.deleted && norm(p.name) === norm(s.name)) ?? null;
