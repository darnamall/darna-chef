/**
 * Cross-language Tunisian Derja / Modern Standard Arabic / French / English
 * ingredient synonym resolution so "بطاطا", "pomme de terre", and "potato"
 * map to the same canonical key and prevent duplicate pantry entries.
 */

export interface SynonymEntry {
  canonicalKey: string;
  defaultCategory: 'produce' | 'meat' | 'dairy' | 'pantry' | 'spices' | 'bakery' | 'beverages';
  aliases: string[];
}

export const INGREDIENT_SYNONYMS: SynonymEntry[] = [
  {
    canonicalKey: 'potato',
    defaultCategory: 'produce',
    aliases: ['potato', 'potatoes', 'batata', 'pomme de terre', 'pommes de terre', 'pdt', 'بطاطا', 'بطاطس'],
  },
  {
    canonicalKey: 'tomato',
    defaultCategory: 'produce',
    aliases: ['tomato', 'tomatoes', 'tomate', 'tomates', 'tmatem', 'طماطم', 'طماطم طازجة', 'طماطم كرزية'],
  },
  {
    canonicalKey: 'tomato_paste',
    defaultCategory: 'pantry',
    aliases: ['tomato paste', 'concentre de tomate', 'concentré de tomate', 'double concentre', 'tmatem maajouna', 'طماطم معجونة', 'معجون طماطم', 'حكة طماطم'],
  },
  {
    canonicalKey: 'onion',
    defaultCategory: 'produce',
    aliases: ['onion', 'onions', 'oignon', 'oignons', 'oignon rouge', 'bsal', 'بصل', 'بصلة', 'بصل أحمر', 'بصل أخضر'],
  },
  {
    canonicalKey: 'garlic',
    defaultCategory: 'produce',
    aliases: ['garlic', 'ail', 'gousse ail', 'thouma', 'thoum', 'ثوم', 'سنة ثوم', 'فص ثوم'],
  },
  {
    canonicalKey: 'egg',
    defaultCategory: 'dairy',
    aliases: ['egg', 'eggs', 'oeuf', 'oeufs', 'œuf', 'œufs', 'aadhem', '3dham', 'بيض', 'بيضة', 'عظم', 'عظمة', 'بيضات'],
  },
  {
    canonicalKey: 'flour',
    defaultCategory: 'pantry',
    aliases: ['flour', 'farine', 'farina', 'farena', 'فارينة', 'فرينة', 'دقيق', 'طحين'],
  },
  {
    canonicalKey: 'olive_oil',
    defaultCategory: 'pantry',
    aliases: ['olive oil', 'huile d olive', 'huile dolive', 'zit zitouna', 'zit zaytouna', 'زيت زيتونة', 'زيت زيتون', 'زيت'],
  },
  {
    canonicalKey: 'vegetable_oil',
    defaultCategory: 'pantry',
    aliases: ['cooking oil', 'vegetable oil', 'huile vegetale', 'huile de cuisson', 'huile tournesol', 'huile', 'زيت طبخ', 'زيت نباتي', 'زيت قلى', 'زيت قلي'],
  },
  {
    canonicalKey: 'milk',
    defaultCategory: 'dairy',
    aliases: ['milk', 'lait', 'hlib', 'حليب', 'لبن طازج', 'باكو حليب', 'حليب كامل'],
  },
  {
    canonicalKey: 'sugar',
    defaultCategory: 'pantry',
    aliases: ['sugar', 'sucre', 'sokkor', 'sokar', 'سكر', 'سكّر'],
  },
  {
    canonicalKey: 'salt',
    defaultCategory: 'spices',
    aliases: ['salt', 'sel', 'melh', 'ملح'],
  },
  {
    canonicalKey: 'pepper',
    defaultCategory: 'produce',
    aliases: ['bell pepper', 'green pepper', 'pepper', 'poivron', 'poivrons', 'poivron vert', 'felfel', 'فلفل', 'فلفل أخضر', 'فلفل حلو', 'فلفل أحمر'],
  },
  {
    canonicalKey: 'black_pepper',
    defaultCategory: 'spices',
    aliases: ['black pepper', 'poivre', 'poivre noir', 'felfel akhal', 'فلفل أكحل', 'فلفل أسود'],
  },
  {
    canonicalKey: 'paprika',
    defaultCategory: 'spices',
    aliases: ['paprika', 'felfel zina', 'فلفل زينة', 'فلفل أحمر بودرة', 'فلفل عكري'],
  },
  {
    canonicalKey: 'harissa',
    defaultCategory: 'pantry',
    aliases: ['harissa', 'hrissa', 'هريسة', 'هريسة عربي', 'هريسة تونسية'],
  },
  {
    canonicalKey: 'chickpeas',
    defaultCategory: 'pantry',
    aliases: ['chickpea', 'chickpeas', 'pois chiche', 'pois chiches', 'hommos', 'حمص', 'حمص طايب', 'حمص منقوع'],
  },
  {
    canonicalKey: 'tuna',
    defaultCategory: 'meat',
    aliases: ['tuna', 'thon', 'ton', 'تن', 'تونة', 'حكة تن'],
  },
  {
    canonicalKey: 'cheese',
    defaultCategory: 'dairy',
    aliases: ['cheese', 'fromage', 'fromage rape', 'gruyere', 'feta', 'jben', 'جبن', 'جبن مبشور', 'جبن أبيض', 'موتزاريلا'],
  },
  {
    canonicalKey: 'butter',
    defaultCategory: 'dairy',
    aliases: ['butter', 'beurre', 'zebda', 'زبدة'],
  },
  {
    canonicalKey: 'yogurt',
    defaultCategory: 'dairy',
    aliases: ['yogurt', 'yoghurt', 'yaourt', 'yaourt nature', 'yaghourt', 'ياغورت', 'ياغورت طبيعي', 'زبادي'],
  },
  {
    canonicalKey: 'chicken',
    defaultCategory: 'meat',
    aliases: ['chicken', 'poulet', 'blanc de poulet', 'escalope', 'djej', 'دجاج', 'صدر دجاج', 'اسكالوب'],
  },
  {
    canonicalKey: 'beef',
    defaultCategory: 'meat',
    aliases: ['beef', 'boeuf', 'bœuf', 'viande bovine', 'bagri', 'لحم بقري', 'بقري', 'لحم'],
  },
  {
    canonicalKey: 'lamb',
    defaultCategory: 'meat',
    aliases: ['lamb', 'agneau', 'allouch', '3allouch', 'علوش', 'لحم علوش', 'خروف'],
  },
  {
    canonicalKey: 'couscous',
    defaultCategory: 'pantry',
    aliases: ['couscous', 'kosksi', 'kouskous', 'كسكسي', 'كسكس'],
  },
  {
    canonicalKey: 'semolina',
    defaultCategory: 'pantry',
    aliases: ['semolina', 'semoule', 'smid', 'سميد', 'سميد أرطب', 'سميد متوسط'],
  },
  {
    canonicalKey: 'pasta',
    defaultCategory: 'pantry',
    aliases: ['pasta', 'pates', 'pâtes', 'makrouna', 'spaghetti', 'مقرونة', 'معكرونة'],
  },
  {
    canonicalKey: 'rice',
    defaultCategory: 'pantry',
    aliases: ['rice', 'riz', 'roz', 'روز', 'أرز'],
  },
  {
    canonicalKey: 'carrot',
    defaultCategory: 'produce',
    aliases: ['carrot', 'carrots', 'carotte', 'carottes', 'sfinariya', 'sfenaria', 'سفنارية', 'جزر'],
  },
  {
    canonicalKey: 'zucchini',
    defaultCategory: 'produce',
    aliases: ['zucchini', 'courgette', 'courgettes', 'kraa akhdhar', 'قرع أخضر', 'قرع', 'كوسة'],
  },
  {
    canonicalKey: 'parsley',
    defaultCategory: 'produce',
    aliases: ['parsley', 'persil', 'maadnous', 'معدنوس', 'بقدونس'],
  },
  {
    canonicalKey: 'lemon',
    defaultCategory: 'produce',
    aliases: ['lemon', 'lemons', 'citron', 'citrons', 'kares', 'qares', 'قارس', 'قارص', 'ليمون'],
  },
  {
    canonicalKey: 'bread',
    defaultCategory: 'bakery',
    aliases: ['bread', 'pain', 'baguette', 'khobz', 'خبز', 'باقات'],
  },
  {
    canonicalKey: 'yeast',
    defaultCategory: 'pantry',
    aliases: ['yeast', 'levure', 'levure boulangere', 'khmira', 'خميرة', 'خميرة خبز'],
  },
  {
    canonicalKey: 'baking_powder',
    defaultCategory: 'pantry',
    aliases: ['baking powder', 'levure chimique', 'خميرة قاطو', 'خميرة حلوى', 'بيكنج باودر'],
  },
  {
    canonicalKey: 'dates',
    defaultCategory: 'produce',
    aliases: ['date', 'dates', 'datte', 'dattes', 'deglet nour', 'tmar', 'تمر', 'دقلة'],
  },
  {
    canonicalKey: 'almonds',
    defaultCategory: 'pantry',
    aliases: ['almond', 'almonds', 'amande', 'amandes', 'louz', 'لوز'],
  },
  {
    canonicalKey: 'red_lentils',
    defaultCategory: 'pantry',
    aliases: ['red lentils', 'lentilles corail', 'adas ahmar', 'عدس أحمر'],
  },
  {
    canonicalKey: 'lentils',
    defaultCategory: 'pantry',
    aliases: ['lentils', 'lentilles', 'adas', 'عدس'],
  },
  {
    canonicalKey: 'cumin',
    defaultCategory: 'spices',
    aliases: ['cumin', 'kamoun', 'كمون', 'كمّون'],
  },
  {
    canonicalKey: 'turmeric',
    defaultCategory: 'spices',
    aliases: ['turmeric', 'curcuma', 'korkom', 'كركم'],
  },
  {
    canonicalKey: 'coriander',
    defaultCategory: 'spices',
    aliases: ['coriander', 'coriandre', 'tabel', 'تابل', 'تبل', 'كزبر'],
  },
  {
    canonicalKey: 'cinnamon',
    defaultCategory: 'spices',
    aliases: ['cinnamon', 'cannelle', 'karfa', 'قرفة'],
  },
  {
    canonicalKey: 'water',
    defaultCategory: 'beverages',
    aliases: ['water', 'eau', 'maa', 'ماء', 'ماء دافي'],
  },
];

