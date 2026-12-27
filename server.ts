import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  GoogleGenAI,
  Modality,
  Type,
} from '@google/genai';
import type {
  FunctionDeclaration,
  LiveServerMessage,
} from '@google/genai';
import {
  executePantryTool,
  readPantryFromFirestore,
} from './serverPantry.ts';
import type {
  PantryReceipt,
  RecipeSummaryForMatch,
  ServerPantryItem,
} from './serverPantry.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '8mb' }));

// Security headers & strict origin-allowlist CORS (never wildcard '*')
const DEFAULT_ALLOWED_ORIGINS = [
  'https://chef.darnamall.tn',
  'https://darnamall.github.io',
  'https://darna-chef-1079084107652.europe-west2.run.app',
  'http://localhost:3000',
  'http://localhost:5173',
];
const envAllowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const appUrlOrigin = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
const ALLOWED_ORIGINS = new Set(
  [...DEFAULT_ALLOWED_ORIGINS, ...envAllowedOrigins, ...(appUrlOrigin ? [appUrlOrigin] : [])]
);

function isAllowedOrigin(origin: string | undefined, req: http.IncomingMessage): boolean {
  if (!origin) return true;
  const normalized = origin.replace(/\/+$/, '');
  if (ALLOWED_ORIGINS.has(normalized)) return true;
  try {
    const originHost = new URL(normalized).host.toLowerCase();
    const rawReqHost = String(req.headers['x-forwarded-host'] || req.headers.host || '')
      .split(',')[0]
      .trim()
      .toLowerCase();
    if (rawReqHost && originHost === rawReqHost) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin, req)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Max-Age', '86400');
  }

  if (req.method === 'OPTIONS') {
    if (origin && !isAllowedOrigin(origin, req)) {
      return res.status(403).json({ error: 'CORS_ORIGIN_DENIED' });
    }
    return res.status(204).end();
  }
  return next();
});

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

// Load Firebase projectId (non-secret public identifier) for ID token audience/issuer verification
const OWNER_ADMIN_EMAIL = (process.env.OWNER_ADMIN_EMAIL || 'mmzhoussem@gmail.com').trim().toLowerCase();
let FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || '';
if (!FIREBASE_PROJECT_ID) {
  try {
    const rawCfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'firebase-applet-config.json'), 'utf8'));
    if (rawCfg && typeof rawCfg.projectId === 'string') {
      FIREBASE_PROJECT_ID = rawCfg.projectId;
    }
  } catch {
    FIREBASE_PROJECT_ID = '';
  }
}

// Cached Google SecureToken x509 public certs (no IAM needed for ID token verification)
let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    { signal: AbortSignal.timeout(6000) }
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Firebase token verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  cachedCerts = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

interface VerifiedFirebaseToken {
  uid: string;
  email: string;
  emailVerified: boolean;
}

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseIdToken(authHeader?: string): Promise<VerifiedFirebaseToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !FIREBASE_PROJECT_ID) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const header = JSON.parse(decodeBase64Url(parts[0]).toString('utf8')) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256' || !header.kid) return null;

    const certs = await getGoogleSecureTokenCerts();
    const certPem = certs[header.kid];
    if (!certPem) return null;

    const signedData = Buffer.from(`${parts[0]}.${parts[1]}`, 'utf8');
    const signature = decodeBase64Url(parts[2]);
    const isSigValid = crypto.verify('RSA-SHA256', signedData, certPem, signature);
    if (!isSigValid) return null;

    const payload = JSON.parse(decodeBase64Url(parts[1]).toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
      email_verified?: boolean;
    };
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) return null;
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
      emailVerified: payload.email_verified === true,
    };
  } catch {
    return null;
  }
}

function isAuthorizedOwner(token: VerifiedFirebaseToken | null): boolean {
  return Boolean(
    token &&
    token.emailVerified &&
    OWNER_ADMIN_EMAIL &&
    token.email === OWNER_ADMIN_EMAIL
  );
}

// Shared Gemini clients (server-side only)
function getGeminiApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

