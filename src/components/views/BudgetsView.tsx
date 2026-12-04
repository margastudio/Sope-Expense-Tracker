import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatMoney } from '../../utils/finance';
import { Edit3, Check } from 'lucide-react';

export const BudgetsView: React.FC = () => {
  const { categories, updateBudget, transactions } = useFinance();
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [tempBudget, setTempBudget] = useState<string>('');

  const groups = ['ALL', 'PERSONAL', 'VIVIENDA', 'EDUCACIÓN', 'TRABAJO', 'MASCOTA', 'VIAJES'];

  // Current month prefix & formatted label
  const currentMonth = new Date().toISOString().slice(0, 7);
  const formattedMonthLabel = new Intl.DateTimeFormat('es-ES', {
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  // Compute spend & pending per category for the current month
  const categoryStats = categories.map((cat) => {
    let spent = 0;
    let pending = 0;

    transactions.forEach((tx) => {
      if (!tx.date.startsWith(currentMonth)) return;
      if (tx.categoryGroup === cat.group && tx.categoryName === cat.name) {
        if (tx.status === 'pagado' && (tx.type === 'gasto' || tx.type === 'pago_deuda')) {
          spent += tx.amountCNY;
        } else if (tx.status === 'pendiente' && tx.type === 'gasto') {
          pending += tx.amountCNY;
        }
      }
    });

    const budget = cat.monthlyBudgetCNY;
    const available = Math.max(0, budget - spent - pending);
    const percentage = budget > 0 ? Math.min(100, Math.round(((spent + pending) / budget) * 100)) : 0;
    const isExceeded = spent + pending > budget && budget > 0;

    return {
      ...cat,
      spent,
      pending,
      available,
      percentage,
      isExceeded,
    };
  });

  const displayedCategories =
    selectedGroup === 'ALL'
      ? categoryStats
      : categoryStats.filter((c) => c.group === selectedGroup);

  // Aggregates
  const totalBudget = displayedCategories.reduce((sum, c) => sum + c.monthlyBudgetCNY, 0);
  const totalSpent = displayedCategories.reduce((sum, c) => sum + c.spent, 0);
  const totalPending = displayedCategories.reduce((sum, c) => sum + c.pending, 0);
  const totalAvailable = Math.max(0, totalBudget - totalSpent - totalPending);

  const handleStartEdit = (id: string, currentBudget: number) => {
    setEditingId(id);
    setTempBudget(currentBudget.toString());
  };

  const handleSaveBudget = (id: string) => {
    const val = parseFloat(tempBudget);
    if (!isNaN(val) && val >= 0) {
      updateBudget(id, val);
    }
    setEditingId(null);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Presupuestos Mensuales
          </h2>
          <p className="text-xs text-[#8E6554] capitalize">
            Planificación y control de límites por categoría · {formattedMonthLabel} (CNY)
          </p>
        </div>
      </div>

      {/* Aggregate KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl shadow-xs">
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
            Presupuesto Asignado
          </span>
          <span className="text-xl font-serif-display font-semibold text-[#46261A] mt-1 block">
            {formatMoney(totalBudget, 'CNY')}
          </span>
          <span className="text-[11px] text-[#8E6554]">Tope mensual para el grupo</span>
        </div>

        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl shadow-xs">
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
            Gastado Real
          </span>
          <span className="text-xl font-serif-display font-semibold text-[#46261A] mt-1 block">
            {formatMoney(totalSpent, 'CNY')}
          </span>
          <span className="text-[11px] text-[#8E6554]">Pagado efectivamente</span>
        </div>

        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl shadow-xs">
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
            Comprometido Pendiente
          </span>
          <span className="text-xl font-serif-display font-semibold text-[#B96B74] mt-1 block">
            {formatMoney(totalPending, 'CNY')}
          </span>
          <span className="text-[11px] text-[#8E6554]">Obligaciones por liquidar</span>
        </div>

        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl shadow-xs">
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
            Disponible Libre
          </span>
          <span className="text-xl font-serif-display font-semibold text-emerald-800 mt-1 block">
            {formatMoney(totalAvailable, 'CNY')}
          </span>
          <span className="text-[11px] text-[#8E6554]">Margen restante en límite</span>
        </div>
      </div>

      {/* Group Navigation Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 p-1 bg-[#F5EEDC] border border-[#663A29]/10 rounded-2xl text-xs">
        {groups.map((g) => (
          <button
            key={g}
            onClick={() => setSelectedGroup(g)}
            className={`px-3.5 py-1.5 rounded-xl font-medium whitespace-nowrap transition-all ${
              selectedGroup === g
                ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs'
                : 'text-[#663A29] hover:bg-[#663A29]/8'
            }`}
          >
            {g === 'ALL' ? 'Todos los grupos' : g}
          </button>
        ))}
      </div>

      {/* Category Budget Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {displayedCategories.map((c) => (
          <div
            key={c.id}
            className={`p-5 bg-[#FFFDF8] border rounded-3xl shadow-xs transition-all flex flex-col justify-between ${
              c.isExceeded
                ? 'border-[#B96B74]/40 bg-[#FFF9F9]'
                : c.percentage > 85
                ? 'border-[#D4A359]/40'
                : 'border-[#663A29]/12'
            }`}
          >
            <div>
              {/* Card top */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider">
                    {c.group}
                  </span>
                  <h3 className="text-base font-serif-display font-semibold text-[#46261A]">
                    {c.name}
                  </h3>
                </div>

                {/* Inline budget edit trigger */}
                {editingId === c.id ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      value={tempBudget}
                      onChange={(e) => setTempBudget(e.target.value)}
                      className="w-20 px-2 py-1 bg-[#FAF4E4] border border-[#663A29]/30 rounded-lg text-xs font-semibold text-[#46261A] focus:outline-none"
                      autoFocus
                    />
                    <button
                      onClick={() => handleSaveBudget(c.id)}
                      className="p-1 rounded-lg bg-[#663A29] text-[#FBF5DB]"
                      title="Guardar"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => handleStartEdit(c.id, c.monthlyBudgetCNY)}
                    className="flex items-center gap-1 text-[11px] text-[#8E6554] hover:text-[#46261A] p-1 rounded-lg hover:bg-[#FAF4E4]"
                    title="Editar presupuesto"
                  >
                    <span className="font-semibold text-xs text-[#46261A]">
                      {formatMoney(c.monthlyBudgetCNY, 'CNY')}
                    </span>
                    <Edit3 className="w-3 h-3 text-[#8E6554]" />
                  </button>
                )}
              </div>

              {/* Progress bar */}
              <div className="mt-4">
                <div className="h-2 w-full bg-[#FAF4E4] rounded-full overflow-hidden flex border border-[#663A29]/10">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      c.isExceeded
                        ? 'bg-[#B96B74]'
                        : c.percentage > 85
                        ? 'bg-[#D4A359]'
                        : 'bg-[#663A29]'
                    }`}
                    style={{ width: `${Math.min(100, c.percentage)}%` }}
                  />
                </div>
              </div>

              {/* Breakdown */}
              <div className="mt-3.5 grid grid-cols-3 gap-2 text-[11px] pt-2 border-t border-[#663A29]/8">
                <div>
                  <span className="text-[#8E6554] block text-[10px]">Gastado</span>
                  <span className="font-semibold text-[#46261A]">{formatMoney(c.spent, 'CNY')}</span>
                </div>
                <div>
                  <span className="text-[#8E6554] block text-[10px]">Pendiente</span>
                  <span className="font-semibold text-[#B96B74]">{formatMoney(c.pending, 'CNY')}</span>
                </div>
                <div>
                  <span className="text-[#8E6554] block text-[10px]">Disponible</span>
                  <span className="font-semibold text-emerald-800">{formatMoney(c.available, 'CNY')}</span>
                </div>
              </div>
            </div>

            {/* Subcategories list */}
            {c.subcategories && c.subcategories.length > 0 && (
              <div className="mt-4 pt-3 border-t border-[#663A29]/8 text-[10px] text-[#8E6554]">
                <span className="opacity-75">Subcategorías: </span>
                {c.subcategories.join(' · ')}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
