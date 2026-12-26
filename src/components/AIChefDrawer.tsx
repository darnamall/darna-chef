import React, { useEffect, useRef, useState } from 'react';
import { Mic, Send, X } from 'lucide-react';
import { ChatMessage, PantryItem, UserProfile } from '../types';
import { getTranslations } from '../i18n/translations';
import { BrandLogo } from './BrandLogo';
import { isExpiringSoon } from '../lib/calculations';
import { API_BASE_URL } from '../lib/api';

interface AIChefDrawerProps {
  isOpen: boolean;
  profile: UserProfile;
  pantry: PantryItem[];
  prefillPrompt?: string | null;
  onPrefillConsumed?: () => void;
  onClose: () => void;
}

export const AIChefDrawer: React.FC<AIChefDrawerProps> = ({
  isOpen,
  profile,
  pantry,
  prefillPrompt,
  onPrefillConsumed,
  onClose,
}) => {
  const t = getTranslations(profile.language);
  const chefName = profile.chefName || t.defaultChefName;

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'model',
      text: t.welcome.intro(chefName),
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{ ...prev[0], text: t.welcome.intro(chefName) }];
      }
      return prev;
    });
  }, [profile.language, chefName]);

  useEffect(() => {
    if (isOpen && prefillPrompt && prefillPrompt.trim()) {
      setInput(prefillPrompt.trim());
      onPrefillConsumed?.();
      window.setTimeout(() => inputRef.current?.focus(), 120);
    }
  }, [isOpen, prefillPrompt, onPrefillConsumed]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  if (!isOpen) return null;

  const sendMessage = async (textToSend: string) => {
    const clean = textToSend.trim();
    if (!clean || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: clean,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/api/chef/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: clean,
          history: messages.slice(-6).map((m) => ({ role: m.role, text: m.text })),
          language: profile.language,
          chefName,
          profileContext: {
            householdSize: profile.householdSize,
            goal: profile.goal,
            dietaryPreferences: profile.dietaryPreferences,
            allergies: profile.allergies,
            city: profile.city,
            pantrySummary: pantry.map((p) => `${p.name} (${p.quantity} ${p.unit})`),
            expiringSoon: pantry.filter((p) => isExpiringSoon(p.expirationDate, 4)).map((p) => p.name),
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        const msg =
          data.error === 'GEMINI_NOT_CONFIGURED'
            ? t.chef.aiUnavailable
            : data.message || t.chef.aiUnavailable;
        setMessages((prev) => [
          ...prev,
          { id: `e_${Date.now()}`, role: 'model', text: msg, timestamp: new Date().toISOString() },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { id: `m_${Date.now()}`, role: 'model', text: data.reply, timestamp: new Date().toISOString() },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `e_${Date.now()}`, role: 'model', text: t.chef.aiUnavailable, timestamp: new Date().toISOString() },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleVoiceInput = () => {
    setVoiceError(null);
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        start: () => void;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        start: () => void;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
      };
    };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError(t.chef.voiceUnsupported);
      return;
    }
    try {
      const recognition = new SR();
      recognition.lang = profile.language === 'fr' ? 'fr-FR' : profile.language === 'en' ? 'en-US' : 'ar-TN';
      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript;
        if (transcript) {
          setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        }
      };
      recognition.onerror = () => setVoiceError(t.chef.voiceUnsupported);
      recognition.start();
    } catch {
      setVoiceError(t.chef.voiceUnsupported);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-[#06291F]/55 backdrop-blur-sm">
      <div className="dc-sheet-up w-full sm:max-w-md h-[88vh] sm:h-full bg-[#FAF7F0] rounded-t-3xl sm:rounded-none sm:rounded-s-3xl flex flex-col shadow-2xl border border-[#E5DECB]">
        {/* Header */}
        <div className="p-4 bg-[#0A3D2E] text-[#FAF7F0] rounded-t-3xl sm:rounded-t-none sm:rounded-ss-3xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" className="border border-[#DFB968]/60" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#DFB968] truncate">
                {t.chef.title(chefName)}
              </h2>
              <p className="text-xs text-[#FAF7F0]/80 truncate">{t.chef.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.profile.close}
            className="w-10 h-10 rounded-full bg-[#FAF7F0]/10 hover:bg-[#FAF7F0]/20 flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role === 'model' && <BrandLogo size="xs" className="mt-1" />}
              <div
                className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                  msg.role === 'user'
                    ? 'bg-[#0A3D2E] text-[#FAF7F0]'
                    : 'bg-white text-[#13221C] border border-[#E5DECB]'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-xs text-[#52625B] ps-10">
              <span>{t.chef.thinking}</span>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Quick Prompts */}
        <div className="px-4 pb-2 flex gap-2 overflow-x-auto no-scrollbar">
          {t.chef.quickPrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => sendMessage(prompt)}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#E5DECB] text-xs text-[#0A3D2E] hover:border-[#C6973B] whitespace-nowrap shrink-0"
            >
              {prompt}
            </button>
          ))}
        </div>

        {voiceError && (
          <div className="px-4 pb-1 text-xs text-[#9C381F]">{voiceError}</div>
        )}

        {/* Composer */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendMessage(input);
          }}
          className="p-3 pb-safe border-t border-[#E5DECB] bg-white flex items-center gap-2"
        >
          <button
            type="button"
            onClick={handleVoiceInput}
            aria-label={t.chef.voiceBtn}
            className="w-11 h-11 rounded-xl bg-[#F3EEE3] text-[#0A3D2E] flex items-center justify-center shrink-0 hover:bg-[#E5DECB]"
          >
            <Mic className="w-4 h-4" />
          </button>
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.chef.placeholder}
            className="flex-1 min-h-[44px] px-3 rounded-xl bg-[#FAF7F0] border border-[#E5DECB] text-sm focus:border-[#0A3D2E] focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            aria-label={t.chef.send}
            className="w-11 h-11 rounded-xl bg-[#0A3D2E] text-[#FAF7F0] flex items-center justify-center shrink-0 disabled:opacity-40"
          >
            <Send className="w-4 h-4 rtl:rotate-180" />
          </button>
        </form>
      </div>
    </div>
  );
};
