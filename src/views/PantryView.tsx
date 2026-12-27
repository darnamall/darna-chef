import React, { useMemo, useState } from 'react';
import { History, Minus, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  PantryItem,
  PantryTransaction,
  ProposedPantryChange,
  RecipeIngredient,
  Unit,
  UserProfile,
} from '../types';
import { getTranslations } from '../i18n/translations';
import { daysUntilExpiration, normalizeIngredientKey } from '../lib/calculations';
import { ApiError, apiRequest } from '../lib/api';

interface PantryViewProps {
  profile: UserProfile;
  items: PantryItem[];
  transactions: PantryTransaction[];
  onAddItem: (item: Omit<PantryItem, 'id'>) => void;
  onAdjustItem: (item: PantryItem, delta: number, txType: PantryTransaction['type'], note?: string) => void;
  onDeleteItem: (itemId: string) => void;
  onApplyProposedChanges: (changes: ProposedPantryChange[]) => void;
}

const UNITS: Unit[] = ['g', 'kg', 'ml', 'l', 'piece', 'pack', 'tbsp', 'tsp', 'cup'];
const CATS: RecipeIngredient['category'][] = ['produce', 'meat', 'dairy', 'pantry', 'spices', 'bakery', 'beverages'];

export const PantryView: React.FC<PantryViewProps> = ({
  profile,
  items,
  transactions,
  onAddItem,
  onAdjustItem,
  onDeleteItem,
  onApplyProposedChanges,
}) => {
  const t = getTranslations(profile.language);
  const [tab, setTab] = useState<'items' | 'history'>('items');
  const [name, setName] = useState('');
  const [qty, setQty] = useState(1);
  const [unit, setUnit] = useState<Unit>('kg');
  const [category, setCategory] = useState<RecipeIngredient['category']>('produce');
  const [expDate, setExpDate] = useState('');

  // Natural language consumption parser state
  const [nlInput, setNlInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [nlError, setNlError] = useState<string | null>(null);
  const [proposed, setProposed] = useState<{ summary: string; changes: ProposedPantryChange[] } | null>(null);

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => {
      const da = daysUntilExpiration(a.expirationDate) ?? 9999;
      const db = daysUntilExpiration(b.expirationDate) ?? 9999;
      return da - db;
    });
  }, [items]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = name.trim();
    if (!clean) return;
    onAddItem({
      name: clean,
      normalizedKey: normalizeIngredientKey(clean),
      quantity: Math.max(0.1, qty),
      unit,
      category,
      expirationDate: expDate || undefined,
    });
    setName('');
    setQty(1);
    setExpDate('');
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlInput.trim() || analyzing) return;
    setAnalyzing(true);
    setNlError(null);
    setProposed(null);
    try {
      const data = await apiRequest<{ summary?: string; changes?: ProposedPantryChange[] }>(
        '/api/chef/parse-pantry',
        {
          method: 'POST',
          timeoutMs: 25000,
          body: {
            text: nlInput.trim(),
            language: profile.language,
            currentPantry: items.map((i) => ({ id: i.id, name: i.name, quantity: i.quantity, unit: i.unit })),
          },
        }
      );
      setProposed({ summary: data.summary || '', changes: Array.isArray(data.changes) ? data.changes : [] });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'GEMINI_NOT_CONFIGURED') {
        setNlError(t.chef.aiUnavailable);
      } else if (err instanceof ApiError) {
        setNlError(err.message || t.chef.aiUnavailable);
      } else {
        setNlError(t.chef.aiUnavailable);
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const txTypeLabel = (type: PantryTransaction['type']) => {
    switch (type) {
      case 'purchase': return t.pantry.txPurchase;
      case 'cook_deduct': return t.pantry.txCook;
      case 'manual_add': return t.pantry.txAdd;
      case 'manual_deduct': return t.pantry.txDeduct;
      default: return t.pantry.txCorrection;
    }
  };

  return (
    <div className="space-y-6 pb-8 dc-fade-up">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A3D2E]">{t.pantry.title}</h1>
        <p className="text-sm text-[#52625B]">{t.pantry.subtitle}</p>
      </div>

      {/* Natural-Language Consumption Box */}
      <section className="rounded-2xl bg-[#0A3D2E] text-[#FAF7F0] p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#DFB968]">
          <Sparkles className="w-4 h-4" />
          <span>{t.pantry.quickConsumeTitle}</span>
        </div>
        <p className="text-xs text-[#FAF7F0]/80">{t.pantry.quickConsumeHint}</p>
        <form onSubmit={handleAnalyze} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={nlInput}
            onChange={(e) => setNlInput(e.target.value)}
            placeholder={t.pantry.quickConsumePlaceholder}
            className="flex-1 min-h-[46px] px-4 rounded-xl bg-[#06291F] border border-[#DFB968]/30 text-sm text-[#FAF7F0] placeholder:text-[#FAF7F0]/50 focus:outline-none focus:border-[#DFB968]"
          />
          <button
            type="submit"
            disabled={!nlInput.trim() || analyzing}
            className="min-h-[46px] px-5 rounded-xl bg-[#DFB968] text-[#06291F] font-bold text-sm whitespace-nowrap disabled:opacity-40"
          >
            {analyzing ? t.chef.thinking : t.pantry.analyzeBtn}
          </button>
        </form>
        {nlError && <p className="text-xs text-[#F5CB5C]">{nlError}</p>}

        {/* Review Proposed Changes BEFORE Applying */}
        {proposed && (
          <div className="rounded-2xl bg-[#FAF7F0] text-[#13221C] p-4 space-y-3">
            <h3 className="font-semibold text-sm text-[#0A3D2E]">{t.pantry.reviewTitle}</h3>
            {proposed.summary && <p className="text-xs text-[#52625B]">{proposed.summary}</p>}
            <ul className="divide-y divide-[#E5DECB]">
              {proposed.changes.map((c, idx) => (
                <li key={idx} className="py-2 flex items-center justify-between text-sm">
                  <span>{c.ingredientName}</span>
                  <span className={`font-semibold tabular-nums ${c.action === 'deduct' ? 'text-[#9C381F]' : 'text-[#115E46]'}`}>
                    {c.action === 'deduct' ? '−' : '+'}{c.quantity} {t.units[c.unit]} ({c.action === 'deduct' ? t.pantry.deductLabel : t.pantry.addLabel})
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  onApplyProposedChanges(proposed.changes);
                  setProposed(null);
                  setNlInput('');
                }}
                disabled={proposed.changes.length === 0}
                className="min-h-[44px] px-5 rounded-xl bg-[#0A3D2E] text-white text-xs font-semibold disabled:opacity-40"
              >
                {t.pantry.confirmChanges}
              </button>
              <button
                type="button"
                onClick={() => setProposed(null)}
                className="min-h-[44px] px-4 rounded-xl bg-[#F3EEE3] text-[#0A3D2E] text-xs font-medium"
              >
                {t.pantry.cancel}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Tabs: Stock vs History */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F3EEE3]">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold ${
              tab === 'items' ? 'bg-white text-[#0A3D2E] shadow-sm' : 'text-[#52625B]'
            }`}
          >
            {t.pantry.tabItems} ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 ${
              tab === 'history' ? 'bg-white text-[#0A3D2E] shadow-sm' : 'text-[#52625B]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{t.pantry.tabHistory}</span>
          </button>
        </div>
        <p className="text-xs text-[#52625B]">{t.pantry.ruleNotice}</p>
      </div>

      {tab === 'items' ? (
        <div className="space-y-5">
          {/* Add Item Form */}
          <form onSubmit={handleAdd} className="rounded-2xl bg-white border border-[#E5DECB] p-4 grid grid-cols-1 sm:grid-cols-12 gap-2.5">
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.pantry.namePlaceholder}
              className="sm:col-span-3 min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm"
            />
            <input
              type="number"
              step="0.1"
              min="0.1"
              value={qty}
              onChange={(e) => setQty(Number(e.target.value) || 1)}
              className="sm:col-span-2 min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm tabular-nums"
            />
            <select
              value={unit}
              onChange={(e) => setUnit(e.target.value as Unit)}
              className="sm:col-span-1 min-h-[44px] px-2 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs"
            >
              {UNITS.map((u) => <option key={u} value={u}>{t.units[u]}</option>)}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as RecipeIngredient['category'])}
              className="sm:col-span-2 min-h-[44px] px-2 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs"
            >
              {CATS.map((c) => <option key={c} value={c}>{t.categories[c]}</option>)}
            </select>
            <input
              type="date"
              value={expDate}
              onChange={(e) => setExpDate(e.target.value)}
              aria-label={t.pantry.expDate}
              className="sm:col-span-2 min-h-[44px] px-2 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-xs tabular-nums"
            />
            <button
              type="submit"
              className="sm:col-span-2 min-h-[44px] rounded-xl bg-[#0A3D2E] text-white text-xs font-semibold hover:bg-[#115E46]"
            >
              {t.pantry.addIngredient}
            </button>
          </form>

          {sortedItems.length === 0 ? (
            <div className="rounded-2xl bg-white border border-[#E5DECB] p-10 text-center text-sm text-[#52625B]">
              {t.pantry.empty}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {sortedItems.map((item) => {
                const daysLeft = daysUntilExpiration(item.expirationDate);
                const isExpired = daysLeft !== null && daysLeft < 0;
                const isSoon = daysLeft !== null && daysLeft >= 0 && daysLeft <= 4;
                const step = item.unit === 'g' || item.unit === 'ml' ? 100 : item.unit === 'kg' || item.unit === 'l' ? 0.5 : 1;

                return (
                  <div key={item.id} className="rounded-2xl bg-white border border-[#E5DECB] p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <h3 className="font-semibold text-sm text-[#0A3D2E] truncate">{item.name}</h3>
                      <div className="text-xs text-[#52625B] flex items-center gap-1.5 flex-wrap">
                        <span>{t.categories[item.category]}</span>
                        {item.expirationDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className={`tabular-nums ${isExpired ? 'text-[#9C381F] font-semibold' : isSoon ? 'text-[#9C6812] font-semibold' : ''}`}>
                              {isExpired ? t.pantry.expired : isSoon ? `${t.pantry.expiringSoon} (${daysLeft}d)` : item.expirationDate}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onAdjustItem(item, -step, 'manual_deduct')}
                        className="w-9 h-9 rounded-lg bg-[#F3EEE3] text-[#0A3D2E] flex items-center justify-center hover:bg-[#E5DECB]"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="min-w-[60px] text-center text-sm font-bold text-[#0A3D2E] tabular-nums">
                        {Math.round(item.quantity * 100) / 100} {t.units[item.unit]}
                      </span>
                      <button
                        type="button"
                        onClick={() => onAdjustItem(item, step, 'manual_add')}
                        className="w-9 h-9 rounded-lg bg-[#F3EEE3] text-[#0A3D2E] flex items-center justify-center hover:bg-[#E5DECB]"
                        aria-label="Increase quantity"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteItem(item.id)}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-[#52625B] hover:text-[#9C381F]"
                        aria-label="Delete item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <section className="rounded-2xl bg-white border border-[#E5DECB] overflow-hidden">
          {transactions.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#52625B]">{t.pantry.historyEmpty}</div>
          ) : (
            <ul className="divide-y divide-[#F3EEE3]">
              {transactions.map((tx) => (
                <li key={tx.id} className="px-4 py-3 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-[#0A3D2E] truncate">{tx.itemName}</div>
                    <div className="text-xs text-[#52625B]">
                      {txTypeLabel(tx.type)}{tx.note ? ` · ${tx.note}` : ''} · {tx.createdAt.slice(0, 10)}
                    </div>
                  </div>
                  <span className={`font-bold tabular-nums shrink-0 ${tx.delta < 0 ? 'text-[#9C381F]' : 'text-[#115E46]'}`}>
                    {tx.delta > 0 ? '+' : ''}{tx.delta} {t.units[tx.unit]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
};