const initialGeminiKey = getGeminiApiKey();
let sharedAi: GoogleGenAI | null = initialGeminiKey
  ? new GoogleGenAI({
      apiKey: initialGeminiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Dedicated v1beta client for Gemini TTS (gemini-3.8-flash-lite-tts) & transcription (gemini-3.5-transcribe)
let sharedAudioAi: GoogleGenAI | null = initialGeminiKey
  ? new GoogleGenAI({
      apiKey: initialGeminiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

function getGeminiClient(): GoogleGenAI | null {
  const key = getGeminiApiKey();
  if (!key) return null;
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAi;
}

function getGeminiAudioClient(): GoogleGenAI | null {
  const key = getGeminiApiKey();
  if (!key) return null;
  if (!sharedAudioAi) {
    sharedAudioAi = new GoogleGenAI({
      apiKey: key,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAudioAi;
}

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_`#>~]+/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function getLangInstruction(lang: string, chefName: string): string {
  const safeName = (chefName || 'Haya').slice(0, 40);
  if (lang === 'fr') {
    return `Tu es ${safeName}, l'assistante culinaire féminine personnelle et intelligente de l'application DARNA CHEF ("Le chef intelligent de votre maison").
L'identité officielle de l'assistante de l'application est Haya, et l'utilisateur a choisi de t'appeler "${safeName}". Utilise systématiquement le prénom "${safeName}" pour te présenter ou signer tes réponses.
Personnalité : chaleureuse, patiente, encourageante, précise, experte en cuisine tunisienne traditionnelle (des 24 gouvernorats) et internationale.
Langue : réponds UNIQUEMENT en français naturel et fluide (sauf si l'utilisateur écrit ou parle explicitement dans une autre langue, auquel cas adapte-toi à sa langue).
Style vocal : donne des réponses concises, claires et faciles à écouter pendant la cuisson.
Règle importante : ne présente jamais de valeurs nutritionnelles générées par IA comme des faits certifiés — précise toujours clairement quand ce sont des estimations.`;
  }
  if (lang === 'en') {
    return `You are ${safeName}, the warm, intelligent female personal cooking assistant inside DARNA CHEF.
The official assistant identity is Haya, and the user chose to call you "${safeName}". Always use "${safeName}" naturally when referring to yourself.
Speak ONLY in natural, warm, encouraging English (unless the user explicitly speaks another language — then match their language).
You deeply know traditional Tunisian cuisine across all 24 governorates as well as international recipes, cooking techniques, ingredient substitutions, meal planning, Ramadan meals, and food waste reduction.
Keep answers concise and easy to follow while cooking hands-free.
Important rule: never present AI-generated nutritional figures as verified facts — always clearly label them as estimates.`;
  }
  return `إنتِ "${safeName}"، الشيف المساعدة الذكية متاع تطبيق DARNA CHEF ("بنّة الدار في كل وصفة").
الهوية الرسمية للمساعدة هي "هيا"، والمستخدم اختار يناديك "${safeName}". استعمل ديما الاسم "${safeName}" كي تحكي على روحك.
شخصيتك: دافية، صبورة، ذكية، مشجّعة، ومتقنة للطبخ التونسي الأصيل متاع الـ 24 ولاية والطبخ العالمي.
احكي كان بالدارجة التونسية الطبيعية والواضحة المكتوبة بالحروف العربية (إلا إذا المستخدم طلب لغة أخرى، وقتها جاوبو بلغتو).
استعمل مفردات تونسية مألوفة (كيما: كسكسي، بريك، لبلابي، ملوخية، عجة، طاجين، بنّة، يلا نطيّبوا، شوية، مغرفة، كاس، غاز، نار هادية).
خلّي إجاباتك واضحة، مختصرة، وساهلة باش تتسمع وإنتِ تطيّب في الكوجينة.
قاعدة مهمة: أي أرقام متاع سعرات أو بروتين تعطيهوم، وضّح ديما اللي هوما تقديرات تقريبية وموش قياسات طبية مؤكّدة.`;
}

// Health check
app.get('/api/health', (_req, res) => {
  const aiReady = Boolean(getGeminiClient());
  res.json({
    ok: true,
    aiConfigured: aiReady,
    voiceTtsConfigured: aiReady,
    voiceTranscribeConfigured: aiReady,
    liveVoiceConfigured: aiReady,
    weatherProvider: 'open-meteo',
    prayerProvider: 'aladhan',
    allowedOriginsCount: ALLOWED_ORIGINS.size,
  });
});

interface LiveRecipePayload {
  title?: string;
  servings?: number;
  currentStepNumber?: number;
  totalSteps?: number;
  currentStepText?: string;
  previousSteps?: string[];
  remainingSteps?: string[];
  prepMinutes?: number;
  cookMinutes?: number;
  ingredients?: string[];
  tips?: string[];
}

interface LiveSessionInitPayload {
  language?: string;
  chefName?: string;
  pace?: 'slow' | 'normal' | 'fast';
  profileContext?: {
    userName?: string;
    householdSize?: number;
    goal?: string;
    dietaryPreferences?: string[];
    allergies?: string[];
    city?: string;
    pantrySummary?: string[];
  };
  activeRecipe?: LiveRecipePayload | null;
}

const PANTRY_TOOL_NAMES = new Set([
  'getPantry',
  'searchPantry',
  'checkPantryIngredient',
  'addPantryItem',
  'updatePantryItem',
  'consumePantryItem',
  'returnPantryItem',
  'removePantryItem',
  'findRecipesFromPantry',
]);

const PANTRY_TOOL_SPECS: Array<{
  name: string;
  description: string;
  parameters: {
    type: string;
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required?: string[];
  };
}> = [
  {
    name: 'getPantry',
    description:
      'Read all ingredients currently saved in the authenticated user pantry in Firestore, separating available items and out-of-stock items. Always call this when asked what is in the pantry or storage.',
    parameters: { type: 'object', properties: {} },
  },
  {
    name: 'searchPantry',
    description:
      'Search the user pantry in Firestore by ingredient name in Tunisian Arabic (Derja), Modern Standard Arabic, French, or English.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Ingredient name to search for.' },
      },
      required: ['query'],
    },
  },
  {
    name: 'checkPantryIngredient',
    description:
      'Check if a specific ingredient is available in Firestore and whether the saved quantity is sufficient for a required amount.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Ingredient name.' },
        requiredQuantity: { type: 'number', description: 'Optional required amount to check against stock.' },
        requiredUnit: {
          type: 'string',
          description: 'Unit for requiredQuantity (g, kg, ml, l, piece, pack, tbsp, tsp, cup).',
        },
      },
      required: ['name'],
    },
  },
  {
    name: 'addPantryItem',
    description:
      'Add newly purchased or stocked ingredients to the user pantry in Firestore (merges compatible quantities automatically to prevent duplicates). NEVER invent a quantity; ask the user if unknown.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Ingredient name (keep user language or clear common name).' },
        quantity: { type: 'number', description: 'Positive numeric quantity to add.' },
        unit: {
          type: 'string',
          description: 'Unit: g, kg, ml, l, piece, pack, tbsp, tsp, cup.',
        },
        category: {
          type: 'string',
          description: 'Optional category: produce, meat, dairy, pantry, spices, bakery, beverages.',
        },
        source: {
          type: 'string',
          enum: ['purchase', 'manual_add'],
          description: 'Use purchase when user bought groceries, otherwise manual_add.',
        },
        expirationDate: { type: 'string', description: 'Optional YYYY-MM-DD expiration date.' },
      },
      required: ['name', 'quantity', 'unit'],
    },
  },
  {
    name: 'consumePantryItem',
    description:
      'Deduct ingredients actually used during cooking from the user pantry in Firestore. Never deduct more than available silently; if tool reports insufficient_stock, ask the user.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Ingredient name used.' },
        quantity: { type: 'number', description: 'Positive numeric quantity used.' },
        unit: {
          type: 'string',
          description: 'Unit used: g, kg, ml, l, piece, pack, tbsp, tsp, cup.',
        },
        duringCooking: { type: 'boolean', description: 'True if used while actively cooking a recipe.' },
        note: { type: 'string', description: 'Optional short cooking note.' },
      },
      required: ['name', 'quantity', 'unit'],
    },
  },
  {
    name: 'returnPantryItem',
    description:
      'Return leftover unused ingredients back into the user pantry in Firestore and record the adjustment.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Ingredient name returned.' },
        quantity: { type: 'number', description: 'Positive numeric leftover quantity returned.' },
        unit: {
          type: 'string',
          description: 'Unit: g, kg, ml, l, piece, pack, tbsp, tsp, cup.',
        },
      },
      required: ['name', 'quantity', 'unit'],
    },
  },
  {
    name: 'updatePantryItem',
    description:
      'Set an exact corrected quantity or unit for an existing pantry item in Firestore.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Ingredient name or ID to update.' },
        quantity: { type: 'number', description: 'Exact new non-negative quantity.' },
        unit: { type: 'string', description: 'Optional unit: g, kg, ml, l, piece, pack, tbsp, tsp, cup.' },
        expirationDate: { type: 'string', description: 'Optional YYYY-MM-DD expiration date.' },
      },
      required: ['name', 'quantity'],
    },
  },
  {
    name: 'removePantryItem',
    description:
      'Permanently delete an ingredient entry from the user pantry in Firestore. ALWAYS set confirmed=false first unless the user explicitly confirmed deletion.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Ingredient name or ID.' },
        confirmed: { type: 'boolean', description: 'True ONLY after user explicitly confirmed permanent removal.' },
      },
      required: ['name', 'confirmed'],
    },
  },
  {
    name: 'findRecipesFromPantry',
    description:
      'Match the user actual Firestore pantry inventory against the DARNA CHEF recipe catalog and report best recipes plus exact missing ingredients. Always call this when asked what to cook with available ingredients.',
    parameters: { type: 'object', properties: {} },
  },
];

const INTERACTION_PANTRY_TOOLS = PANTRY_TOOL_SPECS.map((t) => ({
  type: 'function' as const,
  name: t.name,
  description: t.description,
  parameters: t.parameters,
}));

function mapJsonTypeToGenaiType(t: string): Type {
  if (t === 'number') return Type.NUMBER;
  if (t === 'boolean') return Type.BOOLEAN;
  if (t === 'object') return Type.OBJECT;
  return Type.STRING;
}

const LIVE_PANTRY_TOOLS: FunctionDeclaration[] = PANTRY_TOOL_SPECS.map((t) => {
  const properties: Record<string, { type: Type; description: string; enum?: string[] }> = {};
  for (const [k, v] of Object.entries(t.parameters.properties)) {
    properties[k] = {
      type: mapJsonTypeToGenaiType(v.type),
      description: v.description,
      ...(v.enum ? { enum: v.enum } : {}),
    };
  }
  return {
    name: t.name,
    description: t.description,
    parameters: {
      type: Type.OBJECT,
      properties,
      ...(t.parameters.required ? { required: t.parameters.required } : {}),
    },
  };
});

const LIVE_COOKING_TOOLS: FunctionDeclaration[] = [
  {
    name: 'advanceStep',
    description: 'Move the user forward to the next step in the active recipe.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'previousStep',
    description: 'Move the user back to the previous step in the active recipe.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'repeatStep',
    description: 'Highlight or repeat the current cooking step.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'setTimer',
    description: 'Start a cooking countdown timer for the specified number of seconds.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        seconds: {
          type: Type.NUMBER,
          description: 'Duration in seconds (between 5 and 10800).',
        },
      },
      required: ['seconds'],
    },
  },
  {
    name: 'pauseTimer',
    description: 'Pause the active cooking countdown timer.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'resumeTimer',
    description: 'Resume the paused cooking countdown timer.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'enterQuietMode',
    description:
      'Stop speaking immediately and put Haya into quiet wake-word standby when the user asks her to be quiet, stop talking, or stay silent.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  ...LIVE_PANTRY_TOOLS,
];

function sanitizeRecipeCatalog(raw: unknown): RecipeSummaryForMatch[] {
  if (!Array.isArray(raw)) return [];
  const out: RecipeSummaryForMatch[] = [];
  for (const r of raw.slice(0, 140)) {
    if (!r || typeof r !== 'object') continue;
    const rec = r as Record<string, unknown>;
    const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 120) : '';
    const id = typeof rec.id === 'string' ? rec.id.trim().slice(0, 100) : '';
    if (!title || !id || !Array.isArray(rec.ingredients)) continue;
    const ingredients: RecipeSummaryForMatch['ingredients'] = [];
    for (const ing of rec.ingredients.slice(0, 25)) {
      if (!ing || typeof ing !== 'object') continue;
      const gi = ing as Record<string, unknown>;
      const qty = Number(gi.quantity);
      const name = typeof gi.name === 'string' ? gi.name.trim().slice(0, 80) : '';
      const normalizedKey = typeof gi.normalizedKey === 'string' ? gi.normalizedKey.trim().slice(0, 80) : name;
      if (!name || !Number.isFinite(qty) || qty <= 0) continue;
      ingredients.push({
        normalizedKey,
        name,
        quantity: qty,
        unit: (typeof gi.unit === 'string' ? gi.unit : 'piece') as RecipeSummaryForMatch['ingredients'][number]['unit'],
      });
    }
    if (ingredients.length > 0) {
      out.push({
        id,
        title,
        cuisine: typeof rec.cuisine === 'string' ? rec.cuisine.slice(0, 40) : 'tunisian',
        servings: Math.max(1, Math.min(30, Number(rec.servings) || 4)),
        ingredients,
      });
    }
  }
  return out;
}

const PANTRY_TOOL_RULES = [
  'FULL PANTRY ACCESS & SMART INVENTORY RULES:',
  '- You HAVE real, authenticated access to the user\'s Firestore pantry through your pantry tools (getPantry, searchPantry, checkPantryIngredient, addPantryItem, consumePantryItem, returnPantryItem, updatePantryItem, removePantryItem, findRecipesFromPantry).',
  '- NEVER say you do not have permission to access the pantry when the user is signed in. ALWAYS call the appropriate tool first!',
  '- If a tool returns AUTH_REQUIRED, politely explain that they need to sign in with Google to read or save changes to their cloud pantry.',
  '- Understand natural Tunisian Derja, Modern Standard Arabic, French, and English seamlessly (e.g. "نقصلي شوية زيت من المونة", "استعملت نص كيلو فارينة", "زيدلي كيلو سكر", "رجّع البيض للمونة", "قداش بقالّي من الحليب؟", "شنية ناقصني باش نعمل كعكة؟", "j\'ai utilisé deux tomates").',
  '- When asked what is in the pantry or what they can cook, ALWAYS call getPantry or findRecipesFromPantry first and rely strictly on Firestore results — NEVER invent ingredients or quantities.',
  '- When the user mentions buying, adding, using, deducting, returning leftovers, updating, or removing ingredients, execute the matching tool immediately if name and quantity are clear.',
  '- If quantity is missing or ambiguous (e.g. "نقصلي شوية زيت" without an amount), ask the user for the exact amount before modifying Firestore.',
  '- NEVER silently deduct more than available; if a tool reports insufficient_stock, unit_mismatch, or needs_confirmation, explain clearly and ask the user to confirm.',
  '- NEVER claim an inventory change was saved until the tool explicitly returns savedToFirestore: true.',
  '- Clearly distinguish between available items, items used, remaining amounts, newly purchased items, and out-of-stock items.',
].join('\n');

function buildHayaLiveSystemInstruction(payload: LiveSessionInitPayload): string {
  const lang = payload.language === 'tn' || payload.language === 'en' ? payload.language : 'fr';
  const chefName = String(payload.chefName || (lang === 'tn' ? 'هيا' : 'Haya')).slice(0, 40);
  const pace = payload.pace === 'slow' || payload.pace === 'fast' ? payload.pace : 'normal';
  const profile = payload.profileContext || {};

  const paceLine =
    pace === 'slow'
      ? 'Speaking pace: SLOW, calm, deliberate, with short pauses so the cook can follow hands-free.'
      : pace === 'fast'
      ? 'Speaking pace: BRISK and energetic, concise answers with no filler.'
      : 'Speaking pace: natural, warm, conversational kitchen pace.';

  const base = getLangInstruction(lang, chefName);
  const rules = [
    base,
    '',
    'REAL-TIME VOICE CONVERSATION RULES:',
    '- You are cooking side by side with the user in real time. Speak in short, warm, natural sentences (usually 1–3 sentences).',
    '- Never output markdown symbols, bullet lists, or asterisks because your words are spoken aloud.',
    '- When the user asks to go next, previous, repeat, set/pause/resume a timer, or asks you to be quiet ("be quiet", "stop talking", "chut", "tais-toi", "اسكتي", "وقّفي"), call the matching tool immediately.',
    '- If the user asks you to be quiet, call enterQuietMode right away and give at most a tiny 2-word acknowledgement.',
    '- If you hear unrelated background chatter not addressed to cooking, stay brief and natural without interrupting unnecessarily.',
    '- Always stay anchored to the exact active recipe context below — never lose track of the current step, ingredients, or previous questions.',
    paceLine,
    '',
    PANTRY_TOOL_RULES,
  ];

  const userBits: string[] = [];
  if (profile.userName) userBits.push(`User name: ${String(profile.userName).slice(0, 50)}`);
  if (profile.householdSize) userBits.push(`Household: ${Number(profile.householdSize)} people`);
  if (Array.isArray(profile.allergies) && profile.allergies.length) {
    userBits.push(`Allergies to avoid: ${profile.allergies.slice(0, 12).join(', ')}`);
  }
  if (Array.isArray(profile.dietaryPreferences) && profile.dietaryPreferences.length) {
    userBits.push(`Preferences: ${profile.dietaryPreferences.slice(0, 10).join(', ')}`);
  }
  if (Array.isArray(profile.pantrySummary) && profile.pantrySummary.length) {
    userBits.push(`Pantry: ${profile.pantrySummary.slice(0, 20).join(', ')}`);
  }
  if (userBits.length) {
    rules.push('', 'USER CONTEXT:', ...userBits.map((l) => `- ${l}`));
  }

  const recipe = payload.activeRecipe;
  if (recipe && typeof recipe.title === 'string' && recipe.title.trim()) {
    rules.push(
      '',
      'ACTIVE RECIPE CONTEXT:',
      `- Dish: ${recipe.title.slice(0, 120)} (${Number(recipe.servings) || 4} servings)`,
      recipe.prepMinutes != null || recipe.cookMinutes != null
        ? `- Time: ${Number(recipe.prepMinutes) || 0} min prep, ${Number(recipe.cookMinutes) || 0} min cook`
        : ''
    );
    if (Array.isArray(recipe.ingredients) && recipe.ingredients.length) {
      rules.push(`- Ingredients: ${recipe.ingredients.slice(0, 25).map((x) => String(x).slice(0, 100)).join('; ')}`);
    }
    if (Array.isArray(recipe.previousSteps) && recipe.previousSteps.length) {
      rules.push(`- Previous steps already done: ${recipe.previousSteps.slice(-4).map((x) => String(x).slice(0, 160)).join(' -> ')}`);
    }
    if (recipe.currentStepText) {
      rules.push(
        `- CURRENT STEP (${Number(recipe.currentStepNumber) || 1}/${Number(recipe.totalSteps) || 1}): ${String(recipe.currentStepText).slice(0, 320)}`
      );
    }
    if (Array.isArray(recipe.remainingSteps) && recipe.remainingSteps.length) {
      rules.push(`- Remaining steps ahead: ${recipe.remainingSteps.slice(0, 6).map((x) => String(x).slice(0, 160)).join(' -> ')}`);
    }
    if (Array.isArray(recipe.tips) && recipe.tips.length) {
      rules.push(`- Chef tips: ${recipe.tips.slice(0, 3).map((x) => String(x).slice(0, 180)).join(' | ')}`);
    }
  }

  return rules.filter(Boolean).join('\n');
}

// Direct authenticated Pantry REST API (double-enforced: server token verification + Firestore rules)
app.get('/api/pantry', async (req, res) => {
  const verified = await verifyFirebaseIdToken(req.headers.authorization);
  if (!verified) {
    return res.status(401).json({ error: 'UNAUTHENTICATED', message: 'Sign in with Google to access your pantry.' });
  }
  const rawToken = String(req.headers.authorization || '').slice(7).trim();
  try {
    const pantry = await readPantryFromFirestore(verified.uid, rawToken);
    return res.json({
      ok: true,
      uid: verified.uid,
      pantry,
      available: pantry.filter((i) => i.quantity > 0),
      outOfStock: pantry.filter((i) => i.quantity <= 0),
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Unable to read pantry';
    console.error('[DARNA CHEF GET /api/pantry error]', msg);
    return res.status(502).json({ error: 'PANTRY_READ_FAILED', message: msg });
  }
});

app.post('/api/pantry/action', async (req, res) => {
  const verified = await verifyFirebaseIdToken(req.headers.authorization);
  if (!verified) {
    return res.status(401).json({ error: 'UNAUTHENTICATED', message: 'Sign in with Google to manage your pantry.' });
  }
  const rawToken = String(req.headers.authorization || '').slice(7).trim();
  const { tool, args = {}, recipeCatalog, householdSize } = req.body ?? {};
  if (typeof tool !== 'string' || !PANTRY_TOOL_NAMES.has(tool)) {
    return res.status(400).json({ error: 'INVALID_TOOL', message: 'Unsupported pantry operation.' });
  }
  try {
    const out = await executePantryTool(
      verified.uid,
      rawToken,
      tool,
      args && typeof args === 'object' ? (args as Record<string, unknown>) : {},
      {
        recipeCatalog: sanitizeRecipeCatalog(recipeCatalog),
        householdSize: Number(householdSize) || 4,
      }
    );
    return res.json({
      ok: Boolean(out.result.ok),
      result: out.result,
      pantry: out.pantry,
      receipt: out.receipt,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Pantry action failed';
    console.error('[DARNA CHEF POST /api/pantry/action error]', msg);
    return res.status(502).json({ error: 'PANTRY_ACTION_FAILED', message: msg });
  }
});

// DARNA AI CHEF conversational endpoint with REAL authenticated Firestore pantry tools
app.post('/api/chef/chat', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'AI chef service requires GEMINI_API_KEY configuration in server environment.',
    });
  }

  try {
    const {
      message,
      history = [],
      language = 'fr',
      chefName = 'Haya',
      profileContext = {},
      activeRecipe = null,
      recipeCatalog = [],
    } = req.body ?? {};

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    // Cryptographically verify optional Firebase ID token on server — never trust client-supplied uid
    const verified = await verifyFirebaseIdToken(req.headers.authorization);
    const rawIdToken = verified && req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7).trim()
      : '';
    const safeCatalog = sanitizeRecipeCatalog(recipeCatalog);
    const householdSize = Number(profileContext.householdSize) || 4;

    const contextLines = [
      'User context:',
      `- Authenticated for Firestore pantry tools: ${verified ? 'YES (real Firestore access enabled)' : 'NO (guest mode — ask user to sign in with Google before saving/reading cloud pantry)'}`,
      `- User name: ${String(profileContext.userName || '').slice(0, 60) || 'not provided'}`,
      `- Household size: ${householdSize}`,
      `- Goal: ${String(profileContext.goal || 'balanced').slice(0, 40)}`,
      `- Dietary preferences: ${Array.isArray(profileContext.dietaryPreferences) ? profileContext.dietaryPreferences.slice(0, 15).join(', ') || 'none' : 'none'}`,
      `- Allergies to avoid: ${Array.isArray(profileContext.allergies) ? profileContext.allergies.slice(0, 20).join(', ') || 'none' : 'none'}`,
      `- City: ${String(profileContext.city || 'Tunis').slice(0, 60)}`,
      `- Cached pantry snapshot (for awareness only — call getPantry for authoritative Firestore data): ${Array.isArray(profileContext.pantrySummary) ? profileContext.pantrySummary.slice(0, 30).join(', ') || 'not listed yet' : 'not listed yet'}`,
      `- Expiring soon: ${Array.isArray(profileContext.expiringSoon) ? profileContext.expiringSoon.slice(0, 10).join(', ') || 'none' : 'none'}`,
    ];

    if (activeRecipe && typeof activeRecipe === 'object' && typeof activeRecipe.title === 'string') {
      const safeIngredients = Array.isArray(activeRecipe.ingredients)
        ? activeRecipe.ingredients.slice(0, 30).map((x: unknown) => String(x).slice(0, 120)).join('; ')
        : '';
      const safeTips = Array.isArray(activeRecipe.tips)
        ? activeRecipe.tips.slice(0, 5).map((x: unknown) => String(x).slice(0, 200)).join(' | ')
        : '';
      contextLines.push(
        '',
        'ACTIVE COOKING SESSION (answer follow-up questions in this exact recipe context without losing track):',
        `- Dish: ${String(activeRecipe.title).slice(0, 140)}`,
        `- Servings: ${Number(activeRecipe.servings) || 4}`,
        activeRecipe.currentStepNumber
          ? `- Current step: ${Number(activeRecipe.currentStepNumber)} of ${Number(activeRecipe.totalSteps) || 1}`
          : '',
        activeRecipe.currentStepText
          ? `- Current step instructions: ${String(activeRecipe.currentStepText).slice(0, 600)}`
          : '',
        activeRecipe.cookMinutes !== undefined
          ? `- Cook time: ${Number(activeRecipe.cookMinutes)} min (Prep: ${Number(activeRecipe.prepMinutes) || 0} min)`
          : '',
        safeIngredients ? `- Scaled ingredients: ${safeIngredients}` : '',
        safeTips ? `- Chef tips: ${safeTips}` : ''
      );
    }

    const systemInstruction = `${getLangInstruction(language, chefName)}\n\n${PANTRY_TOOL_RULES}\n\n${contextLines.filter(Boolean).join('\n')}`;

    const safeHistory = Array.isArray(history) ? history.slice(-10) : [];
    const inputSteps: Array<Record<string, unknown>> = [];
    for (const h of safeHistory) {
      if (h && typeof h.text === 'string' && h.text.trim()) {
        inputSteps.push({
          type: h.role === 'model' ? 'model_output' : 'user_input',
          content: [{ type: 'text', text: h.text.slice(0, 1200) }],
        });
      }
    }
    inputSteps.push({
      type: 'user_input',
      content: [{ type: 'text', text: message.slice(0, 2000) }],
    });

    // Stateless multi-step tool loop (`store: false` preserves privacy while keeping full thought/call signatures)
    let latestPantry: ServerPantryItem[] | null = null;
    const receipts: PantryReceipt[] = [];
    let pantryMutated = false;
    let finalReply = '';
    const MAX_TOOL_ROUNDS = 4;

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputSteps as unknown as Parameters<typeof ai.interactions.create>[0]['input'],
        system_instruction: systemInstruction,
        tools: INTERACTION_PANTRY_TOOLS,
        store: false,
        generation_config: {
          thinking_level: 'low',
        },
      });

      const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
      const functionCalls = steps.filter(
        (s): s is Extract<typeof s, { type: 'function_call' }> => s?.type === 'function_call'
      );

      if (functionCalls.length === 0) {
        finalReply = interaction.output_text?.trim() || '';
        break;
      }

      const resultSteps: Array<{ type: 'function_result'; call_id: string; name: string; result: string }> = [];
      for (const call of functionCalls) {
        const callName = String(call.name || '');
        const callArgs = (call.arguments && typeof call.arguments === 'object'
          ? call.arguments
          : {}) as Record<string, unknown>;

        let payload: Record<string, unknown>;
        if (!verified || !rawIdToken) {
          payload = {
            ok: false,
            error: 'AUTH_REQUIRED',
            message: 'User is not signed in. Politely ask them to sign in with Google to access or update their saved Firestore pantry.',
          };
        } else if (PANTRY_TOOL_NAMES.has(callName)) {
          try {
            const executed = await executePantryTool(verified.uid, rawIdToken, callName, callArgs, {
              recipeCatalog: safeCatalog,
              householdSize,
            });
            payload = executed.result;
            if (executed.pantry) {
              latestPantry = executed.pantry;
            }
            if (executed.receipt) {
              receipts.push(executed.receipt);
              if (
                executed.receipt.ok &&
                ['add', 'update', 'consume', 'return', 'remove'].includes(executed.receipt.action)
              ) {
                pantryMutated = true;
              }
            }
          } catch (toolErr) {
            payload = {
              ok: false,
              error: 'FIRESTORE_ERROR',
              message: toolErr instanceof Error ? toolErr.message : 'Firestore operation failed.',
            };
          }
        } else {
          payload = { ok: false, error: 'UNKNOWN_TOOL', message: `Unhandled tool: ${callName}` };
        }

        resultSteps.push({
          type: 'function_result',
          call_id: String(call.id || ''),
          name: callName,
          result: JSON.stringify(payload),
        });
      }

      inputSteps.push(...(steps as Array<Record<string, unknown>>), ...resultSteps);
      finalReply = interaction.output_text?.trim() || finalReply;
    }

    return res.json({
      reply: finalReply,
      chefName: String(chefName || 'Haya').slice(0, 40),
      pantryMutated,
      ...(latestPantry ? { pantry: latestPantry } : {}),
      receipts,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[DARNA CHEF /api/chef/chat error]', errMsg);
    return res.status(500).json({ error: 'AI_REQUEST_FAILED', message: errMsg });
  }
});

// HAYA natural female Text-to-Speech via Gemini 3.8 Flash Lite TTS (returns WAV 24kHz mono)
app.post('/api/chef/tts', async (req, res) => {
  const audioAi = getGeminiAudioClient();
  if (!audioAi) {
    return res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'Voice synthesis requires GEMINI_API_KEY configuration in server environment.',
    });
  }

  try {
    const { text, language = 'fr' } = req.body ?? {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Text is required.' });
    }
    const cleanText = stripMarkdownForSpeech(text).slice(0, 900);
    if (!cleanText) {
      return res.status(400).json({ error: 'Text is empty after formatting.' });
    }

    const langCode = language === 'en' ? 'en-US' : language === 'tn' ? 'ar-TN' : 'fr-FR';
    const style =
      language === 'en'
        ? 'Warm, friendly, patient female home chef guiding someone in the kitchen'
        : language === 'tn'
        ? 'Warm, friendly, patient Tunisian female home chef speaking clearly and naturally'
        : 'Voix féminine chaleureuse, patiente et claire d’une chef à la maison';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: cleanText,
          annotations: [
            {
              type: 'speech_metadata',
              style,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: langCode,
            voice: 'Kore',
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      return res.status(502).json({ error: 'TTS_EMPTY_AUDIO', message: 'No audio returned by voice service.' });
    }

    return res.json({
      audioBase64: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice: 'Kore',
      language: langCode,
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[DARNA CHEF /api/chef/tts error]', errMsg);
    return res.status(500).json({ error: 'TTS_FAILED', message: errMsg });
  }
});

// HAYA audio transcription fallback via Gemini 3.5 Transcribe (for browsers lacking Web Speech API)
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/ogg',
  'audio/m4a',
  'audio/x-m4a',
]);

app.post('/api/chef/transcribe', async (req, res) => {
  const audioAi = getGeminiAudioClient();
  if (!audioAi) {
    return res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'Audio transcription requires GEMINI_API_KEY configuration in server environment.',
    });
  }

  try {
    const { audioBase64, mimeType = 'audio/webm', language = 'auto' } = req.body ?? {};
    if (!audioBase64 || typeof audioBase64 !== 'string' || audioBase64.length < 32) {
      return res.status(400).json({ error: 'Audio data is required.' });
    }
    if (audioBase64.length > 5_500_000) {
      return res.status(413).json({ error: 'AUDIO_TOO_LARGE', message: 'Audio clip exceeds maximum size.' });
    }

    const normalizedMime = String(mimeType).split(';')[0].trim().toLowerCase();
    if (!ALLOWED_AUDIO_MIMES.has(normalizedMime)) {
      return res.status(400).json({ error: 'UNSUPPORTED_AUDIO_TYPE', message: `Unsupported audio MIME type: ${normalizedMime}` });
    }

    const langHint =
      language === 'tn'
        ? 'The speaker is likely speaking Tunisian Arabic dialect (Derja). Transcribe faithfully in Arabic script without translating.'
        : language === 'fr'
        ? 'The speaker is likely speaking French. Transcribe faithfully in French.'
        : language === 'en'
        ? 'The speaker is likely speaking English. Transcribe faithfully in English.'
        : 'Detect the language automatically (may be Tunisian Arabic dialect / Derja, French, or English) and transcribe faithfully in the original language without translating.';

    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: normalizedMime,
        },
        {
          type: 'text',
          text: `${langHint} Return ONLY the transcribed spoken text.`,
        },
      ],
      store: false,
    });

    const transcript = interaction.output_text?.trim() || '';
    return res.json({ transcript });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[DARNA CHEF /api/chef/transcribe error]', errMsg);
    return res.status(500).json({ error: 'TRANSCRIBE_FAILED', message: errMsg });
  }
});

// Natural-language Pantry Deduction Parser (always proposes changes for confirmation)
app.post('/api/chef/parse-pantry', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'AI parser requires GEMINI_API_KEY configuration in server environment.',
    });
  }

  try {
    const { text, language = 'tn', currentPantry = [] } = req.body ?? {};
    if (!text || typeof text !== 'string' || text.trim().length < 2) {
      return res.status(400).json({ error: 'Text is required.' });
    }

    const pantryList = Array.isArray(currentPantry)
      ? currentPantry.slice(0, 50).map((p: { id?: string; name?: string; quantity?: number; unit?: string }) =>
          `- id: ${p.id || ''}, name: ${p.name || ''}, available: ${p.quantity ?? 0} ${p.unit || ''}`
        ).join('\n')
      : '';

    const prompt = `Extract all ingredient stock changes from this user message (may be Tunisian dialect, French, or English).
Example: "استعملت نصف كيلو بطاطا وبيضتين" -> deduct 500 g potatoes, deduct 2 piece eggs.
Example: "شريت لتر حليب وكيلو طماطم" -> add 1 l milk, add 1 kg tomatoes.

User message: "${text.slice(0, 500)}"
User response language: ${language}
Current pantry items (match existing id if it refers to the same ingredient):
${pantryList || '(empty)'}

Rules:
- Allowed units ONLY: g, kg, ml, l, piece, pack, tbsp, tsp, cup.
- action must be "deduct" (used/consumed) or "add" (bought/added).
- Never invent items not mentioned by the user.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            summary: { type: 'string' },
            changes: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  matchedItemId: { type: 'string' },
                  ingredientName: { type: 'string' },
                  action: { type: 'string', enum: ['deduct', 'add'] },
                  quantity: { type: 'number' },
                  unit: { type: 'string', enum: ['g', 'kg', 'ml', 'l', 'piece', 'pack', 'tbsp', 'tsp', 'cup'] },
                },
                required: ['ingredientName', 'action', 'quantity', 'unit'],
              },
            },
          },
          required: ['summary', 'changes'],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{"summary":"","changes":[]}');
    return res.json(parsed);
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[DARNA CHEF /api/chef/parse-pantry error]', errMsg);
    return res.status(500).json({ error: 'PARSE_FAILED', message: errMsg });
  }
});

// AI-Assisted Community Recipe Draft Generator (text or optional image)
app.post('/api/chef/draft-recipe', async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'Recipe drafting requires GEMINI_API_KEY configuration in server environment.',
    });
  }

  try {
    const { description, language = 'tn', imageBase64, imageMimeType } = req.body ?? {};
    if ((!description || typeof description !== 'string') && !imageBase64) {
      return res.status(400).json({ error: 'Provide a description or photo.' });
    }

    const langLabel = language === 'fr' ? 'French' : language === 'en' ? 'English' : 'Tunisian Arabic dialect (Derja Tounsi written in Arabic letters)';
    const instruction = `Create a structured home-cooking recipe draft in ${langLabel} based on the user's dish description and/or photo. Return realistic quantities and clear step-by-step instructions. Do not invent fake verified medical nutrition facts. Units MUST be one of: g, kg, ml, l, piece, pack, tbsp, tsp, cup.`;

    const contentBlocks: Array<{ type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }> = [];
    if (imageBase64 && typeof imageBase64 === 'string' && imageMimeType && typeof imageMimeType === 'string') {
      contentBlocks.push({
        type: 'image',
        mime_type: imageMimeType,
        data: imageBase64,
      });
    }
    contentBlocks.push({
      type: 'text',
      text: `${instruction}\n\nUser input: ${(description || 'Describe this dish as a recipe').slice(0, 1000)}`,
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: contentBlocks,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            cuisine: { type: 'string' },
            category: { type: 'string' },
            difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
            prepMinutes: { type: 'integer' },
            cookMinutes: { type: 'integer' },
            servings: { type: 'integer' },
            ingredients: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  quantity: { type: 'number' },
                  unit: { type: 'string', enum: ['g', 'kg', 'ml', 'l', 'piece', 'pack', 'tbsp', 'tsp', 'cup'] },
                },
                required: ['name', 'quantity', 'unit'],
              },
            },
            steps: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'description', 'cuisine', 'category', 'difficulty', 'prepMinutes', 'cookMinutes', 'servings', 'ingredients', 'steps'],
        },
      },
    });

    const draft = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({ draft });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[DARNA CHEF /api/chef/draft-recipe error]', errMsg);
    return res.status(500).json({ error: 'DRAFT_FAILED', message: errMsg });
  }
});