function cleanText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip French accents
    .replace(/[\u064B-\u065F\u0670]/g, '') // strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/['’`\-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripArabicArticle(text: string): string {
  return text
    .split(' ')
    .map((w) => (w.length > 3 && w.startsWith('ال') ? w.slice(2) : w))
    .join(' ');
}

const ALIAS_MAP = new Map<string, SynonymEntry>();
for (const entry of INGREDIENT_SYNONYMS) {
  ALIAS_MAP.set(cleanText(entry.canonicalKey), entry);
  for (const alias of entry.aliases) {
    const cleaned = cleanText(alias);
    ALIAS_MAP.set(cleaned, entry);
    ALIAS_MAP.set(stripArabicArticle(cleaned), entry);
  }
}

export function resolveCanonicalKey(nameOrKey: string): string {
  const cleaned = cleanText(nameOrKey);
  if (!cleaned) return 'item';
  const direct = ALIAS_MAP.get(cleaned) || ALIAS_MAP.get(stripArabicArticle(cleaned));
  if (direct) return direct.canonicalKey;

  // Fallback normalized slug matching calculations.ts conventions
  return (
    nameOrKey
      .trim()
      .toLowerCase()
      .replace(/[\u064B-\u0652]/g, '')
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'item'
  );
}

export function inferIngredientCategory(
  nameOrKey: string
): 'produce' | 'meat' | 'dairy' | 'pantry' | 'spices' | 'bakery' | 'beverages' {
  const cleaned = cleanText(nameOrKey);
  const direct = ALIAS_MAP.get(cleaned) || ALIAS_MAP.get(stripArabicArticle(cleaned));
  return direct?.defaultCategory || 'pantry';
}

export function ingredientsMatch(a: string, b: string): boolean {
  const ka = resolveCanonicalKey(a);
  const kb = resolveCanonicalKey(b);
  if (ka === kb) return true;
  // Also allow oil fallback check only if explicitly matched
  const ca = stripArabicArticle(cleanText(a));
  const cb = stripArabicArticle(cleanText(b));
  return ca.length >= 3 && cb.length >= 3 && (ca === cb || ca.includes(cb) || cb.includes(ca));
}
