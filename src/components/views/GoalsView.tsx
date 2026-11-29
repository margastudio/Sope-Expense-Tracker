import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { Goal, Currency } from '../../types/finance';
import { formatMoney } from '../../utils/finance';
import { Target, Plus, Check, Calendar, ArrowUpRight, X } from 'lucide-react';

export const GoalsView: React.FC = () => {
  const { goals, accounts, addGoal, contributeToGoal } = useFinance();

  const [isContributeModalOpen, setIsContributeModalOpen] = useState(false);
  const [isAddGoalModalOpen, setIsAddGoalModalOpen] = useState(false);
  const [selectedGoalId, setSelectedGoalId] = useState<string>(goals[0]?.id || '');
  const [contribAccountId, setContribAccountId] = useState<string>(accounts[0]?.id || '');
  const [contribAmount, setContribAmount] = useState<string>('');

  // New goal state
  const [newGoalName, setNewGoalName] = useState('');
  const [newGoalTarget, setNewGoalTarget] = useState('');
  const [newGoalInitial, setNewGoalInitial] = useState('');
  const [newGoalCurrency, setNewGoalCurrency] = useState<Currency>('CNY');
  const [newGoalDate, setNewGoalDate] = useState('');
  const [newGoalPriority, setNewGoalPriority] = useState<Goal['priority']>('alta');
  const [newGoalNotes, setNewGoalNotes] = useState('');

  const handleOpenContribute = (goalId: string) => {
    setSelectedGoalId(goalId);
    setIsContributeModalOpen(true);
  };

  const handleContributeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(contribAmount);
    if (!val || val <= 0) return;

    const goal = goals.find((g) => g.id === selectedGoalId);
    if (!goal) return;

    contributeToGoal(selectedGoalId, contribAccountId, val, goal.currency);
    setContribAmount('');
    setIsContributeModalOpen(false);
  };

  const handleAddGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const target = parseFloat(newGoalTarget);
    if (!newGoalName.trim() || !target || target <= 0) return;

    addGoal({
      name: newGoalName.trim(),
      targetAmount: target,
      accumulatedAmount: parseFloat(newGoalInitial) || 0,
      currency: newGoalCurrency,
      estimatedDate: newGoalDate || '2027-01-01',
      priority: newGoalPriority,
      notes: newGoalNotes.trim() || undefined,
    });

    setNewGoalName('');
    setNewGoalTarget('');
    setNewGoalInitial('');
    setNewGoalNotes('');
    setIsAddGoalModalOpen(false);
  };

  const totalAccumulatedCNY = goals.reduce((sum, g) => sum + g.accumulatedAmount, 0);
  const totalTargetCNY = goals.reduce((sum, g) => sum + g.targetAmount, 0);
  const overallProgress = totalTargetCNY > 0 ? Math.round((totalAccumulatedCNY / totalTargetCNY) * 100) : 0;

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Objetivos Financieros y Fondos
          </h2>
          <p className="text-xs text-[#8E6554]">
            Seguimiento de metas prioritarias, Filipinas, UDE y fondos de desarrollo
          </p>
        </div>

        <button
          onClick={() => setIsAddGoalModalOpen(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>+ Nuevo Objetivo</span>
        </button>
      </div>

      {/* Global Progress Header Strip */}
      <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-widest block">
            Progreso Global de Objetivos
          </span>
          <span className="text-3xl font-serif-display font-bold text-[#46261A] mt-1 block">
            {formatMoney(totalAccumulatedCNY, 'CNY')}
            <span className="text-base font-normal text-[#8E6554] ml-2 font-sans">
              de {formatMoney(totalTargetCNY, 'CNY')} meta total
            </span>
          </span>
        </div>

        <div className="w-full md:w-72 space-y-1.5">
          <div className="flex justify-between text-xs text-[#8E6554]">
            <span>Avance consolidado</span>
            <span className="font-semibold text-[#46261A]">{overallProgress}%</span>
          </div>
          <div className="h-2.5 w-full bg-[#FAF4E4] border border-[#663A29]/10 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#663A29] rounded-full transition-all duration-500"
              style={{ width: `${overallProgress}%` }}
            />
          </div>
        </div>
      </div>

      {/* Goals Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {goals.map((g) => {
          const pct = Math.min(100, Math.round((g.accumulatedAmount / g.targetAmount) * 100));
          const remaining = Math.max(0, g.targetAmount - g.accumulatedAmount);

          return (
            <div
              key={g.id}
              className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between hover:shadow-md transition-shadow"
            >
              <div>
                {/* Card header */}
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                      g.priority === 'alta'
                        ? 'bg-[#FDF0EE] text-[#B96B74] border-[#B96B74]/20'
                        : 'bg-[#F5EEDC] text-[#663A29] border-[#663A29]/10'
                    }`}
                  >
                    Prioridad {g.priority.toUpperCase()}
                  </span>
                  <span className="text-xs font-semibold text-[#46261A] font-serif-display">
                    {pct}%
                  </span>
                </div>

                <h3 className="text-base font-serif-display font-semibold text-[#46261A] mt-3 leading-snug">
                  {g.name}
                </h3>

                {g.notes && (
                  <p className="text-[11px] text-[#8E6554] mt-1 italic line-clamp-2">
                    {g.notes}
                  </p>
                )}

                {/* Progress bar */}
                <div className="mt-4 space-y-1">
                  <div className="h-2 w-full bg-[#FAF4E4] border border-[#663A29]/10 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#663A29] rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {/* Numbers */}
                <div className="mt-4 pt-3 border-t border-[#663A29]/8 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                      Acumulado
                    </span>
                    <span className="font-semibold text-[#46261A] text-sm mt-0.5 block">
                      {formatMoney(g.accumulatedAmount, g.currency)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                      Meta
                    </span>
                    <span className="font-semibold text-[#663A29] text-sm mt-0.5 block">
                      {formatMoney(g.targetAmount, g.currency)}
                    </span>
                  </div>
                </div>

                {/* Estimated date */}
                <div className="mt-3 text-[11px] text-[#8E6554] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#8E6554]" />
                  <span>Fecha estimada: {g.estimatedDate}</span>
                </div>
              </div>

              {/* Bottom Action Button */}
              <div className="mt-5 pt-3 border-t border-[#663A29]/8 flex items-center justify-between">
                <span className="text-[11px] text-[#8E6554]">
                  Faltan {formatMoney(remaining, g.currency)}
                </span>
                <button
                  onClick={() => handleOpenContribute(g.id)}
                  className="px-3 py-1.5 bg-[#FAF4E4] hover:bg-[#663A29] hover:text-[#FBF5DB] text-[#663A29] rounded-xl text-xs font-semibold border border-[#663A29]/15 transition-colors flex items-center gap-1"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Aportar</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Contribute Modal */}
      {isContributeModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Registrar Aporte a Objetivo
              </h3>
              <button
                onClick={() => setIsContributeModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleContributeSubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Objetivo de Destino
                </label>
                <select
                  value={selectedGoalId}
                  onChange={(e) => setSelectedGoalId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                >
                  {goals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({formatMoney(g.accumulatedAmount, g.currency)} / {formatMoney(g.targetAmount, g.currency)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Cuenta de Origen (Se deduce el saldo)
                </label>
                <select
                  value={contribAccountId}
                  onChange={(e) => setContribAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} — Saldo: {formatMoney(a.balance, a.currency)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Importe a Aportar
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={contribAmount}
                  onChange={(e) => setContribAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold text-sm text-[#46261A]"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setIsContributeModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Confirmar Aporte
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Goal Modal */}
      {isAddGoalModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Crear Nuevo Objetivo
              </h3>
              <button
                onClick={() => setIsAddGoalModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddGoalSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Nombre del Objetivo
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Viaje a Japón, Fondo Inversión..."
                  value={newGoalName}
                  onChange={(e) => setNewGoalName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Meta Importe
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="Ej: 15000"
                    value={newGoalTarget}
                    onChange={(e) => setNewGoalTarget(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Ya Acumulado
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={newGoalInitial}
                    onChange={(e) => setNewGoalInitial(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Moneda
                  </label>
                  <select
                    value={newGoalCurrency}
                    onChange={(e) => setNewGoalCurrency(e.target.value as Currency)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="CNY">CNY (¥)</option>
                    <option value="USD">USD ($)</option>
                    <option value="ARS">ARS ($)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Prioridad
                  </label>
                  <select
                    value={newGoalPriority}
                    onChange={(e) => setNewGoalPriority(e.target.value as Goal['priority'])}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="alta">Alta</option>
                    <option value="media">Media</option>
                    <option value="baja">Baja</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Fecha Estimada
                </label>
                <input
                  type="date"
                  value={newGoalDate}
                  onChange={(e) => setNewGoalDate(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Notas / Detalle
                </label>
                <input
                  type="text"
                  placeholder="Detalles de la meta..."
                  value={newGoalNotes}
                  onChange={(e) => setNewGoalNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setIsAddGoalModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Crear Objetivo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
