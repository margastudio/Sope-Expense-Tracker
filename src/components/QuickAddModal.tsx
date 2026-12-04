import React, { useState, useEffect, useRef } from 'react';
import { useFinance } from '../context/FinanceContext';
import { Currency, TransactionType } from '../types/finance';
import { convertCurrency, formatMoney } from '../utils/finance';
import { X, Check } from 'lucide-react';

interface QuickAddModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QuickAddModal: React.FC<QuickAddModalProps> = ({ isOpen, onClose }) => {
  const { accounts, categories, debts, goals, exchangeRates, addTransaction } = useFinance();

  const [type, setType] = useState<TransactionType>('gasto');
  const [amount, setAmount] = useState<string>('');
  const [currency, setCurrency] = useState<Currency>('CNY');
  const [description, setDescription] = useState<string>('');
  const [accountId, setAccountId] = useState<string>(accounts[0]?.id || '');
  const [targetAccountId, setTargetAccountId] = useState<string>(accounts[1]?.id || '');
  const [selectedGroup, setSelectedGroup] = useState<string>('PERSONAL');
  const [categoryName, setCategoryName] = useState<string>('Alimentación');
  const [date, setDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<'pagado' | 'pendiente'>('pagado');
  const [notes, setNotes] = useState<string>('');
  const [relatedDebtId, setRelatedDebtId] = useState<string>('');
  const [relatedGoalId, setRelatedGoalId] = useState<string>('');

  const amountInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => amountInputRef.current?.focus(), 80);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const numericAmount = parseFloat(amount) || 0;
  const equivalentCNY = convertCurrency(numericAmount, currency, 'CNY', exchangeRates);

  const groupCategories = categories.filter((c) => c.group === selectedGroup);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (numericAmount <= 0) return;

    const resolvedTarget =
      type === 'transferencia'
        ? targetAccountId && targetAccountId !== accountId
          ? targetAccountId
          : accounts.find((a) => a.id !== accountId)?.id
        : undefined;

    if (type === 'transferencia' && !resolvedTarget) return;

    addTransaction({
      description: description.trim() || (type === 'gasto' ? `${categoryName}` : type === 'ingreso' ? 'Ingreso registrado' : 'Transferencia'),
      amount: numericAmount,
      currency,
      categoryGroup: selectedGroup,
      categoryName: categoryName || 'General',
      date,
      accountId,
      targetAccountId: resolvedTarget,
      type,
      status,
      notes: notes.trim(),
      relatedDebtId: type === 'pago_deuda' ? relatedDebtId : undefined,
      relatedGoalId: type === 'aporte_objetivo' ? relatedGoalId : undefined,
    });

