import { Recipe } from '../types';
import { TUNISIAN_RECIPES_PART_A } from './tunisianRecipesA';
import { TUNISIAN_RECIPES_PART_B } from './tunisianRecipesB';
import { TUNISIAN_RECIPES_PART_C } from './tunisianRecipesC';
import { TUNISIAN_RECIPES_PART_D } from './tunisianRecipesD';
import { TUNISIAN_RECIPES_PART_E } from './tunisianRecipesE';
import { TUNISIAN_RECIPES_PART_F } from './tunisianRecipesF';
import { INTERNATIONAL_RECIPES_PART_B } from './internationalRecipesB';

/**
 * Primary verified authentic Tunisian culinary encyclopedia.
 * Every recipe maps 1:1 to a unique locally saved Wikimedia Commons CC/CC0/PD photograph
 * or null if no reusable photo is available yet.
 */
export const TUNISIAN_RECIPES: Recipe[] = [
  ...TUNISIAN_RECIPES_PART_A,
  ...TUNISIAN_RECIPES_PART_B,
  ...TUNISIAN_RECIPES_PART_C,
  ...TUNISIAN_RECIPES_PART_D,
  ...TUNISIAN_RECIPES_PART_E,
  ...TUNISIAN_RECIPES_PART_F,
];

/**
 * Secondary international & Mediterranean recipes — clearly separated from Tunisian cuisine.
 * Popular dishes Tunisian families cook & search for, plus original athletic/wellness entries.
 */
