import React, { useMemo, useState } from 'react';
import { Check, PackagePlus, Plus, Share2, Trash2 } from 'lucide-react';
import { RecipeIngredient, ShoppingItem, Unit, UserProfile } from '../types';
import { getTranslations } from '../i18n/translations';
import { normalizeIngredientKey } from '../lib/calculations';

interface ShoppingViewProps {
  profile: UserProfile;
  items: ShoppingItem[];
  onAddManual: (item: Omit<ShoppingItem, 'id' | 'purchased' | 'addedToPantry'>) => void;
  onUpdateQty: (itemId: string, qty: number) => void;
  onTogglePurchased: (itemId: string) => void;
  onConfirmMoveToPantry: (item: ShoppingItem) => void;
  onDeleteItem: (itemId: string) => void;
  onClearPurchased: () => void;
}

const UNITS: Unit[] = ['g', 'kg', 'ml', 'l', 'piece', 'pack', 'tbsp', 'tsp', 'cup'];
const CATS: RecipeIngredient['category'][] = ['produce', 'meat', 'dairy', 'pantry', 'spices', 'bakery', 'beverages'];

export const ShoppingView: React.FC<ShoppingViewProps> = ({
  profile,
  items,
  onAddManual,
  onUpdateQty,
  onTogglePurchased,
  onConfirmMoveToPantry,
  onDeleteItem,
  onClearPurchased,
}) => {
  const t = getTranslations(profile.language);
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [unit, setUnit] = useState<Unit>('kg');
  const [category, setCategory] = useState<RecipeIngredient['category']>('produce');
  const [feedback, setFeedback] = useState<string | null>(null);

  const pending = useMemo(() => items.filter((i) => !i.purchased), [items]);
  const purchased = useMemo(() => items.filter((i) => i.purchased), [items]);

  const groupedPending = useMemo(() => {
    const map = new Map<string, ShoppingItem[]>();
    for (const item of pending) {
      const list = map.get(item.category) || [];
      list.push(item);
      map.set(item.category, list);
    }
    return Array.from(map.entries());
  }, [pending]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onAddManual({
      name: clean,
      normalizedKey: normalizeIngredientKey(clean),
      quantity: Math.max(0.1, qty),
      unit,
      category,
      sourceRecipeIds: [],
    });
    setName('');
    setQty(1);
  };

  const handleShare = async () => {
    const text = pending
      .map((i) => `• ${i.name} — ${i.quantity} ${t.units[i.unit]}`)
      .join('\n');
    const full = `${t.brandName} · ${t.shopping.title}\n\n${text}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: t.shopping.title, text: full });
      } else {
        await navigator.clipboard.writeText(full);
        setFeedback(t.shopping.copied);
        window.setTimeout(() => setFeedback(null), 2600);
      }
    } catch {
      try {
        await navigator.clipboard.writeText(full);
        setFeedback(t.shopping.copied);
        window.setTimeout(() => setFeedback(null), 2600);
      } catch {
        // ignore
      }
    }
  };

  return (
    <div className="space-y-6 pb-8 dc-fade-up">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">{t.shopping.title}</h1>
          <p className="text-sm text-[#52625B]">{t.shopping.subtitle}</p>
        </div>
        {pending.length > 0 && (
          <button
            type="button"
            onClick={handleShare}
            className="min-h-[44px] px-4 rounded-xl bg-white border border-[#C6973B] text-[#0A3D2E] text-xs font-semibold inline-flex items-center gap-2 hover:bg-[#FAF7F0]"
          >
            <Share2 className="w-4 h-4" />
            <span>{t.shopping.shareList}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div role="status" className="rounded-xl bg-[#115E46] text-white text-xs font-medium px-4 py-2.5">
          {feedback}
        </div>
      )}

      {/* Manual Add Form */}
      <form onSubmit={handleAdd} className="rounded-2xl bg-white border border-[#E5DECB] p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.shopping.addPlaceholder}
          className="sm:col-span-5 min-h-[44px] px-3.5 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
        />
        <input
          type="number"
          step="0.1"
          min="0.1"
          value={qty}
          onChange={(e) => setQty(Number(e.target.value) || 1)}
          aria-label={t.shopping.qty}
          className="sm:col-span-2 min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm tabular-nums"
        />
        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value as Unit)}
          aria-label={t.shopping.unit}
          className="sm:col-span-2 min-h-[44px] px-2 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm"
        >
          {UNITS.map((u) => (
            <option key={u} value={u}>{t.units[u]}</option>
          ))}
        </select>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as RecipeIngredient['category'])}
          aria-label={t.shopping.category}
          className="sm:col-span-2 min-h-[44px] px-2 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs"
        >
          {CATS.map((c) => (
            <option key={c} value={c}>{t.categories[c]}</option>
          ))}
        </select>
        <button
          type="submit"
          className="sm:col-span-1 min-h-[44px] rounded-xl bg-[#0A3D2E] text-white flex items-center justify-center hover:bg-[#115E46]"
          aria-label={t.shopping.addBtn}
        >
          <Plus className="w-5 h-5" />
        </button>
      </form>

      {/* Rule Notice: Marking purchased does NOT auto-update pantry */}
      <p className="text-xs text-[#52625B] px-1">{t.shopping.noteNoAutoPantry}</p>

      {/* Pending Items Grouped by Category */}
      {items.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#E5DECB] p-10 text-center text-sm text-[#52625B]">
          {t.shopping.empty}
        </div>
      ) : (
        <div className="space-y-5">
          {groupedPending.map(([cat, list]) => (
            <section key={cat} className="rounded-2xl bg-white border border-[#E5DECB] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F3EEE3] text-xs font-semibold text-[#0A3D2E]">
                {t.categories[cat as RecipeIngredient['category']] || cat} ({list.length})
              </div>
              <ul className="divide-y divide-[#F3EEE3]">
                {list.map((item) => (
                  <li key={item.id} className="px-4 py-3 flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onTogglePurchased(item.id)}
                      aria-label="Mark purchased"
                      className="w-7 h-7 rounded-lg border-2 border-[#0A3D2E]/40 flex items-center justify-center hover:border-[#0A3D2E] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-[#13221C] truncate">{item.name}</div>
                      {item.sourceRecipeIds.length > 0 && (
                        <div className="text-[11px] text-[#52625B] tabular-nums">
                          {t.shopping.sources(item.sourceRecipeIds.length)}
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="number"
                        step="0.1"
                        min="0.1"
                        value={item.quantity}
                        onChange={(e) => onUpdateQty(item.id, Math.max(0.1, Number(e.target.value) || 0.1))}
                        className="w-16 min-h-[36px] px-2 text-center rounded-lg border border-[#E5DECB] text-xs font-semibold tabular-nums"
                      />
                      <span className="text-xs text-[#52625B] min-w-[28px]">{t.units[item.unit]}</span>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#52625B] hover:text-[#9C381F]"
                        aria-label="Delete item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}

          {/* Purchased Items with explicit "Confirm & Add to Pantry" */}
          {purchased.length > 0 && (
            <section className="rounded-2xl bg-white border border-[#E5DECB] overflow-hidden">
              <div className="px-4 py-2.5 bg-[#F3EEE3] flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#52625B]">
                  {t.shopping.purchasedTitle} ({purchased.length})
                </span>
                <button
                  type="button"
                  onClick={onClearPurchased}
                  className="text-xs font-semibold text-[#9C381F] hover:underline"
                >
                  {t.shopping.clearPurchased}
                </button>
              </div>
              <ul className="divide-y divide-[#F3EEE3]">
                {purchased.map((item) => (
                  <li key={item.id} className="px-4 py-3 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onTogglePurchased(item.id)}
                      className="w-7 h-7 rounded-lg bg-[#115E46] text-white flex items-center justify-center shrink-0"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <div className="flex-1 min-w-[140px]">
                      <div className="text-sm text-[#52625B] line-through">{item.name}</div>
                      <div className="text-xs text-[#52625B] tabular-nums">
                        {item.quantity} {t.units[item.unit]}
                      </div>
                    </div>
                    {item.addedToPantry ? (
                      <span className="text-xs font-medium text-[#115E46] px-2">
                        ✓ {t.shopping.addedToPantry}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onConfirmMoveToPantry(item)}
                        className="min-h-[38px] px-3 rounded-xl border border-[#115E46] text-[#115E46] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#115E46]/10"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        <span>{t.shopping.addToPantryBtn}</span>
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