    // Reset form
    setAmount('');
    setDescription('');
    setNotes('');
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
      <div
        className="w-full max-w-lg bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl shadow-2xl p-6 relative max-h-[90vh] overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-add-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-[#663A29]/10">
          <div>
            <h2 id="quick-add-title" className="text-xl font-serif-display font-semibold text-[#46261A]">
              Nueva Transacción Rápida
            </h2>
            <p className="text-xs text-[#8E6554]">
              Registra un movimiento en menos de 10 segundos
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Cerrar modal"
            className="p-1.5 rounded-full text-[#8E6554] hover:bg-[#663A29]/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {/* Movement Type Segmented Buttons */}
          <div>
            <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
              Tipo de Movimiento
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-1 p-1 bg-[#F5EEDC] rounded-xl border border-[#663A29]/10 text-xs">
              {(
                [
                  { id: 'gasto', label: 'Gasto' },
                  { id: 'ingreso', label: 'Ingreso' },
                  { id: 'transferencia', label: 'Transf.' },
                  { id: 'pago_deuda', label: 'Deuda' },
                  { id: 'aporte_objetivo', label: 'Objetivo' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setType(t.id)}
                  className={`py-1.5 px-1 rounded-lg font-medium transition-all ${
                    type === t.id
                      ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs'
                      : 'text-[#663A29] hover:bg-[#663A29]/10'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Amount & Currency */}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2">
              <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                Importe
              </label>
              <div className="relative">
                <input
                  ref={amountInputRef}
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-4 py-2.5 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-lg font-semibold text-[#46261A] focus:outline-none focus:ring-2 focus:ring-[#663A29]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                Moneda
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
                className="w-full px-2.5 py-3 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs sm:text-sm font-semibold text-[#46261A] focus:outline-none focus:ring-2 focus:ring-[#663A29]"
              >
                <option value="CNY">CNY (¥)</option>
                <option value="USD">USD ($)</option>
                <option value="ARS">ARS ($)</option>
              </select>
            </div>
          </div>

          {/* Live Currency Conversion Preview */}
          {currency !== 'CNY' && numericAmount > 0 && (
            <div className="text-xs text-[#8E6554] bg-[#F5EEDC] px-3.5 py-2 rounded-xl flex items-center justify-between">
              <span>Equivalente en moneda principal (CNY):</span>
              <span className="font-semibold text-[#46261A]">{formatMoney(equivalentCNY, 'CNY')}</span>
            </div>
          )}

          {/* Description */}
          <div>
            <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
              Descripción
            </label>
            <input
              type="text"
              placeholder="Ej: Café, Supermercado Ole, Cuota UDE..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs md:text-sm text-[#46261A] focus:outline-none focus:ring-2 focus:ring-[#663A29]"
            />
          </div>

          {/* Category selection (For Gasto / Ingreso) */}
          {type !== 'transferencia' && type !== 'pago_deuda' && type !== 'aporte_objetivo' && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                  Grupo
                </label>
                <select
                  value={selectedGroup}
                  onChange={(e) => {
                    const g = e.target.value;
                    setSelectedGroup(g);
                    const firstInGroup = categories.find((c) => c.group === g);
                    if (firstInGroup) setCategoryName(firstInGroup.name);
                  }}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs text-[#46261A] focus:outline-none"
                >
                  <option value="PERSONAL">PERSONAL</option>
                  <option value="VIVIENDA">VIVIENDA</option>
                  <option value="EDUCACIÓN">EDUCACIÓN</option>
                  <option value="TRABAJO">TRABAJO</option>
                  <option value="MASCOTA">MASCOTA</option>
                  <option value="VIAJES">VIAJES</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                  Categoría
                </label>
                <select
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs text-[#46261A] focus:outline-none"
                >
                  {groupCategories.map((c) => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Specific selector for Pago Deuda */}
          {type === 'pago_deuda' && (
            <div>
              <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                Vincular a Deuda
              </label>
              <select
                value={relatedDebtId}
                onChange={(e) => setRelatedDebtId(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs text-[#46261A] focus:outline-none"
              >
                <option value="">Seleccionar obligación / deuda...</option>
                {debts.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.creditor} — Saldo: {formatMoney(d.pendingBalance, d.currency)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Specific selector for Aporte Objetivo */}
          {type === 'aporte_objetivo' && (
            <div>
              <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                Vincular a Objetivo
              </label>
              <select
                value={relatedGoalId}
                onChange={(e) => setRelatedGoalId(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs text-[#46261A] focus:outline-none"
              >
                <option value="">Seleccionar objetivo de ahorro...</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({formatMoney(g.accumulatedAmount, g.currency)} / {formatMoney(g.targetAmount, g.currency)})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Account Selection */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                {type === 'transferencia' ? 'Cuenta Origen' : 'Cuenta'}
              </label>
              <select
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs text-[#46261A] focus:outline-none"
              >
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.name} ({formatMoney(acc.balance, acc.currency)})
                  </option>
                ))}
              </select>
            </div>

            {type === 'transferencia' ? (
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                  Cuenta Destino
                </label>
                <select
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs text-[#46261A] focus:outline-none"
                >
                  {accounts
                    .filter((a) => a.id !== accountId)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({formatMoney(acc.balance, acc.currency)})
                      </option>
                    ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                  Estado
                </label>
                <div className="flex gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => setStatus('pagado')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors ${
                      status === 'pagado'
                        ? 'bg-[#663A29] text-[#FBF5DB] border-[#663A29]'
                        : 'bg-[#FAF4E4] text-[#663A29] border-[#663A29]/20'
                    }`}
                  >
                    Efectivo / Pagado
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('pendiente')}
                    className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-medium border transition-colors ${
                      status === 'pendiente'
                        ? 'bg-[#663A29] text-[#FBF5DB] border-[#663A29]'
                        : 'bg-[#FAF4E4] text-[#663A29] border-[#663A29]/20'
                    }`}
                  >
                    Pendiente
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Date & Notes */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                Fecha
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs text-[#46261A] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1.5">
                Notas (Opcional)
              </label>
              <input
                type="text"
                placeholder="Detalle extra..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-xs text-[#46261A] focus:outline-none"
              />
            </div>
          </div>

          {/* Buttons */}
          <div className="pt-4 flex items-center justify-end gap-3 border-t border-[#663A29]/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#8E6554] hover:text-[#46261A] rounded-xl"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={numericAmount <= 0}
              className="flex items-center gap-2 bg-[#663A29] hover:bg-[#46261A] disabled:opacity-50 text-[#FBF5DB] px-5 py-2.5 rounded-xl text-xs font-semibold shadow-sm transition-all"
            >
              <Check className="w-4 h-4" />
              Guardar en &lt; 10s
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
