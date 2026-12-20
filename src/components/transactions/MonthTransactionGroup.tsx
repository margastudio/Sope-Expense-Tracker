import React from 'react';
import { ChevronDown, ChevronRight, Edit2, Trash2 } from 'lucide-react';
import type { Account, Transaction } from '../../types/finance';
import type { MonthlyTransactionGroup } from '../../utils/transactionGrouping';
import { formatMoney } from '../../utils/finance';

interface MonthTransactionGroupProps {
  group: MonthlyTransactionGroup;
  accounts: Account[];
  isExpanded: boolean;
  onToggleExpand: (monthKey: string) => void;
  onToggleStatus: (tx: Transaction) => void;
  onEdit: (tx: Transaction) => void;
  onDelete: (id: string) => void;
}

export const MonthTransactionGroup: React.FC<MonthTransactionGroupProps> = ({
  group,
  accounts,
  isExpanded,
  onToggleExpand,
  onToggleStatus,
  onEdit,
  onDelete,
}) => {
  const balancePositive = group.netBalanceCNY >= 0;

  return (
    <section
      aria-label={`Movimientos de ${group.label}`}
      className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl overflow-hidden shadow-xs"
    >
      <button
        type="button"
        aria-expanded={isExpanded}
        onClick={() => onToggleExpand(group.monthKey)}
        className="w-full px-5 py-3.5 bg-[#FAF4E4]/70 hover:bg-[#F5EEDC] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-left"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {isExpanded ? (
            <ChevronDown className="w-4 h-4 text-[#663A29] shrink-0" />
          ) : (
            <ChevronRight className="w-4 h-4 text-[#663A29] shrink-0" />
          )}
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5 min-w-0">
            <h3 className="text-base font-serif-display font-semibold text-[#46261A]">
              {group.label}
            </h3>
            <span className="text-[11px] font-medium text-[#8E6554] tabular-nums">
              {group.count} {group.count === 1 ? 'movimiento' : 'movimientos'}
            </span>
            {group.pendingCount > 0 && (
              <span className="text-[11px] font-medium text-[#6A4712] tabular-nums">
                · {group.pendingCount} {group.pendingCount === 1 ? 'pendiente' : 'pendientes'}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] pl-6 sm:pl-0 tabular-nums">
          <div className="flex items-center gap-1">
            <span className="text-[#8E6554]">Ingresos:</span>
            <span className="font-semibold text-[#215A3E]">
              +{formatMoney(group.incomeCNY, 'CNY')}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <span className="text-[#8E6554]">Gastos:</span>
            <span className="font-semibold text-[#8B353F]">
              -{formatMoney(group.expensesCNY, 'CNY')}
            </span>
          </div>
          <div className="flex items-center gap-1 pl-2 sm:border-l sm:border-[#663A29]/15">
            <span className="text-[#8E6554]">Balance:</span>
            <span
              className={`font-semibold ${
                balancePositive ? 'text-[#215A3E]' : 'text-[#8B353F]'
              }`}
            >
              {balancePositive ? '+' : ''}
              {formatMoney(group.netBalanceCNY, 'CNY')}
            </span>
          </div>
        </div>
      </button>

      {isExpanded && (
        <div className="overflow-x-auto border-t border-[#663A29]/10">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#FAF4E4]/35 border-b border-[#663A29]/8 text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider">
                <th className="py-2.5 px-4">Fecha</th>
                <th className="py-2.5 px-4">Descripción</th>
                <th className="py-2.5 px-4">Categoría</th>
                <th className="py-2.5 px-4">Cuenta</th>
                <th className="py-2.5 px-4 text-right">Importe Orig.</th>
                <th className="py-2.5 px-4 text-right">Equiv. CNY</th>
                <th className="py-2.5 px-4 text-center">Estado</th>
                <th className="py-2.5 px-4 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#663A29]/6">
              {group.transactions.map((t) => {
                const acc = accounts.find((a) => a.id === t.accountId);
                return (
                  <tr key={t.id} className="hover:bg-[#FAF4E4]/30 transition-colors">
                    <td className="py-3 px-4 text-[#8E6554] whitespace-nowrap tabular-nums">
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

                    <td className="py-3 px-4 text-right font-semibold whitespace-nowrap tabular-nums">
                      <span
                        className={
                          t.type === 'ingreso'
                            ? 'text-[#215A3E]'
                            : t.type === 'transferencia'
                            ? 'text-[#663A29]'
                            : 'text-[#46261A]'
                        }
                      >
                        {t.type === 'ingreso' ? '+' : t.type === 'transferencia' ? '⇄' : '-'}
                        {formatMoney(t.amount, t.currency)}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-right text-[#46261A] font-medium whitespace-nowrap tabular-nums">
                      {formatMoney(t.amountCNY, 'CNY')}
                      {t.currency !== 'CNY' && (
                        <span className="block text-[9px] text-[#8E6554]">
                          T.C. {t.exchangeRateToCNY}
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onToggleStatus(t)}
                        aria-label={`Cambiar estado de ${t.description} (${t.status})`}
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
                          type="button"
                          onClick={() => onEdit(t)}
                          title="Editar"
                          aria-label={`Editar ${t.description}`}
                          className="p-1 rounded-md text-[#8E6554] hover:text-[#46261A] hover:bg-[#663A29]/8"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(t.id)}
                          title="Eliminar"
                          aria-label={`Eliminar ${t.description}`}
                          className="p-1 rounded-md text-[#8E6554] hover:text-[#B96B74] hover:bg-[#B96B74]/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
