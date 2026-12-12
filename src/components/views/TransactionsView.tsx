import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { Transaction } from '../../types/finance';
import { formatMoney } from '../../utils/finance';
import {
  Search,
  Download,
  Trash2,
  Edit2,
  Plus,
} from 'lucide-react';
import { GeminiQuickInput } from '../GeminiQuickInput';

interface TransactionsViewProps {
  onOpenQuickAdd: () => void;
}

export const TransactionsView: React.FC<TransactionsViewProps> = ({ onOpenQuickAdd }) => {
  const {
    transactions,
    accounts,
    deleteTransaction,
    updateTransaction,
  } = useFinance();

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterCurrency, setFilterCurrency] = useState<string>('all');
  const [filterGroup, setFilterGroup] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  // Filtered transactions
  const filtered = useMemo(() => {
    return transactions.filter((t) => {
      // Search
      if (
        searchTerm &&
        !t.description.toLowerCase().includes(searchTerm.toLowerCase()) &&
        !t.categoryName.toLowerCase().includes(searchTerm.toLowerCase()) &&
        !(t.notes || '').toLowerCase().includes(searchTerm.toLowerCase())
      ) {
        return false;
      }
      // Type
      if (filterType !== 'all' && t.type !== filterType) return false;
      // Currency
      if (filterCurrency !== 'all' && t.currency !== filterCurrency) return false;
      // Group
      if (filterGroup !== 'all' && t.categoryGroup !== filterGroup) return false;
      // Status
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      // Date Range
      if (dateFrom && t.date < dateFrom) return false;
      if (dateTo && t.date > dateTo) return false;

      return true;
    });
  }, [transactions, searchTerm, filterType, filterCurrency, filterGroup, filterStatus, dateFrom, dateTo]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = [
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

    const rows = filtered.map((t) => {
      const acc = accounts.find((a) => a.id === t.accountId);
      return [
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
    });

    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `sope_transacciones_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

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
            {filtered.length} movimientos encontrados · Base consolidada en CNY
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3 py-2 bg-[#FFFDF8] border border-[#663A29]/15 rounded-xl text-xs font-medium text-[#663A29] hover:bg-[#FAF4E4] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>

          <button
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
            placeholder="Buscar por descripción, categoría o notas..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-xl text-xs text-[#46261A] placeholder-[#8E6554]/70 focus:outline-none focus:ring-1 focus:ring-[#663A29]"
          />
        </div>

        {/* Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1 text-xs">
          <div>
            <label className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1">
              Tipo
            </label>
            <select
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
            <label className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1">
              Moneda
            </label>
            <select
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
            <label className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1">
              Grupo
            </label>
            <select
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
            <label className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1">
              Estado
            </label>
            <select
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
            <label className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1">
              Desde fecha
            </label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-lg text-[#46261A] focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-[#8E6554] uppercase tracking-wider mb-1">
              Hasta fecha
            </label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-2.5 py-1.5 bg-[#FAF4E4]/60 border border-[#663A29]/15 rounded-lg text-[#46261A] focus:outline-none"
            />
          </div>
          {(searchTerm || filterType !== 'all' || filterCurrency !== 'all' || filterGroup !== 'all' || filterStatus !== 'all' || dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setFilterType('all');
                setFilterCurrency('all');
                setFilterGroup('all');
                setFilterStatus('all');
                setDateFrom('');
                setDateTo('');
              }}
              className="px-3 py-1.5 text-xs font-semibold text-[#663A29] hover:bg-[#FAF4E4] border border-[#663A29]/15 rounded-lg transition-colors"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#FAF4E4]/70 border-b border-[#663A29]/10 text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider">
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Descripción</th>
                <th className="py-3 px-4">Categoría</th>
                <th className="py-3 px-4">Cuenta</th>
                <th className="py-3 px-4 text-right">Importe Orig.</th>
                <th className="py-3 px-4 text-right">Equiv. CNY</th>
                <th className="py-3 px-4 text-center">Estado</th>
                <th className="py-3 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#663A29]/6">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#8E6554]">
                    No se encontraron transacciones que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const acc = accounts.find((a) => a.id === t.accountId);
                  return (
                    <tr key={t.id} className="hover:bg-[#FAF4E4]/30 transition-colors">
                      <td className="py-3 px-4 text-[#8E6554] whitespace-nowrap">
                        {t.date}
                      </td>

                      <td className="py-3 px-4 font-medium text-[#46261A]">
                        <div>
                          <span>{t.description}</span>
                          {t.notes && (
                            <span className="block text-[10px] text-[#8E6554]/80 italic">
                              {t.notes}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-[#8E6554] whitespace-nowrap">
                        <span>{t.categoryGroup}</span>
                        <span className="mx-1">·</span>
                        <span className="text-[#46261A]">{t.categoryName}</span>
                      </td>

                      <td className="py-3 px-4 text-[#8E6554] whitespace-nowrap">
                        {acc?.name || t.accountId}
                      </td>

                      <td className="py-3 px-4 text-right font-semibold whitespace-nowrap">
                        <span
                          className={
                            t.type === 'ingreso'
                              ? 'text-emerald-700'
                              : t.type === 'transferencia'
                              ? 'text-[#663A29]'
                              : 'text-[#46261A]'
                          }
                        >
                          {t.type === 'ingreso' ? '+' : t.type === 'transferencia' ? '⇄' : '-'}
                          {formatMoney(t.amount, t.currency)}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right text-[#46261A] font-medium whitespace-nowrap">
                        {formatMoney(t.amountCNY, 'CNY')}
                        {t.currency !== 'CNY' && (
                          <span className="block text-[9px] text-[#8E6554]">
                            T.C. {t.exchangeRateToCNY}
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <button
                          onClick={() =>
                            updateTransaction({
                              ...t,
                              status: t.status === 'pagado' ? 'pendiente' : 'pagado',
                            })
                          }
                          className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors ${
                            t.status === 'pagado'
                              ? 'bg-[#F0F7ED] border-[#7CA677]/30 text-[#2B4B27]'
                              : 'bg-[#FFF7E8] border-[#D4A359]/30 text-[#6A4712]'
                          }`}
                        >
                          {t.status === 'pagado' ? 'Pagado' : 'Pendiente'}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setEditingTx(t)}
                            title="Editar"
                            className="p-1 rounded-md text-[#8E6554] hover:text-[#46261A] hover:bg-[#663A29]/8"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => deleteTransaction(t.id)}
                            title="Eliminar"
                            className="p-1 rounded-md text-[#8E6554] hover:text-[#B96B74] hover:bg-[#B96B74]/10"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl space-y-4">
            <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
              Editar Transacción
            </h3>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Descripción
                </label>
                <input
                  type="text"
                  value={editingTx.description}
                  onChange={(e) => setEditingTx({ ...editingTx, description: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Importe ({editingTx.currency})
                </label>
                <input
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
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Fecha
                </label>
                <input
                  type="date"
                  value={editingTx.date}
                  onChange={(e) => setEditingTx({ ...editingTx, date: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Notas
                </label>
                <input
                  type="text"
                  value={editingTx.notes || ''}
                  onChange={(e) => setEditingTx({ ...editingTx, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
              <button
                onClick={() => setEditingTx(null)}
                className="px-3.5 py-1.5 text-xs text-[#8E6554] hover:text-[#46261A]"
              >
                Cancelar
              </button>
              <button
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