export const INTERNATIONAL_RECIPES: Recipe[] = [
  ...INTERNATIONAL_RECIPES_PART_B,
  {
    id: 'quinoa-chicken-bowl',
    title: {
      tn: 'بول الكينوا بالدجاج المشوي',
      fr: 'Bol quinoa & poulet grillé',
      en: 'Grilled Chicken Quinoa Bowl',
    },
    description: {
      tn: 'وجبة رياضية متوازنة وغنية بالبروتين مع الكينوا، الدجاج المتبّل، الخضرة، وزيت الزيتونة.',
      fr: 'Assiette sportive complète et riche en protéines : quinoa, poulet grillé et légumes croquants.',
      en: 'High-protein athletic bowl pairing fluffy quinoa, spiced grilled chicken, crisp cucumber, and olive oil.',
    },
    cuisine: 'international',
    categories: ['international', 'sports', 'lunch', 'dinner', 'salad', 'quick'],
    source: 'مكتبة التغذية العالمية — دارنا شيف',
    verificationStatus: 'verified',
    nutritionStatus: 'estimated',
    photo: null,
    prepMinutes: 10,
    cookMinutes: 20,
    difficulty: 'easy',
    servings: 2,
    visualTheme: 'quinoa',
    weatherSuitability: ['hot', 'mild'],
    dietaryTags: ['gluten-free', 'high-protein'],
    isSports: true,
    isQuick: true,
    ingredients: [
      { normalizedKey: 'quinoa', name: { tn: 'كينوا', fr: 'Quinoa', en: 'Quinoa' }, quantity: 150, unit: 'g', category: 'pantry' },
      { normalizedKey: 'chicken', name: { tn: 'صدر دجاج', fr: 'Blanc de poulet', en: 'Chicken breast' }, quantity: 320, unit: 'g', category: 'meat' },
      { normalizedKey: 'tomato', name: { tn: 'طماطم كرزية', fr: 'Tomates', en: 'Tomatoes' }, quantity: 150, unit: 'g', category: 'produce' },
      { normalizedKey: 'olive_oil', name: { tn: 'زيت زيتونة', fr: 'Huile d’olive', en: 'Olive oil' }, quantity: 2, unit: 'tbsp', category: 'pantry' },
    ],
    steps: {
      tn: [
        'اغسل الكينوا واطبخها في ماء مملّح 15 دقيقة.',
        'اشوي صدر الدجاج المتبّل بالكمون والليمون في المقلاة.',
        'رتّب الكينوا والدجاج والطماطم في بول وزيد زيت الزيتونة.',
      ],
      fr: [
        'Rincez et cuisez le quinoa 15 minutes dans l’eau bouillante.',
        'Grillez le poulet assaisonné au citron et épices.',
        'Assemblez dans un bol avec tomates et huile d’olive.',
      ],
      en: [
        'Rinse and simmer quinoa for 15 minutes until fluffy.',
        'Grill lemon-spiced chicken breasts and slice.',
        'Assemble bowls with quinoa, chicken, tomatoes, and olive oil.',
      ],
    },
    tips: {
      tn: ['ممتاز بعد التمرين لتعويض البروتين والطاقة.'],
      fr: ['Idéal après une séance de sport.'],
      en: ['Great post-workout meal for muscle recovery.'],
    },
    equipment: {
      tn: ['طنجرة صغيرة', 'مقلاة شواء'],
      fr: ['Casserole', 'Poêle grill'],
      en: ['Saucepan', 'Grill pan'],
    },
    mistakes: {
      tn: ['لازم تغسل الكينوا قبل الطياب باش ما تجيش مرّة.'],
      fr: ['Pensez à bien rincer le quinoa.'],
      en: ['Always rinse quinoa before cooking to remove bitterness.'],
    },
    nutritionPerServing: { calories: 480, protein: 44, carbs: 45, fat: 14, fiber: 6, isEstimated: true },
  },
  {
    id: 'red-lentil-soup',
    title: {
      tn: 'شربة عدس أحمر دافئة',
      fr: 'Soupe épicée de lentilles corail',
      en: 'Spiced Red Lentil Soup',
    },
    description: {
      tn: 'شربة سريعة وصحية برشا بالعدس الأحمر، الجزر، الكركم، والكمون.',
      fr: 'Velouté réconfortant aux lentilles corail, carottes, cumin et citron.',
      en: 'Silky warming soup made with red lentils, carrots, turmeric, cumin, and bright lemon.',
    },
    cuisine: 'mediterranean',
    categories: ['mediterranean', 'soup', 'vegetarian', 'ramadan', 'quick', 'dinner'],
    source: 'مكتبة المطبخ المتوسطي — دارنا شيف',
    verificationStatus: 'verified',
    nutritionStatus: 'estimated',
    photo: null,
    prepMinutes: 8,
    cookMinutes: 22,
    difficulty: 'easy',
    servings: 4,
    visualTheme: 'lentil',
    weatherSuitability: ['cold', 'rainy'],
    dietaryTags: ['vegetarian', 'vegan', 'gluten-free', 'high-fiber'],
    ramadanSlot: 'iftar',
    isQuick: true,
    ingredients: [
      { normalizedKey: 'red_lentils', name: { tn: 'عدس أحمر', fr: 'Lentilles corail', en: 'Red lentils' }, quantity: 250, unit: 'g', category: 'pantry' },
      { normalizedKey: 'carrot', name: { tn: 'سفنارية', fr: 'Carottes', en: 'Carrots' }, quantity: 200, unit: 'g', category: 'produce' },
      { normalizedKey: 'onion', name: { tn: 'بصل', fr: 'Oignon', en: 'Onion' }, quantity: 1, unit: 'piece', category: 'produce' },
      { normalizedKey: 'olive_oil', name: { tn: 'زيت زيتونة', fr: 'Huile d’olive', en: 'Olive oil' }, quantity: 2, unit: 'tbsp', category: 'pantry' },
    ],
    steps: {
      tn: [
        'قلّي البصل والسفنارية في زيت الزيتونة مع الكمون والكركم.',
        'زيد العدس المغسول و1.2 لتر ماء وخليه يطيب 20 دقيقة.',
        'رحي الشربة بالخلاط وقدّمها مع عصرة قارس.',
      ],
      fr: [
        'Faites suer oignon et carottes avec cumin et curcuma.',
        'Ajoutez les lentilles rincées et 1,2 L d’eau; cuisez 20 minutes.',
        'Mixez jusqu’à consistance veloutée et ajoutez du citron.',
      ],
      en: [
        'Sauté diced onion and carrots with cumin and turmeric.',
        'Add rinsed lentils and 1.2 L water; simmer 20 minutes.',
        'Blend until velvety and finish with lemon juice.',
      ],
    },
    tips: {
      tn: ['تحبّها أخثر؟ زيد بطاطا صغيرة تطيب مع العدس.'],
      fr: ['Servez avec un filet d’huile d’olive et du persil.'],
      en: ['Drizzle with olive oil and chili flakes before serving.'],
    },
    equipment: {
      tn: ['طنجرة', 'خلاط يدوي'],
      fr: ['Casserole', 'Mixeur plongeant'],
      en: ['Pot', 'Immersion blender'],
    },
    mistakes: {
      tn: ['ما تنساش غسل العدس قبل الطياب.'],
      fr: ['Ne salez pas trop avant le mixage.'],
      en: ['Season with salt and lemon after blending for best balance.'],
    },
    nutritionPerServing: { calories: 270, protein: 16, carbs: 39, fat: 7, fiber: 9, isEstimated: true },
  },
  {
    id: 'date-protein-smoothie',
    title: {
      tn: 'سموذي البروتين بالتمر واللوز',
      fr: 'Smoothie protéiné dattes & amandes',
      en: 'Date & Almond Protein Smoothie',
    },
    description: {
      tn: 'مشروب منعش للسحور أو بعد الرياضة، طبيعي بالكامل وبنين برشا.',
      fr: 'Boisson onctueuse et énergisante aux dattes, amandes, lait et yaourt grec.',
      en: 'Creamy, naturally sweetened energy drink with dates, almonds, milk, and yogurt.',
    },
    cuisine: 'international',
    categories: ['international', 'drink', 'sports', 'ramadan', 'breakfast', 'quick'],
    source: 'مكتبة التغذية الرياضية — دارنا شيف',
    verificationStatus: 'verified',
    nutritionStatus: 'estimated',
    photo: null,
    prepMinutes: 5,
    cookMinutes: 0,
    difficulty: 'easy',
    servings: 2,
    visualTheme: 'smoothie',
    weatherSuitability: ['hot', 'mild'],
    dietaryTags: ['vegetarian', 'gluten-free', 'high-protein'],
    ramadanSlot: 'drink',
    isSports: true,
    isQuick: true,
    ingredients: [
      { normalizedKey: 'milk', name: { tn: 'حليب', fr: 'Lait', en: 'Milk' }, quantity: 400, unit: 'ml', category: 'dairy' },
      { normalizedKey: 'dates', name: { tn: 'تمر', fr: 'Dattes', en: 'Dates' }, quantity: 6, unit: 'piece', category: 'produce' },
      { normalizedKey: 'almonds', name: { tn: 'لوز', fr: 'Amandes', en: 'Almonds' }, quantity: 30, unit: 'g', category: 'pantry' },
      { normalizedKey: 'yogurt', name: { tn: 'ياغورت طبيعي', fr: 'Yaourt nature', en: 'Plain yogurt' }, quantity: 150, unit: 'g', category: 'dairy' },
    ],
    steps: {
      tn: [
        'انقع التمر 5 دقايق في شوية حليب دافي باش يطرى.',
        'حط كل المكونات في الخلاط واضربهم مليح لين يتجانسوا.',
        'قدّمو بارد بعد التمرين أو في السحور.',
      ],
      fr: [
        'Faites ramollir les dattes dénoyautées dans un peu de lait.',
        'Mixez tous les ingrédients jusqu’à texture lisse.',
        'Servez bien frais.',
      ],
      en: [
        'Soften pitted dates in a splash of milk if firm.',
        'Blend milk, dates, almonds, and yogurt until silky.',
        'Serve chilled right away.',
      ],
    },
    tips: {
      tn: ['زيد رشة قرفة لنكهة أدفى.'],
      fr: ['Ajoutez une pincée de cannelle ou des glaçons.'],
      en: ['Add a pinch of cinnamon and ice cubes for extra freshness.'],
    },
    equipment: {
      tn: ['خلاط كهربائي'],
      fr: ['Blender'],
      en: ['Blender'],
    },
    mistakes: {
      tn: ['ثبّت اللي نحّيت النواة من التمر قبل الخلط.'],
      fr: ['Vérifiez toujours les noyaux des dattes.'],
      en: ['Double-check that every date is pitted before blending.'],
    },
    nutritionPerServing: { calories: 295, protein: 13, carbs: 39, fat: 10, fiber: 4, isEstimated: true },
  },
  {
    id: 'med-chickpea-salad',
    title: {
      tn: 'سلاطة متوسطية بالحمص والجبن',
      fr: 'Salade méditerranéenne pois chiches & feta',
      en: 'Mediterranean Chickpea Salad',
    },
    description: {
      tn: 'سلاطة خفيفة ومنعشة لأيام الصيف السخونة، غنية بالألياف والبروتين النباتي.',
      fr: 'Salade croquante et fraîche parfaite par temps chaud, riche en fibres et protéines.',
      en: 'Crisp summer salad tossed with chickpeas, ripe tomatoes, fresh herbs, and lemon olive oil.',
    },
    cuisine: 'mediterranean',
    categories: ['mediterranean', 'salad', 'vegetarian', 'quick', 'sports', 'lunch'],
    source: 'مكتبة المطبخ المتوسطي — دارنا شيف',
    verificationStatus: 'verified',
    nutritionStatus: 'estimated',
    photo: null,
    prepMinutes: 10,
    cookMinutes: 0,
    difficulty: 'easy',
    servings: 2,
    visualTheme: 'salad',
    weatherSuitability: ['hot', 'mild'],
    dietaryTags: ['vegetarian', 'gluten-free', 'high-fiber'],
    isQuick: true,
    isSports: true,
    ingredients: [
      { normalizedKey: 'chickpeas', name: { tn: 'حمص طايب', fr: 'Pois chiches cuits', en: 'Cooked chickpeas' }, quantity: 250, unit: 'g', category: 'pantry' },
      { normalizedKey: 'tomato', name: { tn: 'طماطم', fr: 'Tomates', en: 'Tomatoes' }, quantity: 200, unit: 'g', category: 'produce' },
      { normalizedKey: 'onion', name: { tn: 'بصل أحمر', fr: 'Oignon rouge', en: 'Red onion' }, quantity: 1, unit: 'piece', category: 'produce' },
      { normalizedKey: 'cheese', name: { tn: 'جبن أبيض', fr: 'Fromage feta', en: 'Feta cheese' }, quantity: 80, unit: 'g', category: 'dairy' },
      { normalizedKey: 'olive_oil', name: { tn: 'زيت زيتونة', fr: 'Huile d’olive', en: 'Olive oil' }, quantity: 2, unit: 'tbsp', category: 'pantry' },
      { normalizedKey: 'parsley', name: { tn: 'معدنوس', fr: 'Persil', en: 'Parsley' }, quantity: 1, unit: 'pack', category: 'produce' },
    ],
    steps: {
      tn: [
        'قطّع الطماطم والبصل والمعدنوس مكعبات متوسطة.',
        'خلّطهم مع الحمص الطايب والمصفّى.',
        'زيّن بالجبن الأبيض وزيت الزيتونة وعصرة قارس.',
      ],
      fr: [
        'Coupez tomates, oignon et persil en dés.',
        'Mélangez avec les pois chiches égouttés.',
        'Parsemez de feta et assaisonnez d’huile d’olive et citron.',
      ],
      en: [
        'Dice tomatoes, red onion, and chop parsley.',
        'Toss gently with drained cooked chickpeas.',
        'Crumble cheese on top and dress with olive oil and lemon.',
      ],
    },
    tips: {
      tn: ['أحلى وقت تبرد 15 دقيقة في الثلاجة قبل الأكل.'],
      fr: ['Encore meilleure après 15 minutes au frais.'],
      en: ['Chill 15 minutes before serving for crisp freshness.'],
    },
    equipment: {
      tn: ['بول وسكين'],
      fr: ['Saladier et couteau'],
      en: ['Salad bowl and knife'],
    },
    mistakes: {
      tn: ['ما تحطّش الملح بكري برشا باش الطماطم ما تطلّقش ماءها.'],
      fr: ['Salez juste avant de servir.'],
      en: ['Add salt just before serving so tomatoes stay crisp.'],
    },
    nutritionPerServing: { calories: 390, protein: 16, carbs: 36, fat: 20, fiber: 9, isEstimated: true },
  },
];

