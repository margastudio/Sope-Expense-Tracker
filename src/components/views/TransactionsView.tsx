import React, { useState, useMemo, useEffect } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { Transaction } from '../../types/finance';
import {
  Search,
  Download,
  Plus,
  Calendar,
} from 'lucide-react';
import { GeminiQuickInput } from '../GeminiQuickInput';
import {
  compareTransactionsByDateDesc,
  getAvailableMonthOptions,
  groupTransactionsByMonth,
  parseCollapsedMonths,
} from '../../utils/transactionGrouping';
import { MonthTransactionGroup } from '../transactions/MonthTransactionGroup';

const COLLAPSED_MONTHS_STORAGE_KEY = 'sope_tx_collapsed_months_v1';

interface TransactionsViewProps {
  onOpenQuickAdd: () => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({ onOpenQuickAdd }) => {
  const {
    transactions,
    accounts,
    deleteTransaction,
    updateTransaction,
    syncStatus,
  } = useFinance();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterCurrency, setFilterCurrency] = useState<string>('all');
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [collapsedMonths, setCollapsedMonths] = useState<string[]>(() => {
    try {
      return parseCollapsedMonths(localStorage.getItem(COLLAPSED_MONTHS_STORAGE_KEY));
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_MONTHS_STORAGE_KEY, JSON.stringify(collapsedMonths));
    } catch {
      // ignore storage errors
    }
  }, [collapsedMonths]);

  // Distinct months across all saved transactions (newest first)
  const monthOptions = useMemo(() => getAvailableMonthOptions(transactions), [transactions]);

  // Reset selected month if its transactions were deleted or moved elsewhere
  useEffect(() => {
    if (
      selectedMonth !== 'all' &&
      !monthOptions.some((opt) => opt.monthKey === selectedMonth)
    ) {
      setSelectedMonth('all');
    }
  }, [monthOptions, selectedMonth]);

  // Filtered & sorted transactions
  const filtered = useMemo(() => {
    return transactions
      .filter((t) => {
        if (
          searchTerm &&
          !t.description.toLowerCase().includes(searchTerm.toLowerCase()) &&
          !t.categoryName.toLowerCase().includes(searchTerm.toLowerCase()) &&
          !(t.notes || '').toLowerCase().includes(searchTerm.toLowerCase())
        ) {
          return false;
        }
        if (filterType !== 'all' && t.type !== filterType) return false;
        if (filterCurrency !== 'all' && t.currency !== filterCurrency) return false;
        if (filterGroup !== 'all' && t.categoryGroup !== filterGroup) return false;
        if (filterStatus !== 'all' && t.status !== filterStatus) return false;
        if (dateFrom && t.date < dateFrom) return false;
        if (dateTo && t.date > dateTo) return false;

        return true;
      })
      .sort(compareTransactionsByDateDesc);
  }, [transactions, searchTerm, filterType, filterCurrency, filterGroup, filterStatus, dateFrom, dateTo]);

  // Grouped strictly by calendar month (newest month first)
  const monthGroups = useMemo(
    () => groupTransactionsByMonth(filtered, selectedMonth),
    [filtered, selectedMonth]
  );

  const visibleCount = useMemo(
    () => monthGroups.reduce((sum, g) => sum + g.count, 0),
    [monthGroups]
  );

  const collapsedSet = useMemo(() => new Set(collapsedMonths), [collapsedMonths]);

  const allVisibleCollapsed =
    monthGroups.length > 0 && monthGroups.every((g) => collapsedSet.has(g.monthKey));

  const toggleMonthCollapsed = (monthKey: string) => {
    setCollapsedMonths((prev) =>
      prev.includes(monthKey) ? prev.filter((k) => k !== monthKey) : [...prev, monthKey]
    );
  };

  const handleToggleAllMonths = () => {
    if (allVisibleCollapsed) {
      const visibleKeys = new Set(monthGroups.map((g) => g.monthKey));
      setCollapsedMonths((prev) => prev.filter((k) => !visibleKeys.has(k)));
    } else {
      const next = new Set(collapsedMonths);
      for (const g of monthGroups) next.add(g.monthKey);
      setCollapsedMonths(Array.from(next));
    }
  };

  const hasActiveFilters = Boolean(
    searchTerm ||
      filterType !== 'all' ||
      filterCurrency !== 'all' ||
      filterGroup !== 'all' ||
      filterStatus !== 'all' ||
      selectedMonth !== 'all' ||
      dateFrom ||
      dateTo
  );

  const clearFilters = () => {
    setSearchTerm('');
    setFilterType('all');
    setFilterCurrency('all');
    setFilterGroup('all');
    setFilterStatus('all');
    setSelectedMonth('all');
    setDateFrom('');
    setDateTo('');
  };

  // Export visible (filtered & month-ordered) transactions to CSV
  const handleExportCSV = () => {
    const headers = [
      'Mes',
      'Fecha',
      'Descripción',
      'Tipo',
      'Importe Original',
      'Moneda',
      'Tipo Cambio CNY',
      'Importe CNY',
      'Grupo',
      'Categoría',
      'Cuenta',
      'Estado',
      'Notas',
    ];

    const rows = monthGroups.flatMap((group) =>
      group.transactions.map((t) => {
        const acc = accounts.find((a) => a.id === t.accountId);
        return [
          group.monthKey,
          t.date,
          `"${t.description.replace(/"/g, '""')}"`,
          t.type,
          t.amount,
          t.currency,
          t.exchangeRateToCNY,
          t.amountCNY,
          t.categoryGroup,
          t.categoryName,
          `"${(acc?.name || t.accountId).replace(/"/g, '""')}"`,
          t.status,
          `"${(t.notes || '').replace(/"/g, '""')}"`,
        ].join(',');
      })
    );

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    const suffix = selectedMonth !== 'all' ? selectedMonth : new Date().toISOString().slice(0, 10);
    link.setAttribute('download', `sope_transacciones_${suffix}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const persistenceNote =
    syncStatus === 'synced'
      ? 'Guardado automático en Supabase y navegador'
      : 'Guardado automático local';

  return (
    <div className="space-y-6 pb-16">
      <GeminiQuickInput compact />

      {/* Top Header with Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Historial de Transacciones
          </h2>
          <p className="text-xs text-[#8E6554]">
            {visibleCount} {visibleCount === 1 ? 'movimiento' : 'movimientos'} en{' '}
            {monthGroups.length} {monthGroups.length === 1 ? 'mes' : 'meses'} · {persistenceNote}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#FFFDF8] border border-[#663A29]/15 rounded-xl text-xs font-medium text-[#663A29] hover:bg-[#FAF4E4] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Transacción</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl p-4 shadow-xs space-y-3">
        {/* Search */}
        <div className="relative">
          <Search className="w-4 h-4 text-[#8E6554] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Buscar transacciones"
            placeholder="Buscar por descripción, categoría o notas..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-xl text-xs text-[#46261A] placeholder-[#8E6554]/70 focus:outline-none focus:ring-1 focus:ring-[#663A29]"
          />
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
          <div>
            <label
              htmlFor="tx-filter-type"
              className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1"
            >
              Tipo
            </label>
            <select
              id="tx-filter-type"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-lg text-[#46261A] focus:outline-none"
            >
              <option value="all">Todos los tipos</option>
              <option value="gasto">Gastos</option>
              <option value="ingreso">Ingresos</option>
              <option value="transferencia">Transferencias</option>
              <option value="pago_deuda">Pago de Deuda</option>
              <option value="aporte_objetivo">Aporte a Objetivo</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tx-filter-currency"
              className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1"
            >
              Moneda
            </label>
            <select
              id="tx-filter-currency"
              value={filterCurrency}
              onChange={(e) => setFilterCurrency(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-lg text-[#46261A] focus:outline-none"
            >
              <option value="all">Todas las monedas</option>
              <option value="CNY">CNY (¥)</option>
              <option value="USD">USD ($)</option>
              <option value="ARS">ARS ($)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tx-filter-group"
              className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1"
            >
              Grupo
            </label>
            <select
              id="tx-filter-group"
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-lg text-[#46261A] focus:outline-none"
            >
              <option value="all">Todos los grupos</option>
              <option value="PERSONAL">PERSONAL</option>
              <option value="VIVIENDA">VIVIENDA</option>
              <option value="EDUCACIÓN">EDUCACIÓN</option>
              <option value="TRABAJO">TRABAJO</option>
              <option value="MASCOTA">MASCOTA</option>
              <option value="VIAJES">VIAJES</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="tx-filter-status"
              className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1"
            >
              Estado
            </label>
            <select
              id="tx-filter-status"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-lg text-[#46261A] focus:outline-none"
            >
              <option value="all">Todos</option>
              <option value="pagado">Pagado / Cobrado</option>
              <option value="pendiente">Pendiente</option>
            </select>
          </div>
        </div>

        {/* Date Range Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1 text-xs items-end">
          <div>
            <label
              htmlFor="tx-date-from"
              className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1"
            >
              Desde fecha
            </label>
            <input
              id="tx-date-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-lg text-[#46261A] focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="tx-date-to"
              className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1"
            >
              Hasta fecha
            </label>
            <input
              id="tx-date-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-lg text-[#46261A] focus:outline-none"
            />
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-3 py-1.5 text-xs font-semibold text-[#663A29] hover:bg-[#FAF4E4] border border-[#663A29]/15 rounded-lg transition-colors"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Month Navigator */}
      {monthOptions.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div
            role="group"
            aria-label="Filtrar transacciones por mes"
            className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0"
          >
            <Calendar className="w-3.5 h-3.5 text-[#8E6554] shrink-0 mr-1" />
            <button
              type="button"
              aria-pressed={selectedMonth === 'all'}
              onClick={() => setSelectedMonth('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border ${
                selectedMonth === 'all'
                  ? 'bg-[#663A29] border-[#663A29] text-[#FBF5DB]'
                  : 'bg-[#FFFDF8] border-[#663A29]/15 text-[#663A29] hover:bg-[#FAF4E4]'
              }`}
            >
              Todos los meses ({transactions.length})
            </button>

            {monthOptions.map((opt) => (
              <button
                key={opt.monthKey}
                type="button"
                aria-pressed={selectedMonth === opt.monthKey}
                onClick={() => setSelectedMonth(opt.monthKey)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border tabular-nums ${
                  selectedMonth === opt.monthKey
                    ? 'bg-[#663A29] border-[#663A29] text-[#FBF5DB]'
                    : 'bg-[#FFFDF8] border-[#663A29]/15 text-[#663A29] hover:bg-[#FAF4E4]'
                }`}
              >
                {opt.shortLabel} ({opt.count})
              </button>
            ))}
          </div>

          {monthGroups.length > 1 && (
            <button
              type="button"
              onClick={handleToggleAllMonths}
              className="self-start sm:self-auto text-xs font-medium text-[#663A29] hover:text-[#46261A] underline underline-offset-2 whitespace-nowrap"
            >
              {allVisibleCollapsed ? 'Expandir todos' : 'Colapsar todos'}
            </button>
          )}
        </div>
      )}

      {/* Monthly Grouped Transaction Sections */}
      {monthGroups.length === 0 ? (
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-12 text-center shadow-xs space-y-3">
          <p className="text-sm font-medium text-[#46261A]">
            No se encontraron transacciones para los filtros seleccionados.
          </p>
          <p className="text-xs text-[#8E6554]">
            Probá cambiar el mes o limpiar los filtros para ver todo tu historial.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center px-4 py-2 bg-[#FAF4E4] hover:bg-[#F5EEDC] border border-[#663A29]/20 rounded-xl text-xs font-semibold text-[#46261A] transition-colors"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {monthGroups.map((group) => (
            <MonthTransactionGroup
              key={group.monthKey}
              group={group}
              accounts={accounts}
              isExpanded={!collapsedSet.has(group.monthKey)}
              onToggleExpand={toggleMonthCollapsed}
              onToggleStatus={(tx) =>
                updateTransaction({
                  ...tx,
                  status: tx.status === 'pagado' ? 'pendiente' : 'pagado',
                })
              }
              onEdit={(tx) => setEditingTx(tx)}
              onDelete={(id) => deleteTransaction(id)}
            />
          ))}
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar Transacción"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
              Editar Transacción
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label
                  htmlFor="edit-tx-description"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Descripción
                </label>
                <input
                  id="edit-tx-description"
                  type="text"
                  value={editingTx.description}
                  onChange={(e) => setEditingTx({ ...editingTx, description: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-tx-amount"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Importe ({editingTx.currency})
                </label>
                <input
                  id="edit-tx-amount"
                  type="number"
                  step="0.01"
                  value={editingTx.amount}
                  onChange={(e) =>
                    setEditingTx({ ...editingTx, amount: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-tx-date"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Fecha
                </label>
                <input
                  id="edit-tx-date"
                  type="date"
                  value={editingTx.date}
                  onChange={(e) => setEditingTx({ ...editingTx, date: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-tx-notes"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Notas
                </label>
                <input
                  id="edit-tx-notes"
                  type="text"
                  value={editingTx.notes || ''}
                  onChange={(e) => setEditingTx({ ...editingTx, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="px-3.5 py-1.5 text-xs text-[#8E6554] hover:text-[#46261A]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  updateTransaction(editingTx);
                  setEditingTx(null);
                }}
                className="px-4 py-1.5 bg-[#663A29] text-[#FBF5DB] rounded-xl text-xs font-semibold"
              >
                Guardar Cambios
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
