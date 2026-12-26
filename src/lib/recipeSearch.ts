import { Recipe } from '../types';
import { GOVERNORATE_BY_ID } from '../data/tunisiaGovernorates';

/**
 * Normalizes Arabic/Tunisian dialect, French accents, and common transliteration variants
 * so users find recipes regardless of spelling, dialect, or language.
 */
export function normalizeQuery(input: string): string {
  return input
    .toLowerCase()
    .trim()
    // Strip Arabic diacritics & tatweel
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    // Normalize Arabic letters & Tunisian dialect variants
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ة]/g, 'ه')
    .replace(/[ى]/g, 'ي')
    .replace(/[ؤ]/g, 'و')
    .replace(/[ئ]/g, 'ي')
    .replace(/[ڨ]/g, 'ق')
    .replace(/[ڤ]/g, 'ف')
    .replace(/[پ]/g, 'ب')
    // Strip French/Latin diacritics
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    // Replace punctuation with spaces
    .replace(/[^a-z0-9\u0600-\u06ff]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Bidirectional synonym groups covering Tunisian Derja, French, English, and frequent misspellings.
 */
const SYNONYM_GROUPS: string[][] = [
  ['couscous', 'kousksi', 'kosksi', 'seksu', 'كسكسي', 'كسكس', 'كوسكسي'],
  ['lablabi', 'leblabi', 'lablaby', 'لبلابي', 'لبليبي'],
  ['brik', 'brick', 'brika', 'malsouka', 'بريك', 'بريكه', 'ملسوقه'],
  ['ojja', 'ejja', 'oujja', 'عجه'],
  ['kafteji', 'keftaji', 'kaftaji', 'kefteji', 'كفتاجي'],
  ['chakchouka', 'shakshouka', 'shakshuka', 'chakchuka', 'شكشوكه'],
  ['mloukhia', 'molokhia', 'molokhya', 'mloukhiya', 'ملوخيه', 'ملوخيا'],
  ['nwasser', 'nouasser', 'noisser', 'nwaser', 'نواصر'],
  ['makrouna', 'ma9rouna', 'macarona', 'pasta', 'pates', 'spaghetti', 'مقرونه', 'معكرونه', 'سباقيتي'],
  ['marka', 'marqa', 'mraki', 'ragout', 'stew', 'مرقه', 'مراقي'],
  ['chorba', 'shorba', 'soupe', 'soup', 'شربه', 'شوربه'],
  ['fricassee', 'fricassé', 'fricase', 'فريكاسي', 'فريكاسيه'],
  ['mlawi', 'mlewi', 'meloui', 'ملاوي'],
  ['chappati', 'chapati', 'chapaty', 'شباتي'],
  ['makloub', 'maklouba', 'مقلوب'],
  ['tajine', 'tagine', 'طاجين'],
  ['slata', 'salade', 'salad', 'سلاطه', 'سلطه'],
  ['mechouia', 'mechwiya', 'مشويه'],
  ['tastira', 'تسطيره'],
  ['kamounia', 'kamounya', 'كمونيه'],
  ['osbane', 'osban', 'عصبان'],
  ['rouz', 'riz', 'rice', 'روز', 'ارز'],
  ['khobz', 'khobza', 'pain', 'bread', 'خبز', 'خبزه'],
  ['tabouna', 'tabouna', 'طابونه'],
  ['matlou', 'matlou3', 'مطلوع'],
  ['mtabga', 'mtabgga', 'مطبقه'],
  ['droo', 'dro3', 'drôo', 'درع'],
  ['bouza', 'بوزه'],
  ['bsissa', 'bsisa', 'بسيسه'],
  ['assida', 'asida', 'عصيده'],
  ['zgougou', 'zgougou', 'زقوقو'],
  ['makroudh', 'makroud', 'makrout', 'مقروض'],
  ['zlabia', 'zlebia', 'زلابيه'],
  ['kaak', 'ka3k', 'كعك'],
  ['ghraiba', 'ghoriba', 'ghraib', 'غريبه'],
  ['baklawa', 'baklava', 'بقلاوه'],
  ['samsa', 'صمصه', 'سمسه'],
  ['yoyo', 'yo yo', 'يويو'],
  ['bambalouni', 'bambaloni', 'بمبلوني'],
  ['zouza', 'زوزه'],
  ['zrir', 'زرير'],
  ['debla', 'ghrakech', 'دبله', 'قراقش'],
  ['citronnade', 'limonade', 'lemonade', 'سيتروناد', 'ليموناضه'],
  ['rozata', 'rouzata', 'orgeat', 'روزاطه', 'روزاتا'],
  ['the', 'tea', 'atay', 'tay', 'تاي', 'شاي', 'اتاي'],
  ['cafe', 'coffee', 'kahwa', '9ahwa', 'قهوه', 'كابوسان'],
  ['lagmi', 'لاقمي', 'لقمي'],
  ['charmoula', 'chermoula', 'شرموله'],
  ['harissa', 'hrissa', 'هريسه'],
  ['tabil', 'tabel', 'karouia', 'تابل', 'كرويه'],
  ['fish', 'poisson', 'hout', 'حوت', 'سمك'],
  ['sardine', 'sardines', 'سردينه'],
  ['octopus', 'poulpe', 'karnit', 'قرنيط', 'اخطبوط'],
  ['calamari', 'calamar', 'squid', 'كالامار', 'كلمار'],
  ['shrimp', 'crevette', 'crevettes', 'كروفات', 'قمبري'],
  ['chicken', 'poulet', 'djaj', 'دجاج'],
  ['lamb', 'agneau', 'allouch', 'علوش', 'خروف'],
  ['tuna', 'thon', 'تن'],
  ['pizza', 'بيتزا'],
  ['burger', 'hamburger', 'برغر', 'برقر'],
  ['tacos', 'طاكوس', 'تاكوس'],
  ['shawarma', 'chawarma', 'شاورما'],
  ['crepe', 'crepes', 'كريب'],
  ['pancake', 'pancakes', 'بان كيك'],
  ['lasagne', 'lasagna', 'لازانيا'],
  ['tiramisu', 'تيراميسو'],
  ['brownie', 'brownies', 'براونيز'],
  ['cheesecake', 'تشيز كيك'],
  ['hummus', 'houmous', 'حمص'],
  ['falafel', 'فلافل'],
  ['taboule', 'tabbouleh', 'تبوله'],
  ['paella', 'بايلا'],
];

function expandQueryTokens(rawQuery: string): string[] {
  const norm = normalizeQuery(rawQuery);
  if (!norm) return [];
  const baseTokens = norm.split(' ').filter(Boolean);
  const expanded = new Set<string>(baseTokens);

  for (const group of SYNONYM_GROUPS) {
    const normGroup = group.map(normalizeQuery);
    const matchesPhrase = normGroup.some((g) => g.length >= 3 && norm.includes(g));
    const matchesToken = normGroup.some((g) => baseTokens.includes(g));
    if (matchesPhrase || matchesToken) {
      for (const g of normGroup) expanded.add(g);
    }
  }
  return [...expanded];
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[b.length];
}

export interface SearchResult {
  exactMatches: Recipe[];
  similarMatches: Recipe[];
  otherCuisineMatches: Recipe[];
}

export function searchRecipesSmart(
  rawQuery: string,
  primaryPool: Recipe[],
  secondaryPool: Recipe[]
): SearchResult {
  const normQuery = normalizeQuery(rawQuery);
  if (!normQuery) {
    return { exactMatches: primaryPool, similarMatches: [], otherCuisineMatches: [] };
  }

  const expanded = expandQueryTokens(rawQuery);
  const baseTokens = normQuery.split(' ').filter(Boolean);

  function scoreRecipe(r: Recipe): number {
    const titles = Object.values(r.title).map(normalizeQuery);
    const descs = Object.values(r.description).map(normalizeQuery);
    const ingNames = r.ingredients.flatMap((ing) => [
      normalizeQuery(ing.normalizedKey.replace(/_/g, ' ')),
      ...Object.values(ing.name).map(normalizeQuery),
    ]);
    const govNames = (r.governorateIds || []).flatMap((gid) => {
      const g = GOVERNORATE_BY_ID[gid];
      return g ? [gid, ...Object.values(g.name).map(normalizeQuery)] : [gid];
    });
    const sourceText = normalizeQuery(r.source || '');

    let score = 0;

    // 1. Exact/substring title hit
    if (titles.some((t) => t === normQuery)) score += 100;
    else if (titles.some((t) => t.includes(normQuery))) score += 60;

    // 2. Synonym phrase hit in title
    for (const syn of expanded) {
      if (syn.length < 2) continue;
      if (titles.some((t) => t.includes(syn))) score += syn.length >= 4 ? 32 : 18;
      if (ingNames.some((i) => i.includes(syn))) score += 14;
      if (descs.some((d) => d.includes(syn))) score += 8;
      if (govNames.some((g) => g.includes(syn))) score += 12;
      if (sourceText.includes(syn)) score += 10;
    }

    // 3. Fuzzy typo tolerance against title words
    if (score === 0) {
      const titleWords = titles.flatMap((t) => t.split(' ')).filter((w) => w.length >= 3);
      for (const qTok of baseTokens) {
        if (qTok.length < 3) continue;
        const maxDist = qTok.length >= 6 ? 2 : 1;
        if (titleWords.some((tw) => levenshtein(qTok, tw) <= maxDist)) {
          score += 10;
        }
      }
    }

    return score;
  }

  const scoredPrimary = primaryPool
    .map((r) => ({ r, score: scoreRecipe(r) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const exactMatches = scoredPrimary.filter((x) => x.score >= 18).map((x) => x.r);
  const similarPrimary = scoredPrimary.filter((x) => x.score < 18).map((x) => x.r);

  const otherCuisineMatches = secondaryPool
    .map((r) => ({ r, score: scoreRecipe(r) }))
    .filter((x) => x.score >= 18)
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r);

  // If zero exact hits anywhere, suggest closest category / fuzzy alternatives so search never dead-ends
  let similarMatches = similarPrimary;
  if (exactMatches.length === 0 && similarMatches.length === 0) {
    const allPool = [...primaryPool, ...secondaryPool];
    similarMatches = allPool
      .map((r) => {
        const cats = r.categories.join(' ');
        const hits = expanded.filter((t) => t.length >= 3 && (cats.includes(t) || normalizeQuery(r.visualTheme).includes(t))).length;
        return { r, score: hits + (r.isFeatured ? 1 : 0) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((x) => x.r);
  }

  return { exactMatches, similarMatches, otherCuisineMatches };
}