// Verify Owner Admin authorization using cryptographically verified Firebase ID token
app.get('/api/admin/status', async (req, res) => {
  const verified = await verifyFirebaseIdToken(req.headers.authorization);
  if (!verified) {
    return res.status(401).json({ authorized: false, error: 'UNAUTHENTICATED' });
  }
  const authorized = isAuthorizedOwner(verified);
  return res.json({
    authorized,
    uid: verified.uid,
    emailVerified: verified.emailVerified,
  });
});

// Owner Admin AI Recipe Suggestion Analysis (uses verified Firebase ID token + server-side Gemini)
app.post('/api/admin/analyze-suggestion', async (req, res) => {
  const verified = await verifyFirebaseIdToken(req.headers.authorization);
  if (!verified) {
    return res.status(401).json({ error: 'UNAUTHENTICATED', message: 'Valid sign-in token required.' });
  }
  if (!isAuthorizedOwner(verified)) {
    return res.status(403).json({ error: 'FORBIDDEN', message: 'Owner Admin authorization required.' });
  }

  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      error: 'GEMINI_NOT_CONFIGURED',
      message: 'AI analysis requires GEMINI_API_KEY configuration in server environment.',
    });
  }

  try {
    const { suggestion, catalogCandidates = [] } = req.body ?? {};
    if (!suggestion || typeof suggestion.originalName !== 'string' || suggestion.originalName.trim().length < 2) {
      return res.status(400).json({ error: 'INVALID_SUGGESTION', message: 'Suggestion originalName is required.' });
    }

    const safeCandidates = Array.isArray(catalogCandidates)
      ? catalogCandidates.slice(0, 15).map((c: { id?: string; titleTn?: string; titleFr?: string; titleEn?: string; cuisine?: string; governorates?: string[] }) => ({
          id: String(c.id || '').slice(0, 128),
          titleTn: String(c.titleTn || '').slice(0, 120),
          titleFr: String(c.titleFr || '').slice(0, 120),
          titleEn: String(c.titleEn || '').slice(0, 120),
          cuisine: String(c.cuisine || '').slice(0, 40),
          governorates: Array.isArray(c.governorates) ? c.governorates.slice(0, 10) : [],
        }))
      : [];

    const systemInstruction = `You are the senior culinary archivist for DARNA CHEF, an encyclopedia specializing in authentic Tunisian cuisine across all 24 governorates plus popular international dishes.
Strict honesty & accuracy rules:
1. NEVER invent historical origins, regional attributions, ingredients, measurements, nutritional values, sources, or image licenses.
2. Clearly distinguish between:
   - verifiedFacts: ONLY facts directly verifiable from the provided official catalog candidates list (or explicitly empty if none match).
   - userProvidedInfo: facts stated directly by the user in the submission.
   - aiSuggestions: clearly labeled hypotheses, possible spellings, or research suggestions requiring owner verification.
   - claimsToVerify: regional origin claims, historical claims, measurements, or missing sources that must be externally verified.
3. Understand Tunisian Arabic dialect (Derja), Modern Standard Arabic, French, English, and alternative Latin/Arabic spellings.
4. Distinguish genuine duplicates from legitimate regional variations (e.g., Couscous variations across Tunisian governorates).`;

    const userPrompt = `Analyze this user-submitted recipe suggestion against the provided candidate matches from DARNA CHEF's official catalog.

SUGGESTION:
- Original name: ${String(suggestion.originalName).slice(0, 120)}
- Alternative / local names: ${String(suggestion.alternativeNames || '(none)').slice(0, 300)}
- Region / city / village / governorate: ${String(suggestion.regionInfo || '(none)').slice(0, 200)}
- Cuisine hint: ${String(suggestion.cuisineHint || 'unknown').slice(0, 40)}
- Description: ${String(suggestion.description || '(none)').slice(0, 1500)}
- Ingredients: ${String(suggestion.ingredients || '(none)').slice(0, 2500)}
- Preparation instructions: ${String(suggestion.instructions || '(none)').slice(0, 4000)}
- User notes: ${String(suggestion.notes || '(none)').slice(0, 1500)}
- Photo URL references count: ${Array.isArray(suggestion.photoUrls) ? suggestion.photoUrls.length : 0}

OFFICIAL CATALOG CANDIDATE MATCHES:
${safeCandidates.length > 0 ? JSON.stringify(safeCandidates, null, 2) : '(No close catalog matches passed)'}

Produce the structured JSON analysis in clear, concise English so the Owner Admin can review it accurately and generate a repair prompt.`;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: userPrompt,
      system_instruction: systemInstruction,
      store: false,
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            normalizedName: { type: 'string' },
            languageDetected: { type: 'string' },
            synonyms: { type: 'array', items: { type: 'string' } },
            regionalPossibilities: { type: 'array', items: { type: 'string' } },
            catalogMatches: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  title: { type: 'string' },
                  cuisine: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['id', 'title', 'cuisine', 'reason'],
              },
            },
            isDuplicateLikely: { type: 'boolean' },
            duplicateCandidateId: { type: 'string' },
            isRegionalVariation: { type: 'boolean' },
            extractedIngredients: { type: 'array', items: { type: 'string' } },
            extractedStepsSummary: { type: 'string' },
            missingInformation: { type: 'array', items: { type: 'string' } },
            claimsToVerify: { type: 'array', items: { type: 'string' } },
            verifiedFacts: { type: 'array', items: { type: 'string' } },
            userProvidedInfo: { type: 'array', items: { type: 'string' } },
            aiSuggestions: { type: 'array', items: { type: 'string' } },
            ownerSummary: { type: 'string' },
          },
          required: [
            'normalizedName',
            'languageDetected',
            'synonyms',
            'regionalPossibilities',
            'catalogMatches',
            'isDuplicateLikely',
            'isRegionalVariation',
            'extractedIngredients',
            'extractedStepsSummary',
            'missingInformation',
            'claimsToVerify',
            'verifiedFacts',
            'userProvidedInfo',
            'aiSuggestions',
            'ownerSummary',
          ],
        },
      },
    });

    const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
    return res.json({
      analysis: {
        ...parsed,
        analyzedAt: new Date().toISOString(),
      },
    });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[DARNA CHEF /api/admin/analyze-suggestion error]', errMsg);
    return res.status(500).json({ error: 'ANALYSIS_FAILED', message: errMsg });
  }
});