export const RECIPES: Recipe[] = [...TUNISIAN_RECIPES, ...INTERNATIONAL_RECIPES];

export const INITIAL_DEMO_PANTRY = [
  { id: 'demo_potato', name: 'بطاطا', normalizedKey: 'potato', quantity: 1.5, unit: 'kg' as const, category: 'produce' as const, expirationDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10) },
  { id: 'demo_egg', name: 'بيض', normalizedKey: 'egg', quantity: 8, unit: 'piece' as const, category: 'dairy' as const, expirationDate: new Date(Date.now() + 86400000 * 6).toISOString().slice(0, 10) },
  { id: 'demo_tomato', name: 'طماطم', normalizedKey: 'tomato', quantity: 800, unit: 'g' as const, category: 'produce' as const, expirationDate: new Date(Date.now() + 86400000 * 2).toISOString().slice(0, 10) },
  { id: 'demo_onion', name: 'بصل', normalizedKey: 'onion', quantity: 4, unit: 'piece' as const, category: 'produce' as const },
  { id: 'demo_pepper', name: 'فلفل أخضر', normalizedKey: 'pepper', quantity: 5, unit: 'piece' as const, category: 'produce' as const, expirationDate: new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10) },
  { id: 'demo_olive_oil', name: 'زيت زيتونة', normalizedKey: 'olive_oil', quantity: 500, unit: 'ml' as const, category: 'pantry' as const },
  { id: 'demo_chickpeas', name: 'حمص طايب', normalizedKey: 'chickpeas', quantity: 500, unit: 'g' as const, category: 'pantry' as const },
  { id: 'demo_tuna', name: 'تن', normalizedKey: 'tuna', quantity: 200, unit: 'g' as const, category: 'meat' as const },
  { id: 'demo_garlic', name: 'ثوم', normalizedKey: 'garlic', quantity: 10, unit: 'piece' as const, category: 'produce' as const },
  { id: 'demo_cheese', name: 'جبن مبشور', normalizedKey: 'cheese', quantity: 180, unit: 'g' as const, category: 'dairy' as const, expirationDate: new Date(Date.now() + 86400000 * 4).toISOString().slice(0, 10) },
];

