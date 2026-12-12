import React, { useState } from 'react';
import { Sparkles, Send, CheckCircle2, RotateCcw, AlertCircle } from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useAuth } from '../context/AuthContext';
import { formatMoney } from '../utils/finance';
import type { Transaction } from '../types/finance';

interface GeminiQuickInputProps {
  compact?: boolean;
}

const EXAMPLE_PROMPTS = [
  'Gasté 500 en supermercado',
  'Gasté 45 en taxi con Alipay',
  'Cobré 2500 de diseño web',
];

export const GeminiQuickInput: React.FC<GeminiQuickInputProps> = ({ compact = false }) => {
  const { submitGeminiCommand, deleteTransaction } = useFinance();
  const { user } = useAuth();

  const [command, setCommand] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{
    ok: boolean;
    message: string;
    recorded: Transaction[];
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = command.trim();
    if (!trimmed || loading) return;

    setLoading(true);
    setFeedback(null);
    const outcome = await submitGeminiCommand(trimmed);
    setLoading(false);

    if (outcome.ok && outcome.recordedTransactions.length > 0) {
      setCommand('');
      setFeedback({
        ok: true,
        message: outcome.reply,
        recorded: outcome.recordedTransactions,
      });
    } else if (outcome.ok) {
      setFeedback({
        ok: false,
        message: outcome.reply,
        recorded: [],
      });
    } else {
      setFeedback({
        ok: false,
        message: outcome.error || outcome.reply,
        recorded: [],
      });
    }
  };

  const handleUndo = (txId: string) => {
    deleteTransaction(txId);
    setFeedback((prev) => {
      if (!prev) return null;
      const remaining = prev.recorded.filter((t) => t.id !== txId);
      if (remaining.length === 0) {
        return {
          ok: true,
          message: 'Movimiento deshecho correctamente.',
          recorded: [],
        };
      }
      return { ...prev, recorded: remaining };
    });
  };

  return (
    <section
      aria-label="Registro rápido automático con Gemini"
      className={`bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs ${
        compact ? 'p-4 md:p-5' : 'p-5 md:p-6'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#663A29]/10">
        <div>
          <h3 className="text-base md:text-lg font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#663A29]" />
            <span>Anotar con Gemini</span>
          </h3>
          <p className="text-xs text-[#8E6554]">
            Escribí en lenguaje natural lo que gastaste, cobraste o transferiste y Sope lo registra automáticamente
            {user ? ` en tu cuenta Supabase (${user.email})` : ' en tu sesión actual'}.
          </p>
        </div>
        <span className="text-[11px] text-[#8E6554] whitespace-nowrap shrink-0">
          {user ? 'Sincroniza en Supabase' : 'Guardado local'}
        </span>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-2.5">
        <label htmlFor={compact ? 'gemini-input-compact' : 'gemini-input-overview'} className="sr-only">
          Decile a Gemini qué movimiento anotar
        </label>
        <input
          id={compact ? 'gemini-input-compact' : 'gemini-input-overview'}
          type="text"
          value={command}
          onChange={(e) => setCommand(e.target.value)}
          disabled={loading}
          placeholder='Ej: "Gasté 500 en supermercado" o "Cobré 2500 de diseño web"'
          className="flex-1 px-4 py-2.5 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-sm text-[#46261A] placeholder:text-[#8E6554]/70 focus:outline-none focus:ring-2 focus:ring-[#663A29] disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={loading || !command.trim()}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-[#663A29] hover:bg-[#46261A] disabled:opacity-50 text-[#FBF5DB] rounded-xl text-xs md:text-sm font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0"
        >
          <Send className="w-4 h-4" />
          <span>{loading ? 'Anotando...' : 'Anotar ahora'}</span>
        </button>
      </form>

      {/* Quick example triggers (interactive buttons, not static pills) */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#8E6554]">
        <span>Ejemplos:</span>
        {EXAMPLE_PROMPTS.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => setCommand(example)}
            className="text-[#663A29] hover:text-[#46261A] hover:underline font-medium text-left whitespace-nowrap shrink-0"
          >
            &ldquo;{example}&rdquo;
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role={feedback.ok ? 'status' : 'alert'}
          className={`mt-4 p-3.5 rounded-2xl border text-xs ${
            feedback.ok
              ? 'bg-[#F0F7ED] border-[#7CA677]/35 text-[#2B4B27]'
              : 'bg-[#FDF0EE] border-[#B96B74]/35 text-[#6B282F]'
          }`}
        >
          <div className="flex items-start gap-2">
            {feedback.ok ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-semibold">{feedback.message}</p>
              {feedback.recorded.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {feedback.recorded.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#7CA677]/20"
                    >
                      <span className="text-[#2B4B27]">
                        <strong>{tx.description}</strong> · {tx.categoryGroup} / {tx.categoryName} · {tx.date}
                      </span>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold tabular-nums">
                          {tx.type === 'ingreso' ? '+' : '-'}
                          {formatMoney(tx.amount, tx.currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUndo(tx.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#663A29] hover:underline whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Deshacer
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