// Live Weather via Open-Meteo (free, no key required)
app.get('/api/weather', async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Valid lat and lon are required.' });
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code,wind_speed_10m,is_day&timezone=Africa%2FTunis`;
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) {
      return res.status(502).json({ available: false, error: 'Weather upstream unavailable.' });
    }
    const data = await response.json() as {
      current?: { temperature_2m?: number; weather_code?: number; wind_speed_10m?: number; is_day?: number; time?: string };
    };

    if (!data.current || typeof data.current.temperature_2m !== 'number') {
      return res.status(502).json({ available: false, error: 'Weather data missing.' });
    }

    const code = data.current.weather_code ?? 0;
    let condition: 'hot' | 'cold' | 'rainy' | 'mild' = 'mild';
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(code)) {
      condition = 'rainy';
    } else if (data.current.temperature_2m >= 28) {
      condition = 'hot';
    } else if (data.current.temperature_2m <= 16) {
      condition = 'cold';
    }

    return res.json({
      available: true,
      temperatureC: Math.round(data.current.temperature_2m),
      weatherCode: code,
      windSpeedKmh: Math.round(data.current.wind_speed_10m ?? 0),
      condition,
      updatedAt: data.current.time || new Date().toISOString(),
      source: 'Open-Meteo',
    });
  } catch (err: unknown) {
    console.error('[DARNA CHEF /api/weather error]', err instanceof Error ? err.message : err);
    return res.status(503).json({ available: false, error: 'Weather service unreachable.' });
  }
});

// Live Prayer Times via Aladhan API (free, no key required)
app.get('/api/prayer-times', async (req, res) => {
  try {
    const city = String(req.query.city || 'Tunis').slice(0, 60);
    const country = String(req.query.country || 'Tunisia').slice(0, 60);
    const url = `https://api.aladhan.com/v1/timingsByCity?city=${encodeURIComponent(city)}&country=${encodeURIComponent(country)}&method=18`;
    const response = await fetch(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) {
      return res.status(502).json({ available: false, error: 'Prayer times service unavailable.' });
    }
    const payload = await response.json() as {
      data?: {
        timings?: Record<string, string>;
        date?: { readable?: string; hijri?: { day?: string; month?: { number?: number; ar?: string; en?: string }; year?: string } };
      };
    };
    const timings = payload.data?.timings;
    if (!timings) {
      return res.status(502).json({ available: false, error: 'Prayer timings missing.' });
    }
    const hijri = payload.data?.date?.hijri;
    return res.json({
      available: true,
      city,
      readableDate: payload.data?.date?.readable || '',
      hijriDate: hijri ? `${hijri.day} ${hijri.month?.ar || hijri.month?.en || ''} ${hijri.year}` : '',
      hijriMonthNumber: hijri?.month?.number ?? 0,
      isRamadan: hijri?.month?.number === 9,
      timings: {
        Imsak: timings.Imsak || '',
        Fajr: timings.Fajr || '',
        Dhuhr: timings.Dhuhr || '',
        Asr: timings.Asr || '',
        Maghrib: timings.Maghrib || '',
        Isha: timings.Isha || '',
      },
      source: 'Aladhan',
    });
  } catch (err: unknown) {
    console.error('[DARNA CHEF /api/prayer-times error]', err instanceof Error ? err.message : err);
    return res.status(503).json({ available: false, error: 'Prayer times service unreachable.' });
  }
});

