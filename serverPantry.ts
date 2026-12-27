/**
 * Authenticated Server-Side Pantry Service for DARNA CHEF (Haya).
 *
 * Security & Architecture:
 * - Zero service account keys or IAM credentials required.
 * - Executes real Firestore REST API calls against the existing project
 *   (`shining-rhino-nc43l`) and database (`ai-studio-8caa023d-82d2-46be-aded-a0a74d3f4aa2`),
 *   forwarding the caller's verified Firebase Auth ID token (`Authorization: Bearer <token>`).
 * - Both our server-side `verifyFirebaseIdToken()` AND Firestore's own
 *   security rules enforce `request.auth.uid == userId` on every operation.
 * - Uses the exact existing collections and schema:
 *   - `userProfiles/{uid}/pantryItems/{itemId}`
 *   - `userProfiles/{uid}/pantryTransactions/{txId}`
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type ValidUnit = 'g' | 'kg' | 'ml' | 'l' | 'piece' | 'pack' | 'tbsp' | 'tsp' | 'cup';
export type ValidCategory = 'produce' | 'meat' | 'dairy' | 'pantry' | 'spices' | 'bakery' | 'beverages';
export type PantryTxType = 'purchase' | 'cook_deduct' | 'manual_add' | 'manual_deduct' | 'correction';

export interface ServerPantryItem {
  id: string;
  ownerId: string;
  name: string;
  normalizedKey: string;
  quantity: number;
  unit: ValidUnit;
  category: ValidCategory;
  expirationDate?: string;
}

export interface RecipeSummaryForMatch {
  id: string;
  title: string;
  cuisine: string;
  servings: number;
  ingredients: Array<{
    normalizedKey: string;
    name: string;
    quantity: number;
    unit: ValidUnit;
  }>;
}

export interface PantryReceipt {
  action: 'read' | 'search' | 'check' | 'add' | 'update' | 'consume' | 'return' | 'remove' | 'suggest_recipes';
  ok: boolean;
  summary: string;
  itemName?: string;
  delta?: number;
  unit?: ValidUnit;
}

const VALID_UNITS = new Set<string>(['g', 'kg', 'ml', 'l', 'piece', 'pack', 'tbsp', 'tsp', 'cup']);
const VALID_CATEGORIES = new Set<string>(['produce', 'meat', 'dairy', 'pantry', 'spices', 'bakery', 'beverages']);

let cachedFbConfig: { projectId: string; databaseId: string } | null = null;

export function getFirestoreConfig(): { projectId: string; databaseId: string } {
  if (cachedFbConfig) return cachedFbConfig;
  let projectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
  let databaseId = (process.env.FIRESTORE_DATABASE_ID || '').trim();
  try {
    const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8'));
    if (!projectId && typeof raw?.projectId === 'string') projectId = raw.projectId;
    if (!databaseId && typeof raw?.firestoreDatabaseId === 'string') databaseId = raw.firestoreDatabaseId;
  } catch {
    // ignore missing config
  }
  cachedFbConfig = {
    projectId: projectId || 'shining-rhino-nc43l',
    databaseId: databaseId || '(default)',
  };
  return cachedFbConfig;
}

function getDocsBaseUrl(): string {
  const { projectId, databaseId } = getFirestoreConfig();
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;
}

function getDbRootPath(): string {
  const { projectId, databaseId } = getFirestoreConfig();
  return `projects/${projectId}/databases/${databaseId}/documents`;
}

// ---------------------------------------------------------------------------
// Cross-language Tunisian Derja / MSA / French / English synonym map
// ---------------------------------------------------------------------------
const SYNONYM_DEFS: Array<{ key: string; category: ValidCategory; aliases: string[] }> = [
  { key: 'potato', category: 'produce', aliases: ['potato', 'potatoes', 'batata', 'pomme de terre', 'pommes de terre', 'pdt', 'بطاطا', 'بطاطس'] },
  { key: 'tomato', category: 'produce', aliases: ['tomato', 'tomatoes', 'tomate', 'tomates', 'tmatem', 'طماطم', 'طماطم طازجة', 'طماطم كرزية'] },
  { key: 'tomato_paste', category: 'pantry', aliases: ['tomato paste', 'concentre de tomate', 'double concentre', 'طماطم معجونة', 'معجون طماطم', 'حكة طماطم'] },
  { key: 'onion', category: 'produce', aliases: ['onion', 'onions', 'oignon', 'oignons', 'oignon rouge', 'bsal', 'بصل', 'بصلة', 'بصل أحمر', 'بصل أخضر'] },
  { key: 'garlic', category: 'produce', aliases: ['garlic', 'ail', 'thoum', 'ثوم', 'سنة ثوم', 'فص ثوم'] },
  { key: 'egg', category: 'dairy', aliases: ['egg', 'eggs', 'oeuf', 'oeufs', 'œuf', 'œufs', 'aadhem', '3dham', 'بيض', 'بيضة', 'عظم', 'عظمة', 'بيضات'] },
  { key: 'flour', category: 'pantry', aliases: ['flour', 'farine', 'farina', 'farena', 'فارينة', 'فرينة', 'دقيق', 'طحين'] },
  { key: 'olive_oil', category: 'pantry', aliases: ['olive oil', 'huile d olive', 'huile dolive', 'zit zitouna', 'زيت زيتونة', 'زيت زيتون'] },
  { key: 'vegetable_oil', category: 'pantry', aliases: ['cooking oil', 'vegetable oil', 'huile vegetale', 'huile de cuisson', 'huile tournesol', 'huile', 'زيت', 'زيت طبخ', 'زيت نباتي', 'زيت قلى', 'زيت قلي'] },
  { key: 'milk', category: 'dairy', aliases: ['milk', 'lait', 'hlib', 'حليب', 'لبن طازج', 'باكو حليب', 'حليب كامل'] },
  { key: 'sugar', category: 'pantry', aliases: ['sugar', 'sucre', 'sokkor', 'سكر', 'سكّر'] },
  { key: 'salt', category: 'spices', aliases: ['salt', 'sel', 'melh', 'ملح'] },
  { key: 'pepper', category: 'produce', aliases: ['bell pepper', 'green pepper', 'pepper', 'poivron', 'poivrons', 'poivron vert', 'felfel', 'فلفل', 'فلفل أخضر', 'فلفل حلو', 'فلفل أحمر'] },
  { key: 'black_pepper', category: 'spices', aliases: ['black pepper', 'poivre', 'poivre noir', 'felfel akhal', 'فلفل أكحل', 'فلفل أسود'] },
  { key: 'paprika', category: 'spices', aliases: ['paprika', 'felfel zina', 'فلفل زينة', 'فلفل عكري'] },
  { key: 'harissa', category: 'pantry', aliases: ['harissa', 'hrissa', 'هريسة', 'هريسة عربي', 'هريسة تونسية'] },
  { key: 'chickpeas', category: 'pantry', aliases: ['chickpea', 'chickpeas', 'pois chiche', 'pois chiches', 'hommos', 'حمص', 'حمص طايب'] },
  { key: 'tuna', category: 'meat', aliases: ['tuna', 'thon', 'ton', 'تن', 'تونة', 'حكة تن'] },
  { key: 'cheese', category: 'dairy', aliases: ['cheese', 'fromage', 'fromage rape', 'gruyere', 'feta', 'jben', 'جبن', 'جبن مبشور', 'جبن أبيض'] },
  { key: 'butter', category: 'dairy', aliases: ['butter', 'beurre', 'zebda', 'زبدة'] },
  { key: 'yogurt', category: 'dairy', aliases: ['yogurt', 'yoghurt', 'yaourt', 'yaourt nature', 'ياغورت', 'ياغورت طبيعي', 'زبادي'] },
  { key: 'chicken', category: 'meat', aliases: ['chicken', 'poulet', 'blanc de poulet', 'escalope', 'djej', 'دجاج', 'صدر دجاج', 'اسكالوب'] },
  { key: 'beef', category: 'meat', aliases: ['beef', 'boeuf', 'bœuf', 'bagri', 'لحم بقري', 'بقري', 'لحم'] },
  { key: 'lamb', category: 'meat', aliases: ['lamb', 'agneau', 'allouch', 'علوش', 'لحم علوش', 'خروف'] },
  { key: 'couscous', category: 'pantry', aliases: ['couscous', 'kosksi', 'كسكسي', 'كسكس'] },
  { key: 'semolina', category: 'pantry', aliases: ['semolina', 'semoule', 'smid', 'سميد'] },
  { key: 'pasta', category: 'pantry', aliases: ['pasta', 'pates', 'makrouna', 'spaghetti', 'مقرونة', 'معكرونة'] },
  { key: 'rice', category: 'pantry', aliases: ['rice', 'riz', 'roz', 'روز', 'أرز'] },
  { key: 'carrot', category: 'produce', aliases: ['carrot', 'carrots', 'carotte', 'carottes', 'sfinariya', 'سفنارية', 'جزر'] },
  { key: 'zucchini', category: 'produce', aliases: ['zucchini', 'courgette', 'courgettes', 'قرع أخضر', 'قرع', 'كوسة'] },
  { key: 'parsley', category: 'produce', aliases: ['parsley', 'persil', 'maadnous', 'معدنوس', 'بقدونس'] },
  { key: 'lemon', category: 'produce', aliases: ['lemon', 'lemons', 'citron', 'citrons', 'kares', 'قارس', 'قارص', 'ليمون'] },
  { key: 'bread', category: 'bakery', aliases: ['bread', 'pain', 'baguette', 'khobz', 'خبز'] },
  { key: 'yeast', category: 'pantry', aliases: ['yeast', 'levure', 'levure boulangere', 'khmira', 'خميرة', 'خميرة خبز'] },
  { key: 'baking_powder', category: 'pantry', aliases: ['baking powder', 'levure chimique', 'خميرة قاطو', 'خميرة حلوى', 'بيكنج باودر'] },
  { key: 'dates', category: 'produce', aliases: ['date', 'dates', 'datte', 'dattes', 'tmar', 'تمر', 'دقلة'] },
  { key: 'almonds', category: 'pantry', aliases: ['almond', 'almonds', 'amande', 'amandes', 'louz', 'لوز'] },
  { key: 'red_lentils', category: 'pantry', aliases: ['red lentils', 'lentilles corail', 'عدس أحمر'] },
  { key: 'lentils', category: 'pantry', aliases: ['lentils', 'lentilles', 'عدس'] },
  { key: 'cumin', category: 'spices', aliases: ['cumin', 'kamoun', 'كمون', 'كمّون'] },
  { key: 'turmeric', category: 'spices', aliases: ['turmeric', 'curcuma', 'korkom', 'كركم'] },
  { key: 'coriander', category: 'spices', aliases: ['coriander', 'coriandre', 'tabel', 'تابل', 'تبل', 'كزبر'] },
  { key: 'cinnamon', category: 'spices', aliases: ['cinnamon', 'cannelle', 'قرفة'] },
  { key: 'water', category: 'beverages', aliases: ['water', 'eau', 'maa', 'ماء', 'ماء دافي'] },
];

function cleanText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670]/g, '')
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

const ALIAS_MAP = new Map<string, { key: string; category: ValidCategory }>();
for (const def of SYNONYM_DEFS) {
  ALIAS_MAP.set(cleanText(def.key), { key: def.key, category: def.category });
  for (const a of def.aliases) {
    const c = cleanText(a);
    ALIAS_MAP.set(c, { key: def.key, category: def.category });
    ALIAS_MAP.set(stripArabicArticle(c), { key: def.key, category: def.category });
  }
}

export function resolveCanonicalKey(raw: string): string {
  const c = cleanText(raw);
  if (!c) return 'item';
  const hit = ALIAS_MAP.get(c) || ALIAS_MAP.get(stripArabicArticle(c));
  if (hit) return hit.key;
  return (
    raw
      .trim()
      .toLowerCase()
      .replace(/[\u064B-\u0652]/g, '')
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'item'
  );
}

function inferCategory(raw: string, provided?: unknown): ValidCategory {
  if (typeof provided === 'string' && VALID_CATEGORIES.has(provided)) {
    return provided as ValidCategory;
  }
  const c = cleanText(raw);
  const hit = ALIAS_MAP.get(c) || ALIAS_MAP.get(stripArabicArticle(c));
  return hit?.category || 'pantry';
}

export function normalizeUnit(raw: unknown): ValidUnit {
  const s = cleanText(String(raw || ''));
  if (['kg', 'kilo', 'kilos', 'kilogram', 'kilograms', 'كغ', 'كيلو'].includes(s)) return 'kg';
  if (['g', 'gr', 'gram', 'grams', 'gramme', 'grammes', 'غ', 'غرام'].includes(s)) return 'g';
  if (['l', 'liter', 'liters', 'litre', 'litres', 'لتر', 'لترات', 'ل'].includes(s)) return 'l';
  if (['ml', 'milliliter', 'milliliters', 'millilitre', 'مل'].includes(s)) return 'ml';
  if (['tbsp', 'cas', 'c a s', 'tablespoon', 'tablespoons', 'مغرفه كبيره', 'مغارف كبار', 'مغرفه', 'ملعقه كبيره', 'ملعقه'].includes(s)) return 'tbsp';
  if (['tsp', 'cac', 'c a c', 'teaspoon', 'teaspoons', 'مغرفه صغيره', 'مغارف صغار', 'ملعقه صغيره'].includes(s)) return 'tsp';
  if (['cup', 'cups', 'tasse', 'verre', 'كاس', 'كوب'].includes(s)) return 'cup';
  if (['pack', 'packs', 'paquet', 'paquets', 'carton', 'cartons', 'box', 'boite', 'can', 'tin', 'حكه', 'باكو', 'علبه'].includes(s)) return 'pack';
  if (VALID_UNITS.has(s)) return s as ValidUnit;
  return 'piece';
}

export function toBaseUnit(quantity: number, unit: ValidUnit): { qty: number; group: 'mass' | 'vol' | 'count' } {
  switch (unit) {
    case 'kg':
      return { qty: quantity * 1000, group: 'mass' };
    case 'g':
      return { qty: quantity, group: 'mass' };
    case 'l':
      return { qty: quantity * 1000, group: 'vol' };
    case 'ml':
      return { qty: quantity, group: 'vol' };
    case 'cup':
      return { qty: quantity * 240, group: 'vol' };
    case 'tbsp':
      return { qty: quantity * 15, group: 'vol' };
    case 'tsp':
      return { qty: quantity * 5, group: 'vol' };
    default:
      return { qty: quantity, group: 'count' };
  }
}

export function roundNice(n: number): number {
  if (!Number.isFinite(n)) return 0;
  if (n >= 100) return Math.round(n);
  if (n >= 10) return Math.round(n * 10) / 10;
  return Math.round(n * 100) / 100;
}

export function formatReadable(
  baseQty: number,
  group: 'mass' | 'vol' | 'count',
  preferredUnit: ValidUnit
): { quantity: number; unit: ValidUnit } {
  if (group === 'mass') {
    return baseQty >= 1000
      ? { quantity: roundNice(baseQty / 1000), unit: 'kg' }
      : { quantity: roundNice(baseQty), unit: 'g' };
  }
  if (group === 'vol') {
    if (preferredUnit === 'tbsp' || preferredUnit === 'tsp' || preferredUnit === 'cup') {
      const unitFactor = preferredUnit === 'cup' ? 240 : preferredUnit === 'tbsp' ? 15 : 5;
      if (baseQty < 1000) return { quantity: roundNice(baseQty / unitFactor), unit: preferredUnit };
    }
    return baseQty >= 1000
      ? { quantity: roundNice(baseQty / 1000), unit: 'l' }
      : { quantity: roundNice(baseQty), unit: 'ml' };
  }
  return { quantity: roundNice(baseQty), unit: preferredUnit };
}

function safeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `id_${Date.now().toString(36)}`;
}

// ---------------------------------------------------------------------------
// Firestore REST API helpers (strictly scoped by caller's verified ID token)
// ---------------------------------------------------------------------------
type FsValue = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
};

function readStr(fields: Record<string, FsValue> | undefined, k: string): string {
  return typeof fields?.[k]?.stringValue === 'string' ? (fields[k].stringValue as string) : '';
}

function readNum(fields: Record<string, FsValue> | undefined, k: string): number {
  const f = fields?.[k];
  if (!f) return 0;
  if (typeof f.doubleValue === 'number') return f.doubleValue;
  if (typeof f.integerValue === 'string') return Number(f.integerValue) || 0;
  return 0;
}

function toFsNum(n: number): FsValue {
  if (Number.isInteger(n)) return { integerValue: String(n) };
  return { doubleValue: Number(n) };
}

function parsePantryDoc(docName: string, fields: Record<string, FsValue> | undefined): ServerPantryItem {
  const id = docName.split('/').pop() || '';
  const unitRaw = readStr(fields, 'unit');
  const catRaw = readStr(fields, 'category');
  return {
    id,
    ownerId: readStr(fields, 'ownerId'),
    name: readStr(fields, 'name'),
    normalizedKey: readStr(fields, 'normalizedKey') || resolveCanonicalKey(readStr(fields, 'name')),
    quantity: Math.max(0, readNum(fields, 'quantity')),
    unit: (VALID_UNITS.has(unitRaw) ? unitRaw : 'piece') as ValidUnit,
    category: (VALID_CATEGORIES.has(catRaw) ? catRaw : 'pantry') as ValidCategory,
    ...(readStr(fields, 'expirationDate') ? { expirationDate: readStr(fields, 'expirationDate') } : {}),
  };
}

export async function readPantryFromFirestore(
  uid: string,
  idToken: string
): Promise<ServerPantryItem[]> {
  const url = `${getDocsBaseUrl()}/userProfiles/${encodeURIComponent(uid)}:runQuery`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'pantryItems' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'ownerId' },
            op: 'EQUAL',
            value: { stringValue: uid },
          },
        },
        limit: 150,
      },
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore read failed (${resp.status}): ${errText.slice(0, 180)}`);
  }

  const rows = (await resp.json()) as Array<{ document?: { name: string; fields?: Record<string, FsValue> } }>;
  const items: ServerPantryItem[] = [];
  for (const row of rows) {
    if (row?.document?.name) {
      items.push(parsePantryDoc(row.document.name, row.document.fields));
    }
  }
  return items;
}

async function commitWrites(
  idToken: string,
  writes: Array<Record<string, unknown>>
): Promise<void> {
  const url = `${getDocsBaseUrl()}:commit`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    throw new Error(`Firestore write failed (${resp.status}): ${errText.slice(0, 220)}`);
  }
}

function buildPantryItemWrite(uid: string, item: ServerPantryItem, isUpdate: boolean): Record<string, unknown> {
  const docId = safeDocId(item.id);
  const fullPath = `${getDbRootPath()}/userProfiles/${uid}/pantryItems/${docId}`;
  const fields: Record<string, FsValue> = {
    ownerId: { stringValue: uid },
    name: { stringValue: item.name.trim().slice(0, 80) },
    normalizedKey: { stringValue: item.normalizedKey.trim().slice(0, 80) },
    quantity: toFsNum(Math.min(100000, Math.max(0, roundNice(item.quantity)))),
    unit: { stringValue: item.unit },
    category: { stringValue: item.category },
  };
  if (item.expirationDate && item.expirationDate.trim()) {
    fields.expirationDate = { stringValue: item.expirationDate.trim().slice(0, 20) };
  }

  return {
    update: { name: fullPath, fields },
    updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
    currentDocument: { exists: isUpdate },
  };
}

function buildTransactionWrite(
  uid: string,
  tx: { itemName: string; type: PantryTxType; delta: number; unit: ValidUnit; note?: string }
): Record<string, unknown> {
  const txId = safeDocId(`tx_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`);
  const fullPath = `${getDbRootPath()}/userProfiles/${uid}/pantryTransactions/${txId}`;
  const clampedDelta = Math.max(-100000, Math.min(100000, roundNice(tx.delta)));
  const fields: Record<string, FsValue> = {
    ownerId: { stringValue: uid },
    itemName: { stringValue: tx.itemName.trim().slice(0, 80) || 'Item' },
    type: { stringValue: tx.type },
    delta: toFsNum(clampedDelta),
    unit: { stringValue: tx.unit },
  };
  if (tx.note && tx.note.trim()) {
    fields.note = { stringValue: tx.note.trim().slice(0, 200) };
  }
  return {
    update: { name: fullPath, fields },
    updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
    currentDocument: { exists: false },
  };
}

function findMatchingItem(items: ServerPantryItem[], queryNameOrId: string): ServerPantryItem | null {
  const raw = queryNameOrId.trim();
  if (!raw) return null;

  // 1. Exact ID match
  const byId = items.find((i) => i.id === raw);
  if (byId) return byId;

  // 2. Canonical synonym key match (cross-language TN/AR/FR/EN)
  const targetKey = resolveCanonicalKey(raw);
  const byKey = items.find(
    (i) => i.normalizedKey === targetKey || resolveCanonicalKey(i.name) === targetKey
  );
  if (byKey) return byKey;

  // 3. Exact normalized label match
  const cleanedRaw = stripArabicArticle(cleanText(raw));
  const byExact = items.find((i) => stripArabicArticle(cleanText(i.name)) === cleanedRaw);
  if (byExact) return byExact;

  // 4. Special oil alias fallback: if user says generic "زيت" / "huile" / "oil", match vegetable_oil or olive_oil if only one exists
  if (targetKey === 'vegetable_oil') {
    const oils = items.filter((i) => {
      const k = resolveCanonicalKey(i.name);
      return k === 'vegetable_oil' || k === 'olive_oil';
    });
    if (oils.length === 1) return oils[0];
  }

  // 5. Partial substring match (avoid matching single-char noise)
  if (cleanedRaw.length >= 3) {
    const byPartial = items.find((i) => {
      const cn = stripArabicArticle(cleanText(i.name));
      return cn.includes(cleanedRaw) || cleanedRaw.includes(cn);
    });
    if (byPartial) return byPartial;
  }

  return null;
}

export async function executePantryTool(
  uid: string,
  idToken: string,
  toolName: string,
  args: Record<string, unknown>,
  options?: { recipeCatalog?: RecipeSummaryForMatch[]; householdSize?: number }
): Promise<{ result: Record<string, unknown>; pantry?: ServerPantryItem[]; receipt?: PantryReceipt }> {
  // Always read latest real state from Firestore first (single source of truth)
  const current = await readPantryFromFirestore(uid, idToken);

  if (toolName === 'getPantry') {
    const available = current.filter((i) => i.quantity > 0);
    const outOfStock = current.filter((i) => i.quantity <= 0);
    return {
      result: {
        ok: true,
        source: 'firestore',
        totalCount: current.length,
        available: available.map((i) => ({
          id: i.id,
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          category: i.category,
          expirationDate: i.expirationDate || null,
        })),
        outOfStock: outOfStock.map((i) => ({ id: i.id, name: i.name, unit: i.unit })),
      },
      pantry: current,
      receipt: { action: 'read', ok: true, summary: `${available.length} available` },
    };
  }

  if (toolName === 'searchPantry') {
    const q = String(args.query || args.name || '').trim();
    const targetKey = resolveCanonicalKey(q);
    const cq = stripArabicArticle(cleanText(q));
    const matches = current.filter((i) => {
      if (i.normalizedKey === targetKey || resolveCanonicalKey(i.name) === targetKey) return true;
      const cn = stripArabicArticle(cleanText(i.name));
      return cq.length >= 2 && (cn.includes(cq) || cq.includes(cn));
    });
    return {
      result: {
        ok: true,
        source: 'firestore',
        query: q,
        foundCount: matches.length,
        matches: matches.map((i) => ({
          id: i.id,
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          category: i.category,
          inStock: i.quantity > 0,
        })),
      },
      receipt: { action: 'search', ok: true, summary: `${matches.length} found for "${q}"` },
    };
  }

  if (toolName === 'checkPantryIngredient') {
    const name = String(args.name || args.ingredient || '').trim();
    const matched = findMatchingItem(current, name);
    if (!matched) {
      return {
        result: {
          ok: true,
          found: false,
          inStock: false,
          ingredient: name,
          availableQty: 0,
        },
        receipt: { action: 'check', ok: true, summary: `"${name}" not in pantry` },
      };
    }
    const requiredQty = args.requiredQuantity !== undefined ? Number(args.requiredQuantity) : NaN;
    const requiredUnit = normalizeUnit(args.requiredUnit || matched.unit);
    let hasEnough: boolean | null = null;
    let shortfall = 0;
    if (Number.isFinite(requiredQty) && requiredQty > 0) {
      const mBase = toBaseUnit(matched.quantity, matched.unit);
      const rBase = toBaseUnit(requiredQty, requiredUnit);
      if (mBase.group === rBase.group) {
        hasEnough = mBase.qty >= rBase.qty * 0.98;
        if (!hasEnough) {
          shortfall = formatReadable(rBase.qty - mBase.qty, mBase.group, requiredUnit).quantity;
        }
      }
    }
    return {
      result: {
        ok: true,
        found: true,
        inStock: matched.quantity > 0,
        item: {
          id: matched.id,
          name: matched.name,
          quantity: matched.quantity,
          unit: matched.unit,
          expirationDate: matched.expirationDate || null,
        },
        hasEnough,
        shortfall: hasEnough === false ? `${shortfall} ${requiredUnit}` : null,
      },
      receipt: { action: 'check', ok: true, itemName: matched.name, summary: `${matched.name}: ${matched.quantity} ${matched.unit}` },
    };
  }

  if (toolName === 'addPantryItem') {
    const name = String(args.name || '').trim();
    const qty = Number(args.quantity);
    if (!name) {
      return { result: { ok: false, error: 'MISSING_NAME', message: 'Ingredient name is required.' } };
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        result: {
          ok: false,
          error: 'MISSING_QUANTITY',
          message: 'Quantity is missing or unclear. Ask the user how much to add before saving.',
        },
      };
    }
    const unit = normalizeUnit(args.unit);
    const category = inferCategory(name, args.category);
    const expirationDate = typeof args.expirationDate === 'string' ? args.expirationDate.trim().slice(0, 20) : undefined;
    const txType: PantryTxType = args.source === 'purchase' ? 'purchase' : 'manual_add';
    const canonicalKey = resolveCanonicalKey(name);

    const existing = findMatchingItem(current, name);
    if (existing) {
      const exBase = toBaseUnit(existing.quantity, existing.unit);
      const addBase = toBaseUnit(qty, unit);
      if (exBase.group === addBase.group) {
        const formatted = formatReadable(exBase.qty + addBase.qty, exBase.group, existing.unit);
        const updated: ServerPantryItem = {
          ...existing,
          quantity: formatted.quantity,
          unit: formatted.unit,
          expirationDate: expirationDate || existing.expirationDate,
        };
        await commitWrites(idToken, [
          buildPantryItemWrite(uid, updated, true),
          buildTransactionWrite(uid, {
            itemName: existing.name,
            type: txType,
            delta: qty,
            unit,
            note: 'Added via Haya',
          }),
        ]);
        const nextPantry = await readPantryFromFirestore(uid, idToken);
        return {
          result: {
            ok: true,
            savedToFirestore: true,
            operation: 'merged_existing',
            item: updated,
            addedQuantity: qty,
            addedUnit: unit,
          },
          pantry: nextPantry,
          receipt: {
            action: 'add',
            ok: true,
            itemName: existing.name,
            delta: qty,
            unit,
            summary: `+${qty} ${unit} ${existing.name} → ${updated.quantity} ${updated.unit}`,
          },
        };
      }
    }

    const newItem: ServerPantryItem = {
      id: safeDocId(`pn_${canonicalKey.slice(0, 20)}_${Date.now().toString(36)}`),
      ownerId: uid,
      name: name.slice(0, 80),
      normalizedKey: canonicalKey.slice(0, 80),
      quantity: roundNice(qty),
      unit,
      category,
      ...(expirationDate ? { expirationDate } : {}),
    };
    await commitWrites(idToken, [
      buildPantryItemWrite(uid, newItem, false),
      buildTransactionWrite(uid, {
        itemName: newItem.name,
        type: txType,
        delta: newItem.quantity,
        unit: newItem.unit,
        note: 'Added via Haya',
      }),
    ]);
    const nextPantry = await readPantryFromFirestore(uid, idToken);
    return {
      result: {
        ok: true,
        savedToFirestore: true,
        operation: 'created_new',
        item: newItem,
      },
      pantry: nextPantry,
      receipt: {
        action: 'add',
        ok: true,
        itemName: newItem.name,
        delta: newItem.quantity,
        unit: newItem.unit,
        summary: `+${newItem.quantity} ${newItem.unit} ${newItem.name}`,
      },
    };
  }

  if (toolName === 'consumePantryItem') {
    const query = String(args.name || args.itemId || '').trim();
    const qty = Number(args.quantity);
    if (!query) {
      return { result: { ok: false, error: 'MISSING_NAME', message: 'Ingredient name is required.' } };
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        result: {
          ok: false,
          error: 'MISSING_QUANTITY',
          message: 'Quantity used is missing or unclear. Ask the user how much they used before deducting.',
        },
      };
    }

    const matched = findMatchingItem(current, query);
    if (!matched) {
      return {
        result: {
          ok: false,
          status: 'not_found',
          ingredient: query,
          message: `Ingredient "${query}" was not found in the user's pantry.`,
        },
      };
    }

    const unit = normalizeUnit(args.unit || matched.unit);
    const exBase = toBaseUnit(matched.quantity, matched.unit);
    const reqBase = toBaseUnit(qty, unit);
    if (exBase.group !== reqBase.group) {
      return {
        result: {
          ok: false,
          status: 'unit_mismatch',
          item: matched,
          requested: `${qty} ${unit}`,
          message: `Cannot convert ${unit} to ${matched.unit} automatically. Ask the user to confirm in ${matched.unit}.`,
        },
      };
    }

    if (reqBase.qty > exBase.qty + 1e-6) {
      return {
        result: {
          ok: false,
          status: 'insufficient_stock',
          item: matched,
          availableQty: matched.quantity,
          availableUnit: matched.unit,
          requestedQty: qty,
          requestedUnit: unit,
          message: `Insufficient stock: only ${matched.quantity} ${matched.unit} of ${matched.name} is available, cannot silently deduct ${qty} ${unit}. Ask the user for confirmation.`,
        },
      };
    }

    const remainingBase = Math.max(0, exBase.qty - reqBase.qty);
    const formatted = formatReadable(remainingBase, exBase.group, matched.unit);
    const updated: ServerPantryItem = {
      ...matched,
      quantity: formatted.quantity,
      unit: formatted.unit,
    };
    await commitWrites(idToken, [
      buildPantryItemWrite(uid, updated, true),
      buildTransactionWrite(uid, {
        itemName: matched.name,
        type: args.duringCooking ? 'cook_deduct' : 'manual_deduct',
        delta: -qty,
        unit,
        note: typeof args.note === 'string' ? args.note : 'Used via Haya',
      }),
    ]);
    const nextPantry = await readPantryFromFirestore(uid, idToken);
    return {
      result: {
        ok: true,
        savedToFirestore: true,
        deductedQty: qty,
        deductedUnit: unit,
        item: updated,
        outOfStockNow: updated.quantity === 0,
      },
      pantry: nextPantry,
      receipt: {
        action: 'consume',
        ok: true,
        itemName: matched.name,
        delta: -qty,
        unit,
        summary: `-${qty} ${unit} ${matched.name} → ${updated.quantity} ${updated.unit}`,
      },
    };
  }

  if (toolName === 'returnPantryItem') {
    const query = String(args.name || args.itemId || '').trim();
    const qty = Number(args.quantity);
    if (!query || !Number.isFinite(qty) || qty <= 0) {
      return {
        result: {
          ok: false,
          error: 'MISSING_DETAILS',
          message: 'Ingredient name and positive leftover quantity are required.',
        },
      };
    }
    const unit = normalizeUnit(args.unit);
    const existing = findMatchingItem(current, query);
    if (existing) {
      const exBase = toBaseUnit(existing.quantity, existing.unit);
      const retBase = toBaseUnit(qty, unit);
      if (exBase.group === retBase.group) {
        const formatted = formatReadable(exBase.qty + retBase.qty, exBase.group, existing.unit);
        const updated: ServerPantryItem = { ...existing, quantity: formatted.quantity, unit: formatted.unit };
        await commitWrites(idToken, [
          buildPantryItemWrite(uid, updated, true),
          buildTransactionWrite(uid, {
            itemName: existing.name,
            type: 'correction',
            delta: qty,
            unit,
            note: 'Returned leftover via Haya',
          }),
        ]);
        const nextPantry = await readPantryFromFirestore(uid, idToken);
        return {
          result: {
            ok: true,
            savedToFirestore: true,
            returnedQty: qty,
            returnedUnit: unit,
            item: updated,
          },
          pantry: nextPantry,
          receipt: {
            action: 'return',
            ok: true,
            itemName: existing.name,
            delta: qty,
            unit,
            summary: `+${qty} ${unit} ${existing.name} → ${updated.quantity} ${updated.unit}`,
          },
        };
      }
    }

    const canonicalKey = resolveCanonicalKey(query);
    const recreated: ServerPantryItem = {
      id: safeDocId(`pn_${canonicalKey.slice(0, 20)}_${Date.now().toString(36)}`),
      ownerId: uid,
      name: query.slice(0, 80),
      normalizedKey: canonicalKey.slice(0, 80),
      quantity: roundNice(qty),
      unit,
      category: inferCategory(query),
    };
    await commitWrites(idToken, [
      buildPantryItemWrite(uid, recreated, false),
      buildTransactionWrite(uid, {
        itemName: recreated.name,
        type: 'correction',
        delta: recreated.quantity,
        unit: recreated.unit,
        note: 'Returned leftover via Haya',
      }),
    ]);
    const nextPantry = await readPantryFromFirestore(uid, idToken);
    return {
      result: { ok: true, savedToFirestore: true, returnedQty: qty, returnedUnit: unit, item: recreated },
      pantry: nextPantry,
      receipt: {
        action: 'return',
        ok: true,
        itemName: recreated.name,
        delta: qty,
        unit,
        summary: `+${qty} ${unit} ${recreated.name}`,
      },
    };
  }

  if (toolName === 'updatePantryItem') {
    const query = String(args.name || args.itemId || '').trim();
    const newQty = Number(args.quantity);
    if (!query || !Number.isFinite(newQty) || newQty < 0) {
      return {
        result: { ok: false, error: 'INVALID_UPDATE', message: 'Ingredient name and valid non-negative quantity required.' },
      };
    }
    const existing = findMatchingItem(current, query);
    if (!existing) {
      return { result: { ok: false, status: 'not_found', ingredient: query } };
    }
    const nextUnit = args.unit ? normalizeUnit(args.unit) : existing.unit;
    const nextExp = typeof args.expirationDate === 'string' ? args.expirationDate.trim().slice(0, 20) : existing.expirationDate;
    const updated: ServerPantryItem = {
      ...existing,
      quantity: roundNice(newQty),
      unit: nextUnit,
      ...(nextExp ? { expirationDate: nextExp } : {}),
    };
    const delta = roundNice(updated.quantity - existing.quantity);
    await commitWrites(idToken, [
      buildPantryItemWrite(uid, updated, true),
      buildTransactionWrite(uid, {
        itemName: existing.name,
        type: 'correction',
        delta,
        unit: updated.unit,
        note: 'Updated quantity via Haya',
      }),
    ]);
    const nextPantry = await readPantryFromFirestore(uid, idToken);
    return {
      result: { ok: true, savedToFirestore: true, previousQty: existing.quantity, previousUnit: existing.unit, item: updated },
      pantry: nextPantry,
      receipt: {
        action: 'update',
        ok: true,
        itemName: existing.name,
        delta,
        unit: updated.unit,
        summary: `${existing.name}: ${existing.quantity} ${existing.unit} → ${updated.quantity} ${updated.unit}`,
      },
    };
  }

  if (toolName === 'removePantryItem') {
    const query = String(args.name || args.itemId || '').trim();
    const confirmed = args.confirmed === true;
    const existing = findMatchingItem(current, query);
    if (!existing) {
      return { result: { ok: false, status: 'not_found', ingredient: query } };
    }
    if (!confirmed) {
      return {
        result: {
          ok: false,
          status: 'needs_confirmation',
          item: existing,
          message: `Ask the user to confirm permanently removing "${existing.name}" (${existing.quantity} ${existing.unit}) from the pantry.`,
        },
      };
    }
    const fullPath = `${getDbRootPath()}/userProfiles/${uid}/pantryItems/${safeDocId(existing.id)}`;
    await commitWrites(idToken, [
      { delete: fullPath },
      buildTransactionWrite(uid, {
        itemName: existing.name,
        type: 'manual_deduct',
        delta: -existing.quantity,
        unit: existing.unit,
        note: 'Removed from pantry via Haya',
      }),
    ]);
    const nextPantry = await readPantryFromFirestore(uid, idToken);
    return {
      result: { ok: true, savedToFirestore: true, removed: existing },
      pantry: nextPantry,
      receipt: {
        action: 'remove',
        ok: true,
        itemName: existing.name,
        delta: -existing.quantity,
        unit: existing.unit,
        summary: `Removed ${existing.name}`,
      },
    };
  }

  if (toolName === 'findRecipesFromPantry') {
    const catalog = options?.recipeCatalog || [];
    const household = Number(options?.householdSize) || 4;
    const availableItems = current.filter((i) => i.quantity > 0);

    if (catalog.length === 0) {
      return {
        result: {
          ok: true,
          source: 'firestore',
          availablePantry: availableItems.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit })),
          matches: [],
          message: 'No recipe catalog summary supplied; suggest recipes strictly using the availablePantry items and clearly list any missing ingredients.',
        },
        receipt: { action: 'suggest_recipes', ok: true, summary: `Checked ${availableItems.length} pantry items` },
      };
    }

    const scored = catalog.map((r) => {
      const ratio = r.servings > 0 ? household / r.servings : 1;
      const missing: string[] = [];
      let matched = 0;
      for (const ing of r.ingredients) {
        const reqQty = roundNice(ing.quantity * ratio);
        const reqBase = toBaseUnit(reqQty, normalizeUnit(ing.unit));
        const pItem = findMatchingItem(availableItems, ing.normalizedKey) || findMatchingItem(availableItems, ing.name);
        if (pItem) {
          const pBase = toBaseUnit(pItem.quantity, pItem.unit);
          if (pBase.group === reqBase.group && pBase.qty >= reqBase.qty * 0.85) {
            matched++;
            continue;
          }
          if (pBase.group !== reqBase.group) {
            matched++;
            continue;
          }
        }
        missing.push(`${ing.name} (${reqQty} ${ing.unit})`);
      }
      return {
        id: r.id,
        title: r.title,
        cuisine: r.cuisine,
        matchedCount: matched,
        totalCount: r.ingredients.length,
        matchRatio: r.ingredients.length > 0 ? matched / r.ingredients.length : 0,
        missingIngredients: missing,
      };
    });

    scored.sort((a, b) => b.matchRatio - a.matchRatio || a.missingIngredients.length - b.missingIngredients.length);
    const top = scored.slice(0, 8);
    return {
      result: {
        ok: true,
        source: 'firestore',
        availablePantryCount: availableItems.length,
        topMatches: top,
      },
      receipt: { action: 'suggest_recipes', ok: true, summary: `Matched ${top.length} recipes` },
    };
  }

  return { result: { ok: false, error: 'UNKNOWN_TOOL', message: `Unknown pantry tool: ${toolName}` } };
}
