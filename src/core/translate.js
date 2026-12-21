// Підказка для магазину на Кіпрі: англійська й грецька назви товару.
// Спершу шукаємо за словами в назві (точніше), потім за іконкою (загальна назва).

const BY_ICON = {
  oil: ['Oil', 'Λάδι'], sausage: ['Sausage', 'Λουκάνικο'], sour_cream: ['Sour cream', 'Ξινή κρέμα'], yogurt: ['Yogurt', 'Γιαούρτι'],
  kefir: ['Kefir', 'Κεφίρ'], minced_meat: ['Minced meat', 'Κιμάς'], chicken: ['Chicken breast', 'Κοτόπουλο φιλέτο'], buckwheat: ['Buckwheat', 'Φαγόπυρο'],
  pasta: ['Pasta', 'Ζυμαρικά'], flour: ['Flour', 'Αλεύρι'], sugar: ['Sugar', 'Ζάχαρη'], oatmeal: ['Oats', 'Βρώμη'], jam: ['Jam', 'Μαρμελάδα'],
  water: ['Water', 'Νερό'], zucchini: ['Zucchini', 'Κολοκυθάκια'], cottage_cheese: ['Cottage cheese', 'Τυρί κότατζ'], milk: ['Milk', 'Γάλα'],
  cheese: ['Cheese', 'Τυρί'], butter: ['Butter', 'Βούτυρο'], egg: ['Eggs', 'Αυγά'], bread: ['Bread', 'Ψωμί'], croissant: ['Croissant', 'Κρουασάν'],
  rice: ['Rice', 'Ρύζι'], spaghetti: ['Spaghetti', 'Σπαγγέτι'], meat: ['Meat', 'Κρέας'], poultry: ['Chicken thighs', 'Μπούτι κοτόπουλο'],
  bacon: ['Bacon', 'Μπέικον'], fish: ['Fish', 'Ψάρι'], potato: ['Potatoes', 'Πατάτες'], tomato: ['Tomatoes', 'Ντομάτες'], cucumber: ['Cucumber', 'Αγγούρι'],
  carrot: ['Carrots', 'Καρότα'], onion: ['Onions', 'Κρεμμύδια'], garlic: ['Garlic', 'Σκόρδο'], apple: ['Apples', 'Μήλα'], banana: ['Bananas', 'Μπανάνες'],
  lemon: ['Lemons', 'Λεμόνια'], grapes: ['Grapes', 'Σταφύλια'], olive: ['Olives', 'Ελιές'], coffee: ['Coffee', 'Καφές'], tea: ['Tea', 'Τσάι'],
  juice: ['Juice', 'Χυμός'], honey: ['Honey', 'Μέλι'], choco: ['Chocolate', 'Σοκολάτα'], cookie: ['Biscuits', 'Μπισκότα'],
  sponge: ['Sponge', 'Σφουγγάρι'], paper: ['Napkins', 'Χαρτοπετσέτες'], salt: ['Salt', 'Αλάτι'], avocado: ['Avocado', 'Αβοκάντο'],
  broccoli: ['Broccoli', 'Μπρόκολο'], pepper: ['Bell pepper', 'Πιπεριά'], chili: ['Chili pepper', 'Καυτερή πιπεριά'], eggplant: ['Eggplant', 'Μελιτζάνα'],
  mushroom: ['Mushrooms', 'Μανιτάρια'], corn: ['Sweet corn', 'Καλαμπόκι'], lettuce: ['Lettuce', 'Μαρούλι'], beans: ['Beans', 'Φασόλια'],
  nuts: ['Nuts', 'Ξηροί καρποί'], shrimp: ['Shrimps', 'Γαρίδες'], pear: ['Pears', 'Αχλάδια'], orange: ['Oranges', 'Πορτοκάλια'],
  peach: ['Peaches', 'Ροδάκινα'], strawberry: ['Strawberries', 'Φράουλες'], blueberries: ['Blueberries', 'Μύρτιλα'], cherries: ['Cherries', 'Κεράσια'],
  watermelon: ['Watermelon', 'Καρπούζι'], melon: ['Melon', 'Πεπόνι'], pineapple: ['Pineapple', 'Ανανάς'], kiwi: ['Kiwi', 'Ακτινίδιο'],
  mango: ['Mango', 'Μάνγκο'], coconut: ['Coconut', 'Καρύδα'], canned_food: ['Canned food', 'Κονσέρβα'], baguette: ['Baguette', 'Μπαγκέτα'],
  flatbread: ['Flatbread', 'Πίτα'], candy: ['Sweets', 'Καραμέλες'], ice_cream: ['Ice cream', 'Παγωτό'], cake: ['Cake', 'Κέικ'],
  waffles: ['Waffles', 'Βάφλες'], pizza: ['Pizza', 'Πίτσα'], poultry_mince: ['Chicken mince', 'Κιμάς κοτόπουλο'],
  salmon: ['Salmon', 'Σολομός'], canned_tuna: ['Canned tuna', 'Τόνος κονσέρβα'], chickpeas: ['Chickpeas', 'Ρεβίθια'], cabbage: ['Cabbage', 'Λάχανο'],
  sauerkraut: ['Sauerkraut', 'Λάχανο τουρσί'], mixed_berries: ['Mixed berries', 'Μούρα ανάμεικτα'], couscous: ['Couscous', 'Κουσκούς'],
  brown_rice: ['Brown rice', 'Καστανό ρύζι'], quinoa: ['Quinoa', 'Κινόα'], bulgur: ['Bulgur', 'Πουργούρι'], lentils: ['Lentils', 'Φακές'],
  passata: ['Passata', 'Πασσάτα'], raisins: ['Raisins', 'Σταφίδες'], mixed_nuts: ['Mixed nuts', 'Ανάμεικτοι ξηροί καρποί'], maple_syrup: ['Maple syrup', 'Σιρόπι σφενδάμου'],
  soy_sauce: ['Soy sauce', 'Σάλτσα σόγιας'], spices: ['Spices', 'Μπαχαρικά'], dried_herbs: ['Dried herbs', 'Αποξηραμένα βότανα'], cinnamon: ['Cinnamon', 'Κανέλα'],
  paprika: ['Paprika', 'Πάπρικα'], chili_flakes: ['Chili flakes', 'Νιφάδες τσίλι'], turmeric: ['Turmeric', 'Κουρκουμάς'], curry: ['Curry powder', 'Κάρι'],
  black_pepper_ground: ['Ground black pepper', 'Μαύρο πιπέρι'], cumin: ['Cumin', 'Κύμινο'], ground_coriander: ['Ground coriander', 'Κόλιαντρο σκόνη'],
  nutmeg: ['Nutmeg', 'Μοσχοκάρυδο'], ground_ginger: ['Ground ginger', 'Τζίντζερ σκόνη'], oregano: ['Oregano', 'Ρίγανη'], dried_basil: ['Dried basil', 'Βασιλικός'],
  thyme: ['Thyme', 'Θυμάρι'], rosemary: ['Rosemary', 'Δεντρολίβανο'], dried_mint: ['Dried mint', 'Δυόσμος'], bay_leaf: ['Bay leaves', 'Δάφνη'],
  mixed_herbs: ['Mixed herbs', 'Μείγμα μυρωδικών'], bouillon_cubes: ['Stock cubes', 'Κύβοι ζωμού'], vanilla_sugar: ['Vanilla sugar', 'Βανιλιούχος ζάχαρη'],
  sweet_potato: ['Sweet potatoes', 'Γλυκοπατάτες'], crepes: ['Crepes', 'Κρέπες'], pancakes: ['Pancakes', 'Τηγανίτες'], syrnyky: ['Cottage cheese pancakes', 'Τηγανίτες τυριού'],
  cinnamon_roll: ['Cinnamon roll', 'Ρολό κανέλας'], lotion: ['Toiletries', 'Είδη περιποίησης'], bucket: ['Bucket', 'Κουβάς'], herbs: ['Fresh herbs', 'Φρέσκα μυρωδικά'], ginger: ['Ginger', 'Τζίντζερ'],
  halloumi: ['Halloumi', 'Χαλλούμι'], feta: ['Feta', 'Φέτα'], chicken_liver: ['Chicken liver', 'Συκώτι κοτόπουλο'], peanut_butter: ['Peanut butter', 'Φυστικοβούτυρο'],
  tahini: ['Tahini', 'Ταχίνι'], granola: ['Granola', 'Γκρανόλα'], sesame: ['Sesame seeds', 'Σουσάμι'], mustard: ['Mustard', 'Μουστάρδα'],
  baking_powder: ['Baking powder', 'Μπέικιν πάουντερ'], rice_noodles: ['Rice noodles', 'Νουντλς ρυζιού'], coconut_milk: ['Coconut milk', 'Γάλα καρύδας'],
  cocoa: ['Cocoa', 'Κακάο'], spinach: ['Spinach', 'Σπανάκι'], beef: ['Beef', 'Μοσχάρι'], pork: ['Pork', 'Χοιρινό'], mackerel: ['Mackerel', 'Σκουμπρί'],
  white_fish: ['White fish fillet', 'Φιλέτο λευκού ψαριού'], green_lentils: ['Green lentils', 'Πράσινες φακές'], turkey: ['Turkey breast', 'Φιλέτο γαλοπούλας'],
  mouthwash: ['Mouthwash', 'Στοματικό διάλυμα'], shampoo: ['Shampoo', 'Σαμπουάν'], soap: ['Soap', 'Σαπούνι'], air_freshener: ['Air freshener', 'Αποσμητικό χώρου'],
  kitchen_towels: ['Tea towels', 'Πετσέτες κουζίνας'], paper_towels: ['Paper towels', 'Χαρτί κουζίνας'], toilet_tablets: ['Toilet blocks', 'Ταμπλέτες τουαλέτας'], trash_bags: ['Bin bags', 'Σακούλες σκουπιδιών'],
  baking_paper: ['Baking paper', 'Λαδόχαρτο'], toothpaste: ['Toothpaste', 'Οδοντόκρεμα'], sink_cleaner: ['Sink cleaner', 'Καθαριστικό νιπτήρα'], bath_cleaner: ['Bathroom cleaner', 'Καθαριστικό μπάνιου'],
  dishwashing_liquid: ['Washing-up liquid', 'Υγρό πιάτων'], dishwasher_tablets: ['Dishwasher tablets', 'Ταμπλέτες πλυντηρίου πιάτων'], laundry_detergent: ['Laundry detergent', 'Απορρυπαντικό ρούχων'], fabric_softener: ['Fabric softener', 'Μαλακτικό ρούχων'],
  glass_cleaner: ['Glass cleaner', 'Καθαριστικό τζαμιών'], floor_cleaner: ['Floor cleaner', 'Καθαριστικό πατώματος'], limescale_remover: ['Limescale remover', 'Αφαλατικό'], toilet_cleaner: ['Toilet cleaner', 'Καθαριστικό τουαλέτας'],
  dish_sponges: ['Sponges', 'Σφουγγάρια'], microfiber_cloths: ['Microfibre cloths', 'Πανάκια μικροϊνών'], aluminum_foil: ['Aluminium foil', 'Αλουμινόχαρτο'], cling_film: ['Cling film', 'Μεμβράνη'],
  freezer_bags: ['Freezer bags', 'Σακουλάκια καταψύκτη'], toilet_paper: ['Toilet paper', 'Χαρτί υγείας'], wet_wipes: ['Wet wipes', 'Μωρομάντηλα'], shower_gel: ['Shower gel', 'Αφρόλουτρο'],
  liquid_soap: ['Liquid hand soap', 'Υγρό κρεμοσάπουνο'], deodorant: ['Deodorant', 'Αποσμητικό'], toothbrush: ['Toothbrush', 'Οδοντόβουρτσα'], dental_floss: ['Dental floss', 'Οδοντικό νήμα'],
  cotton_swabs: ['Cotton buds', 'Μπατονέτες'], shaving_foam: ['Shaving foam', 'Αφρός ξυρίσματος'], razor_cartridges: ['Razor blades', 'Ανταλλακτικά ξυραφάκια'],
};