export const INITIAL_DEMO_COMMUNITY = [
  {
    id: 'demo_comm_kamounia',
    authorUid: 'demo_amina',
    authorName: 'أمينة بن سالم',
    title: 'كمونية تونسية بالقلب واللحم',
    description: 'وصفة عائلتنا بالكمون العربي والثوم والفلفل الأخضر، تجي خاثرة وتذوب في الفم.',
    cuisine: 'tunisian',
    category: 'dinner',
    difficulty: 'medium' as const,
    prepMinutes: 15,
    cookMinutes: 45,
    servings: 4,
    ingredients: [
      { name: 'لحم بقري', quantity: 500, unit: 'g' as const },
      { name: 'كمون', quantity: 2, unit: 'tbsp' as const },
      { name: 'ثوم', quantity: 4, unit: 'piece' as const },
      { name: 'طماطم معجونة', quantity: 2, unit: 'tbsp' as const },
    ],
    steps: [
      'قلّي اللحم مع الثوم والطماطم المعجونة وزيت الزيتونة.',
      'مرّق بالماء السخون وخليه يطيب على نار متوسطة.',
      'زيد الكمون في الآخر باش يبقى فايح وما يعطيش مرارة.',
    ],
    likesCount: 24,
    ratingSum: 19,
    ratingCount: 4,
    reportsCount: 0,
    status: 'active' as const,
    createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    isDemo: true,
  },
  {
    id: 'demo_comm_bambalouni',
    authorUid: 'demo_youssef',
    authorName: 'يوسف الطرابلسي',
    title: 'بمبلوني سيدي بوسعيد في الدار',
    description: 'وصفة ساهلة ومقرمشة من برّا وهشيشة من داخل، أحلى لمجة مع كاس تاي بالنعناع.',
    cuisine: 'tunisian',
    category: 'dessert',
    difficulty: 'easy' as const,
    prepMinutes: 20,
    cookMinutes: 15,
    servings: 6,
    ingredients: [
      { name: 'فارينة', quantity: 500, unit: 'g' as const },
      { name: 'ماء دافي', quantity: 320, unit: 'ml' as const },
      { name: 'خميرة خبز', quantity: 1, unit: 'tbsp' as const },
    ],
    steps: [
      'خلّط الفارينة والخميرة والماء الدافي وخليها تخمر ساعة.',
      'شكّل دوائر بيدين مبلولين واقلي في زيت سخون لين تحمّر.',
      'غطّسها في السكر وقدّمها سخونة.',
    ],
    likesCount: 41,
    ratingSum: 25,
    ratingCount: 5,
    reportsCount: 0,
    status: 'active' as const,
    createdAt: new Date(Date.now() - 86400000).toISOString(),
    isDemo: true,
  },
];
