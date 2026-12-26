import { RecipeSuggestion } from '../types';

/**
 * Generates a personalized, copy-ready English repair prompt tailored to a specific
 * user recipe suggestion and DARNA CHEF's actual repository schema & architecture.
 * Stored with the suggestion; never auto-executed.
 */
export function generateRecipeRepairPrompt(
  suggestion: RecipeSuggestion,
  catalogCounts: { tunisian: number; international: number; photos: number }
): string {
  const analysis = suggestion.aiAnalysis;
  const missingItems: string[] = [];

  if (!suggestion.alternativeNames?.trim()) missingItems.push('Alternative / dialect / French / English names');
  if (!suggestion.regionInfo?.trim()) missingItems.push('Verified regional origin or governorate association (do not invent)');
  if (!suggestion.description?.trim()) missingItems.push('Authentic trilingual description (tn, fr, en)');
  if (!suggestion.ingredients?.trim()) missingItems.push('Complete ingredient list with realistic quantities and allowed units');
  if (!suggestion.instructions?.trim()) missingItems.push('Complete step-by-step preparation instructions (tn, fr, en)');
  if (!suggestion.photoUrls?.length) missingItems.push('Verified reusable real food photograph (CC BY / CC BY-SA / CC0 / Public Domain)');
  missingItems.push('Verified prep time, cook time, difficulty, and serving size');
  missingItems.push('Evidence-based nutrition estimate (or explicitly null if reliable ingredient data is unavailable)');
  missingItems.push('Documented culinary source / reference');

  if (analysis?.missingInformation?.length) {
    for (const item of analysis.missingInformation) {
      if (!missingItems.some((m) => m.toLowerCase() === item.toLowerCase())) {
        missingItems.push(item);
      }
    }
  }

  const claimsToVerify = analysis?.claimsToVerify?.length
    ? analysis.claimsToVerify.map((c) => `- ${c}`).join('\n')
    : '- Verify whether this dish has a documented origin in a specific Tunisian governorate/town, is commonly associated with a region, or is prepared nationwide.\n- Verify all ingredient quantities, cooking times, and traditional variations.\n- Verify licensing, creator attribution, and exact dish match before adding any photograph.';

  const catalogMatchLines = analysis?.catalogMatches?.length
    ? analysis.catalogMatches.map((m) => `- \`${m.id}\` (${m.cuisine}): ${m.title} — ${m.reason}`).join('\n')
    : suggestion.duplicateOfRecipeId
    ? `- Linked existing recipe ID: \`${suggestion.duplicateOfRecipeId}\``
    : '- No confirmed duplicate match yet; perform full ID/title/synonym duplicate scan against `/src/data/recipes.ts`.';

  const photoLines = suggestion.photoUrls?.length
    ? suggestion.photoUrls.map((u) => `- ${u}`).join('\n')
    : '(None provided by user — search Wikimedia Commons or verified CC/CC0/PD sources only; leave `photo: null` if none exists.)';

  const altNamesText = [
    suggestion.alternativeNames?.trim() || '',
    analysis?.synonyms?.length ? `AI-noted possible variants (verify): ${analysis.synonyms.join(', ')}` : '',
  ]
    .filter(Boolean)
    .join('\n  ') || '(None provided)';

  const cuisineTarget =
    suggestion.cuisineHint === 'international'
      ? 'INTERNATIONAL_RECIPES (`/src/data/internationalRecipesB.ts` or next batch file)'
      : 'TUNISIAN_RECIPES (next modular file in `/src/data/tunisianRecipes*.ts`)';

  const reasonText = analysis?.isRegionalVariation
    ? 'Submitted as a potential regional variation needing verification and distinct documentation.'
    : analysis?.isDuplicateLikely
    ? `Potential duplicate of \`${analysis.duplicateCandidateId || 'existing entry'}\` — verify whether to merge synonyms or add a separate regional variant.`
    : 'Reported missing from the official DARNA CHEF catalog by a user search.';

  const prompt = `DARNA CHEF — OFFICIAL RECIPE ENCYCLOPEDIA REPAIR & INTEGRATION PROMPT
(Suggestion ID: ${suggestion.id} | Status: ${suggestion.status})

You are updating the existing DARNA CHEF application catalog (currently ${catalogCounts.tunisian} Tunisian + ${catalogCounts.international} international recipes, ${catalogCounts.photos} locally stored verified photographs).
Do NOT redesign the app, alter colors/navigation/auth/Firestore rules, or overwrite existing recipes.

================================================================
A. RECIPE IDENTIFICATION
================================================================
- Original recipe name: ${suggestion.originalName}
- Alternative / local names:
  ${altNamesText}
- Suggestion ID: ${suggestion.id}
- Cuisine target: ${suggestion.cuisineHint || 'unknown'} → integrate into ${cuisineTarget}
- User-reported region / locality: ${suggestion.regionInfo?.trim() || '(Not specified — do NOT invent)'}
- Why this task is needed: ${reasonText}
- Potential catalog matches / duplicates to inspect first:
${catalogMatchLines}

================================================================
B. EXISTING USER-SUBMITTED INFORMATION (UNVERIFIED USER INPUT)
================================================================
- Description:
  ${suggestion.description?.trim() || '(None submitted)'}
- Ingredients:
  ${suggestion.ingredients?.trim() || '(None submitted)'}
- Preparation instructions:
  ${suggestion.instructions?.trim() || '(None submitted)'}
- Optional photo references (verify rights before using — NEVER hotlink copyrighted images):
${photoLines}
- Personal / historical notes:
  ${suggestion.notes?.trim() || '(None submitted)'}
${suggestion.adminNotes?.trim() ? `- Owner admin notes:\n  ${suggestion.adminNotes.trim()}\n` : ''}
================================================================
C. MISSING OR INCOMPLETE INFORMATION TO RESEARCH & RESOLVE
================================================================
${missingItems.map((m) => `- ${m}`).join('\n')}

Claims requiring external verification:
${claimsToVerify}

================================================================
D. RESEARCH & VERIFICATION INSTRUCTIONS
================================================================
1. Research using reliable culinary references:
   - Authentic Tunisian culinary sources, regional cooking traditions, recognized cookbooks, and culinary archives.
   - Distinguish strictly between: \`originType: 'origin'\` (documented origin), \`'associated'\` (strongly associated), and \`'national'\` (widely prepared across Tunisia). Never invent origins.
   - Keep public governorate filters strictly within the 24 official governorates in \`/src/data/tunisiaGovernorates.ts\`; cite smaller towns/villages/islands inside the \`source\` string.
2. Nutrition:
   - Estimate \`nutritionPerServing\` only from reliable ingredient composition data (\`isEstimated: true\`, \`nutritionStatus: 'estimated'\`).
   - If data is insufficient, set \`nutritionPerServing: null\` and \`nutritionStatus: 'unavailable'\`. Never fabricate values.
3. Photography & Licensing:
   - Prefer Wikimedia Commons / CC BY / CC BY-SA / CC0 / Public Domain real photographs of the exact dish.
   - Download verified image locally to \`/public/images/dishes/<recipe-id>.jpg\` and register full metadata (\`sourceUrl\`, \`artist\`, \`license\`, \`licenseUrl\`, \`commonsFile\`, \`verified: true\`) in \`/src/data/verifiedPhotos.ts\`.
   - If NO properly licensed matching photograph exists, set \`photo: null\`. Never reuse unrelated photos or AI images.
4. Any fact that cannot be reliably verified MUST be explicitly marked \`verificationStatus: 'pending_review'\` and listed under Unverified Information in your final report.

================================================================
E. CATALOG INTEGRATION INSTRUCTIONS (DARNA CHEF SCHEMA)
================================================================
1. Inspect \`/src/types.ts\` (\`Recipe\` interface), \`/src/data/recipes.ts\`, and \`/src/lib/recipeSearch.ts\`.
2. Verify no duplicate ID, title, or identical regional variant already exists across all \`TUNISIAN_RECIPES\` and \`INTERNATIONAL_RECIPES\`.
3. Add the recipe following the exact \`Recipe\` TypeScript schema:
   - kebab-case unique \`id\`
   - complete trilingual \`title\`, \`description\`, \`steps\`, \`tips\`, \`equipment\`, \`mistakes\`, and ingredient names (\`tn\` Tunisian Derja in Arabic letters, \`fr\` natural French, \`en\` natural English — no mixed-language UI strings)
   - valid \`unit\` values ONLY: \`'g' | 'kg' | 'ml' | 'l' | 'piece' | 'pack' | 'tbsp' | 'tsp' | 'cup'\`
   - valid \`category\` values ONLY: \`'produce' | 'meat' | 'dairy' | 'pantry' | 'spices' | 'bakery' | 'beverages'\`
   - valid \`visualTheme\`, \`difficulty\`, \`weatherSuitability\`, \`categories\`, and boolean flags (\`isEveryday\`, \`isBread\`, \`isSeafood\`, \`isSweet\`, \`isSeasonal\`, etc.)
4. Register any new spelling/dialect/French/English synonym group in \`SYNONYM_GROUPS\` inside \`/src/lib/recipeSearch.ts\` so users can find it effortlessly.
5. Update the JSDoc count comment in the edited data file and preserve all existing recipes and IDs untouched.

================================================================
F. REQUIRED VALIDATION
================================================================
- Verify TypeScript types & schema compliance: \`npm run lint\` (\`tsc --noEmit\`).
- Verify zero duplicate recipe IDs, zero duplicate \`commonsFile\` photo entries, zero missing disk images, and valid \`governorateIds\` against the 24 governorates.
- Verify production build succeeds (\`npm run build\`).
- Test search discovery using Arabic/Derja, French, English, and spelling variants via \`searchRecipesSmart\`.
- Verify recipe detail rendering (including \`photo: null\` placeholder with dish name if no photo, and \`nutritionPerServing: null\` notice if unavailable).
- Confirm HTTP 200 for any newly added \`/images/dishes/<id>.jpg\` asset.

================================================================
G. REQUIRED OUTPUT IMPLEMENTATION REPORT
================================================================
Return a concise, honest final report containing:
1. Files created or modified.
2. Exact recipe ID and summary added/updated (or why it was marked duplicate).
3. Sources consulted (including exact image source URL, creator, and license, or \`photo: null\`).
4. Any unverified information or items marked \`pending_review\` / \`nutritionPerServing: null\`.
5. Validation tests performed and actual results.
6. Build & TypeScript check results.
7. Remaining issues or follow-up recommendations.

Reminder: Do NOT claim Firestore writes occurred for the bundled encyclopedia, and do NOT modify unrelated app features.`;

  return prompt;
}