// [початки слів у назві, англійська, грецька]: варіанти через пробіл, «a+b» — обидва слова. Перший збіг виграє.
const BY_NAME = [
  // конкретні товари з Комори (перевірено за списком 5 грудня)
  ['філе+індич', 'Turkey breast', 'Στήθος γαλοπούλας'], ['ягод+заморож', 'Frozen mixed berries', 'Κατεψυγμένα μούρα'],
  ['молок+uht', 'Long-life milk', 'Γάλα μακράς διαρκείας'], ['тортиль+цільнозерн', 'Whole wheat tortillas', 'Τορτίγιες ολικής άλεσης'],
  ['кріп', 'Dill', 'Άνηθος'], ['петрушк', 'Parsley', 'Μαϊντανός'], ['ваніл+цукор', 'Vanilla sugar', 'Βανιλιούχος ζάχαρη'],
  ['нут+консерв', 'Canned chickpeas', 'Ρεβίθια κονσέρβα'], ['бульйон+кубик', 'Stock cubes', 'Κύβοι ζωμού'], ['mixed+herbs', 'Mixed herbs', 'Μείγμα μυρωδικών'],
  ['лосос+заморож', 'Frozen salmon', 'Κατεψυγμένος σολομός'], ['тунец+власн тунц+власн', 'Tuna in brine', 'Τόνος σε άλμη'],
  ['капуст+білокачан', 'White cabbage', 'Λευκό λάχανο'], ['макарон+whole цільнозерн+макарон', 'Whole wheat pasta', 'Ζυμαρικά ολικής άλεσης'],
  ['червон+сочевиц', 'Red lentils', 'Κόκκινες φακές'], ['бараня баранин', 'Lamb mince', 'Αρνίσιος κιμάς'],
  ['коріандр+мелен', 'Ground coriander', 'Κόλιαντρο σκόνη'], ['ізюм', 'Raisins', 'Σταφίδες'], ['печериц', 'Mushrooms', 'Μανιτάρια'],
  ['паприк', 'Paprika', 'Πάπρικα'], ['чилі+пластівц пластівц+чилі', 'Chili flakes', 'Νιφάδες τσίλι'], ['перець+чорн', 'Black pepper', 'Μαύρο πιπέρι'],
  ['кмин зір', 'Cumin', 'Κύμινο'], ['коріандр', 'Coriander', 'Κόλιαντρο'], ['куркум', 'Turmeric', 'Κουρκουμάς'], ['каррі', 'Curry powder', 'Κάρι'],
  ['імбир+мелен', 'Ground ginger', 'Τζίντζερ σκόνη'], ['мускат', 'Nutmeg', 'Μοσχοκάρυδο'], ['орегано', 'Oregano', 'Ρίγανη'], ['чебрец', 'Thyme', 'Θυμάρι'],
  ['розмарин', 'Rosemary', 'Δεντρολίβανο'], ['м’ят мят', 'Dried mint', 'Δυόσμος'], ['базилік', 'Basil', 'Βασιλικός'], ['лавр', 'Bay leaves', 'Δάφνη'],
  ['ваніл', 'Vanilla sugar', 'Βανιλίνη'], ['гвоздик', 'Cloves', 'Γαρύφαλλο'], ['кардамон', 'Cardamom', 'Κάρδαμο'],
  ['халумі', 'Halloumi', 'Χαλλούμι'], ['фет', 'Feta', 'Φέτα'], ['skyr скір', 'Skyr', 'Σκιρ'], ['едам edam', 'Edam', 'Ένταμ'], ['моцарел', 'Mozzarella', 'Μοτσαρέλα'],
  ['грецьк+йогурт', 'Greek yogurt', 'Στραγγιστό γιαούρτι'], ['кисломолоч творог quark', 'Quark / cottage cheese', 'Τυρί κότατζ'],
  ['індич', 'Turkey', 'Γαλοπούλα'], ['свинин', 'Pork', 'Χοιρινό'], ['яловичин', 'Beef', 'Μοσχάρι'], ['печін', 'Chicken liver', 'Συκωτάκια κοτόπουλου'],
  ['скумбрі', 'Mackerel', 'Σκουμπρί'], ['тунец тунц', 'Tuna', 'Τόνος'],
  ['тортиль', 'Tortilla wraps', 'Τορτίγιες'], ['піт', 'Pita', 'Πίτα'], ['кокосов+молок', 'Coconut milk', 'Γάλα καρύδας'], ['рисов+локшин', 'Rice noodles', 'Νουντλς ρυζιού'],
  ['арахісов+паст', 'Peanut butter', 'Φυστικοβούτυρο'], ['арахіс', 'Peanuts', 'Φιστίκια'], ['шпинат', 'Spinach', 'Σπανάκι'], ['гранол', 'Granola', 'Γκρανόλα'],
  ['какао', 'Cocoa', 'Κακάο'], ['оливков+олі', 'Olive oil', 'Ελαιόλαδο'], ['соняшник', 'Sunflower oil', 'Ηλιέλαιο'], ['гірчиц', 'Mustard', 'Μουστάρδα'],
  ['сметан', 'Sour cream', 'Ξινή κρέμα'], ['вершк', 'Cream', 'Κρέμα γάλακτος'], ['мелен+кав', 'Ground coffee', 'Καφές φίλτρου'],
];

const norm = (s) => String(s ?? '').toLowerCase().replace(/[’'`ʼ]/g, '’');

/** Назви зі словника: { en, el } або null. */
export function autoNames(p) {
  const name = norm(p.name);
  const words = name.split(/[^\p{L}’]+/u).filter(Boolean);
  const has = (stem) => words.some((w) => w.startsWith(stem));
  for (const [keys, en, el] of BY_NAME) {
    if (keys.split(' ').some((alt) => alt.split('+').every(has))) return { en, el };
  }
  const t = BY_ICON[p.icon];
  return t ? { en: t[0], el: t[1] } : null;
}

/** Назви для магазину: свої (поля nameEn/nameEl у товарі) або зі словника. */
export function foreignNames(p) {
  const auto = autoNames(p);
  const en = String(p.nameEn ?? '').trim() || auto?.en || '';
  const el = String(p.nameEl ?? '').trim() || auto?.el || '';
  return en || el ? { en, el } : null;
}

export const foreignLine = (p) => { const f = foreignNames(p); return f ? [f.en, f.el].filter(Boolean).join(' · ') : ''; };