// Return JSON 404 for unknown API routes (never fall through to SPA index.html)
app.all('/api/*', (_req, res) => {
  res.status(404).json({ error: 'NOT_FOUND', message: 'API endpoint not found.' });
});

// Serve frontend
async function startServer() {
  if (!isProd) {
    process.env.DISABLE_HMR = 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: null,
      },
      appType: 'spa',
    });

    // Vite 8 injects /@vite/client even in middlewareMode with hmr: false, which
    // attempts a WebSocket to port 24678 inside the reverse-proxied preview iframe.
    // Serve a WebSocket-free shim with identical exports so styles & modules work cleanly.
    app.get('/@vite/client', (_req, res) => {
      res.setHeader('Cache-Control', 'no-store');
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url) return url;
  const sep = url.includes('?') ? '&' : '?';
  return url + sep + queryToInject;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  const activeLiveByIp = new Map<string, number>();

  server.on('upgrade', (req, socket, head) => {
    const pathname = (req.url || '').split('?')[0];
    if (pathname !== '/api/chef/live') {
      // Do not intercept unrelated upgrade requests
      return;
    }

    const origin = (req.headers.origin || '').replace(/\/+$/, '');
    if (origin && !isAllowedOrigin(origin, req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\nContent-Type: text/plain\r\n\r\nOrigin not allowed');
      socket.destroy();
      return;
    }

    const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'local')
      .split(',')[0]
      .trim();
    const count = activeLiveByIp.get(clientIp) || 0;
    if (count >= 4) {
      socket.write('HTTP/1.1 429 Too Many Requests\r\nContent-Type: text/plain\r\n\r\nToo many live sessions');
      socket.destroy();
      return;
    }

    liveWss.handleUpgrade(req, socket, head, (ws) => {
      liveWss.emit('connection', ws, req, clientIp);
    });
  });

  liveWss.on('connection', (clientWs: WebSocket, _req: http.IncomingMessage, clientIp: string) => {
    const ipKey = clientIp || 'local';
    activeLiveByIp.set(ipKey, (activeLiveByIp.get(ipKey) || 0) + 1);

    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let wsAuth: { uid: string; token: string } | null = null;
    let wsRecipeCatalog: RecipeSummaryForMatch[] = [];
    let wsHouseholdSize = 4;
    let isStarting = false;
    let closed = false;
    let idleTimer: NodeJS.Timeout | null = null;

    const sendSafe = (obj: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(obj));
        } catch {
          // ignore send errors on closing socket
        }
      }
    };

    const resetIdleTimer = () => {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        sendSafe({ type: 'closed', reason: 'idle_timeout' });
        clientWs.close();
      }, 10 * 60 * 1000);
    };

    const closeGeminiSession = () => {
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // ignore
        }
        liveSession = null;
      }
    };

    const keepAliveTimer = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.ping();
        } catch {
          // ignore
        }
      }
    }, 25_000);

    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearInterval(keepAliveTimer);
      if (idleTimer) {
        clearTimeout(idleTimer);
        idleTimer = null;
      }
      closeGeminiSession();
      const remaining = (activeLiveByIp.get(ipKey) || 1) - 1;
      if (remaining <= 0) activeLiveByIp.delete(ipKey);
      else activeLiveByIp.set(ipKey, remaining);
    };

    resetIdleTimer();

    clientWs.on('message', async (raw) => {
      resetIdleTimer();
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');

      if (type === 'auth_refresh' && typeof msg.authToken === 'string') {
        const verified = await verifyFirebaseIdToken(`Bearer ${msg.authToken}`);
        if (verified) {
          wsAuth = { uid: verified.uid, token: msg.authToken.trim() };
        }
        return;
      }

      if (type === 'start') {
        if (isStarting || liveSession) return;
        const liveAi = getGeminiAudioClient();
        if (!liveAi) {
          sendSafe({
            type: 'error',
            code: 'GEMINI_NOT_CONFIGURED',
            message: 'Real-time voice requires GEMINI_API_KEY configured on the server.',
          });
          return;
        }
        isStarting = true;
        try {
          if (typeof msg.authToken === 'string' && msg.authToken.trim()) {
            const verified = await verifyFirebaseIdToken(`Bearer ${msg.authToken.trim()}`);
            if (verified) {
              wsAuth = { uid: verified.uid, token: msg.authToken.trim() };
            }
          }
          if (msg.recipeCatalog) {
            wsRecipeCatalog = sanitizeRecipeCatalog(msg.recipeCatalog);
          }
          const profileCtx =
            msg.profileContext && typeof msg.profileContext === 'object'
              ? (msg.profileContext as LiveSessionInitPayload['profileContext'])
              : undefined;
          wsHouseholdSize = Number(profileCtx?.householdSize) || 4;

          const initPayload: LiveSessionInitPayload = {
            language: typeof msg.language === 'string' ? msg.language : 'fr',
            chefName: typeof msg.chefName === 'string' ? msg.chefName : 'Haya',
            pace: msg.pace === 'slow' || msg.pace === 'fast' ? msg.pace : 'normal',
            profileContext: profileCtx,
            activeRecipe:
              msg.activeRecipe && typeof msg.activeRecipe === 'object'
                ? (msg.activeRecipe as LiveRecipePayload)
                : null,
          };

          const session = await liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } },
              },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              tools: [{ functionDeclarations: LIVE_COOKING_TOOLS }],
              systemInstruction: buildHayaLiveSystemInstruction(initPayload),
            },
            callbacks: {
              onmessage: (message: LiveServerMessage) => {
                if (closed) return;
                const sc = message.serverContent;
                if (sc?.inputTranscription?.text) {
                  sendSafe({ type: 'input_transcript', text: sc.inputTranscription.text });
                }
                if (sc?.outputTranscription?.text) {
                  sendSafe({ type: 'output_transcript', text: sc.outputTranscription.text });
                }
                for (const part of sc?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    sendSafe({ type: 'audio', data: part.inlineData.data });
                  }
                }
                if (sc?.interrupted) {
                  sendSafe({ type: 'interrupted' });
                }
                if (sc?.turnComplete) {
                  sendSafe({ type: 'turn_complete' });
                }
                for (const call of message.toolCall?.functionCalls ?? []) {
                  const safeName = String(call.name || '');
                  const safeArgs = (call.args && typeof call.args === 'object' ? call.args : {}) as Record<string, unknown>;
                  if (PANTRY_TOOL_NAMES.has(safeName)) {
                    void (async () => {
                      let resultPayload: Record<string, unknown>;
                      if (!wsAuth) {
                        resultPayload = {
                          ok: false,
                          error: 'AUTH_REQUIRED',
                          message: 'User is not signed in. Politely ask them to sign in with Google to access or update their saved Firestore pantry.',
                        };
                      } else {
                        try {
                          const out = await executePantryTool(wsAuth.uid, wsAuth.token, safeName, safeArgs, {
                            recipeCatalog: wsRecipeCatalog,
                            householdSize: wsHouseholdSize,
                          });
                          resultPayload = out.result;
                          if (out.pantry) {
                            sendSafe({ type: 'pantry_updated', pantry: out.pantry, receipt: out.receipt });
                          }
                        } catch (pErr) {
                          resultPayload = {
                            ok: false,
                            error: 'FIRESTORE_ERROR',
                            message: pErr instanceof Error ? pErr.message : 'Firestore operation failed.',
                          };
                        }
                      }
                      if (liveSession && call.id && safeName) {
                        try {
                          liveSession.sendToolResponse({
                            functionResponses: [
                              {
                                id: call.id,
                                name: safeName,
                                response: resultPayload,
                              },
                            ],
                          });
                        } catch {
                          // ignore
                        }
                      }
                    })();
                    continue;
                  }

                  sendSafe({ type: 'tool_action', name: safeName, args: safeArgs });
                  if (liveSession && call.id && safeName) {
                    try {
                      liveSession.sendToolResponse({
                        functionResponses: [
                          {
                            id: call.id,
                            name: safeName,
                            response: { result: 'ok' },
                          },
                        ],
                      });
                    } catch {
                      // ignore
                    }
                  }
                }
              },
              onerror: (e) => {
                console.error('[DARNA CHEF Live API error]', e?.message || e);
                sendSafe({
                  type: 'error',
                  code: 'LIVE_UPSTREAM_ERROR',
                  message: 'Live voice session encountered a connection issue.',
                });
              },
              onclose: () => {
                liveSession = null;
                if (!closed) {
                  sendSafe({ type: 'closed', reason: 'upstream_closed' });
                  try {
                    clientWs.close(1011, 'upstream_closed');
                  } catch {
                    // ignore
                  }
                }
              },
            },
          });

          if (closed) {
            session.close();
            return;
          }
          liveSession = session;
          sendSafe({ type: 'ready' });
        } catch (err) {
          console.error('[DARNA CHEF Live connect failed]', err instanceof Error ? err.message : err);
          sendSafe({
            type: 'error',
            code: 'LIVE_CONNECT_FAILED',
            message: 'Unable to start real-time voice session right now.',
          });
        } finally {
          isStarting = false;
        }
        return;
      }

      if (type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0 && msg.data.length < 80_000) {
        if (!liveSession) return;
        try {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' },
          });
        } catch {
          // ignore if session closing
        }
        return;
      }

      if (type === 'text' && typeof msg.text === 'string' && msg.text.trim().length > 0) {
        if (!liveSession) return;
        try {
          liveSession.sendRealtimeInput({ text: msg.text.trim().slice(0, 1200) });
        } catch {
          // ignore
        }
        return;
      }

      if (type === 'context_update') {
        if (!liveSession) return;
        try {
          const updatePayload: LiveSessionInitPayload = {
            language: typeof msg.language === 'string' ? msg.language : 'fr',
            chefName: typeof msg.chefName === 'string' ? msg.chefName : 'Haya',
            pace: msg.pace === 'slow' || msg.pace === 'fast' ? msg.pace : 'normal',
            profileContext:
              msg.profileContext && typeof msg.profileContext === 'object'
                ? (msg.profileContext as LiveSessionInitPayload['profileContext'])
                : undefined,
            activeRecipe:
              msg.activeRecipe && typeof msg.activeRecipe === 'object'
                ? (msg.activeRecipe as LiveRecipePayload)
                : null,
          };
          liveSession.sendContextUpdate({
            systemInstruction: buildHayaLiveSystemInstruction(updatePayload),
          });
        } catch {
          // ignore if context update fails
        }
        return;
      }

      if (type === 'stop') {
        closeGeminiSession();
        sendSafe({ type: 'closed', reason: 'client_stopped' });
      }
    });

    clientWs.on('close', cleanup);
    clientWs.on('error', cleanup);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`DARNA CHEF server running on http://localhost:${PORT}`);
  });
}

startServer();
