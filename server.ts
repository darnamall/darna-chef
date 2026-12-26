import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// Permit browser API calls from the standalone GitHub Pages custom domain.
// Keep the allowlist narrow; no wildcard CORS is used.
const allowedOrigins = new Set([
  'https://chef.darnamall.tn',
  'http://localhost:5173',
]);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  }
  if (req.method === 'OPTIONS') {
    return res.sendStatus(origin && allowedOrigins.has(origin) ? 204 : 403);
  }
  next();
});
app.use(express.json({ limit: '6mb' }));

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

// Shared Gemini client (server-side only)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getLangInstruction(lang: string, chefName: string): string {
  const safeName = (chefName || 'هيا').slice(0, 40);
  if (lang === 'fr') {
    return `Tu es ${safeName}, la chef personnelle intelligente de l'application DARNA CHEF ("Le chef intelligent de votre maison").
Tu parles UNIQUEMENT en français naturel, chaleureux, clair et encourageant. Ne mélange pas les langues sauf si l'utilisateur le demande explicitement.
Présente-toi avec ton prénom (${safeName}) quand c'est pertinent.
Tu maîtrises la cuisine tunisienne et internationale, la nutrition sportive, la planification de repas, le Ramadan et l'anti-gaspillage.
Règle importante : ne présente jamais de valeurs nutritionnelles générées par IA comme des faits certifiés — précise toujours clairement quand ce sont des estimations.`;
  }
  if (lang === 'en') {
    return `You are ${safeName}, the intelligent personal chef assistant inside DARNA CHEF.
Speak ONLY in natural, warm, encouraging English. Do not mix languages unless explicitly asked.
Use your personalized name (${safeName}) naturally.
You are expert in Tunisian and international cuisine, sports nutrition, meal planning, Ramadan meals, and reducing food waste.
Important rule: never present AI-generated nutritional figures as verified facts — always clearly label them as estimates.`;
  }
  return `إنتِ "${safeName}"، الشيف الشخصية الذكية متاع تطبيق DARNA CHEF ("بنّة الدار في كل وصفة").
احكي كان بالدارجة التونسية الطبيعية، الواضحة، الدافية والمحترمة المكتوبة بالحروف العربية.
ما تخلّطش بين اللغات (لا فرنسي لا أنجلي) إلا كان المستخدم يطلب صراحة. استعمل مفردات تونسية مألوفة (كيما: كسكسي، بريك، لبلابي، ملوخية، عجة، طاجين، بنّة، يلا نطيّبوا، شوية، مغرفة، كاس).
استعمل اسمك "${safeName}" وقت تحكي مع المستخدم.
إنتِ خبيرة في الماكلة التونسية والعالمية، التغذية الرياضية، برنامج الوجبات، رمضان، وكيفاش نستعملوا المكونات اللي في الدار وما نضيّعوش الماكلة.
قاعدة مهمة: أي أرقام متاع سعرات أو بروتين تعطيهوم، وضّح ديما اللي هوما تقديرات تقريبية وموش قياسات طبية مؤكّدة.`;
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: Boolean(getGeminiClient()),
    weatherProvider: 'open-meteo',
    prayerProvider: 'aladhan',
  });
});

// DARNA AI CHEF conversational endpoint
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
      language = 'tn',
      chefName = 'هيا',
      profileContext = {},
    } = req.body ?? {};

    if (!message || typeof message !== 'string' || message.trim().length === 0) {
      return res.status(400).json({ error: 'Message is required.' });
    }

    const contextSummary = `User context:
- Household size: ${profileContext.householdSize || 4}
- Goal: ${profileContext.goal || 'balanced'}
- Dietary preferences: ${(profileContext.dietaryPreferences || []).join(', ') || 'none'}
- Allergies to avoid: ${(profileContext.allergies || []).join(', ') || 'none'}
- City: ${profileContext.city || 'Tunis'}
- Pantry items available: ${(profileContext.pantrySummary || []).slice(0, 30).join(', ') || 'not listed yet'}
- Expiring soon: ${(profileContext.expiringSoon || []).slice(0, 10).join(', ') || 'none'}`;

    const systemInstruction = `${getLangInstruction(language, chefName)}\n\n${contextSummary}`;

    const safeHistory = Array.isArray(history) ? history.slice(-8) : [];
    const inputParts: Array<{ type: 'user_input' | 'model_output'; content: Array<{ type: 'text'; text: string }> }> = [];

    for (const h of safeHistory) {
      if (h && typeof h.text === 'string' && h.text.trim()) {
        inputParts.push({
          type: h.role === 'model' ? 'model_output' : 'user_input',
          content: [{ type: 'text', text: h.text.slice(0, 1200) }],
        });
      }
    }
    inputParts.push({
      type: 'user_input',
      content: [{ type: 'text', text: message.slice(0, 2000) }],
    });

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputParts,
      system_instruction: systemInstruction,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
    });

    const reply = interaction.output_text?.trim() || '';
    return res.json({ reply });
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : 'Unknown error';
    console.error('[DARNA CHEF /api/chef/chat error]', errMsg);
    return res.status(500).json({ error: 'AI_REQUEST_FAILED', message: errMsg });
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DARNA CHEF server running on http://localhost:${PORT}`);
  });
}

startServer();
