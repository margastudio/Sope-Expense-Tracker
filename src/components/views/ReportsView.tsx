import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { formatMoney, convertCurrency } from '../../utils/finance';
import { Download } from 'lucide-react';

export const ReportsView: React.FC = () => {
  const {
    transactions,
    categories,
    accounts,
    exchangeRates,
  } = useFinance();

  const [period, setPeriod] = useState<'month' | 'quarter' | 'year'>('month');

  const periodTransactions = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIdx = now.getMonth(); // 0-11
    const currentMonthPrefix = now.toISOString().slice(0, 7);

    return transactions.filter((t) => {
      if (period === 'month') {
        return t.date.startsWith(currentMonthPrefix);
      }
      if (period === 'year') {
        return t.date.startsWith(`${currentYear}-`);
      }
      // quarter: last 3 months including current
      const txDate = new Date(t.date);
      const monthsDiff =
        (currentYear - txDate.getFullYear()) * 12 + (currentMonthIdx - txDate.getMonth());
      return monthsDiff >= 0 && monthsDiff <= 2;
    });
  }, [transactions, period]);

  // 1. Gastos por categoría / grupo
  const expensesByGroup = useMemo(() => {
    const groups: Record<string, number> = {
      PERSONAL: 0,
      VIVIENDA: 0,
      EDUCACIÓN: 0,
      TRABAJO: 0,
      MASCOTA: 0,
      VIAJES: 0,
    };

    periodTransactions.forEach((t) => {
      if (t.status === 'pagado' && (t.type === 'gasto' || t.type === 'pago_deuda')) {
        const grp = t.categoryGroup || 'PERSONAL';
        groups[grp] = (groups[grp] || 0) + t.amountCNY;
      }
    });

    const total = Object.values(groups).reduce((a, b) => a + b, 0);
    return Object.entries(groups).map(([group, amount]) => ({
      group,
      amount,
      percentage: total > 0 ? Math.round((amount / total) * 100) : 0,
    }));
  }, [periodTransactions]);

  // 2. Ingresos por fuente
  const incomeBySource = useMemo(() => {
    const sources: Record<string, number> = {};
    periodTransactions.forEach((t) => {
      if (t.status === 'pagado' && t.type === 'ingreso') {
        const src = t.categoryName || 'Otros';
        sources[src] = (sources[src] || 0) + t.amountCNY;
      }
    });
    return Object.entries(sources).map(([source, amount]) => ({ source, amount }));
  }, [periodTransactions]);

  // 3. Distribución por monedas
  const currencyDistribution = useMemo(() => {
    let cnyTotal = 0;
    let usdInCNY = 0;
    let arsInCNY = 0;

    accounts.forEach((acc) => {
      if (acc.currency === 'CNY') {
        cnyTotal += acc.balance;
      } else if (acc.currency === 'USD') {
        usdInCNY += convertCurrency(acc.balance, 'USD', 'CNY', exchangeRates);
      } else if (acc.currency === 'ARS') {
        arsInCNY += convertCurrency(acc.balance, 'ARS', 'CNY', exchangeRates);
      }
    });

    const total = cnyTotal + usdInCNY + arsInCNY;
    return [
      { currency: 'CNY', amountCNY: cnyTotal, pct: total > 0 ? Math.round((cnyTotal / total) * 100) : 100 },
      { currency: 'USD', amountCNY: usdInCNY, pct: total > 0 ? Math.round((usdInCNY / total) * 100) : 0 },
      { currency: 'ARS', amountCNY: arsInCNY, pct: total > 0 ? Math.round((arsInCNY / total) * 100) : 0 },
    ];
  }, [accounts, exchangeRates]);

  // 4. Presupuesto vs Real
  const budgetVsReal = useMemo(() => {
    return categories.slice(0, 6).map((cat) => {
      let spent = 0;
      periodTransactions.forEach((t) => {
        if (
          t.categoryGroup === cat.group &&
          t.categoryName === cat.name &&
          t.status === 'pagado' &&
          t.type === 'gasto'
        ) {
          spent += t.amountCNY;
        }
      });
      return {
        name: cat.name,
        budget: cat.monthlyBudgetCNY,
        spent,
      };
    });
  }, [categories, periodTransactions]);

  // Download CSV
  const handleExportCSV = () => {
    const headers = ['Fecha', 'Descripción', 'Tipo', 'Moneda', 'Importe', 'CNY', 'Grupo', 'Categoría'];
    const rows = periodTransactions.map((t) =>
      [t.date, `"${t.description}"`, t.type, t.currency, t.amount, t.amountCNY, t.categoryGroup, t.categoryName].join(',')
    );
    const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = `sope_reporte_${period}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Reportes y Analíticas Financieras
          </h2>
          <p className="text-xs text-[#8E6554]">
            Visualización de patrones de gasto, fuentes de ingresos y composición patrimonial
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Period Selector */}
          <div className="flex p-1 bg-[#F5EEDC] border border-[#663A29]/10 rounded-2xl text-xs">
            <button
              onClick={() => setPeriod('month')}
              className={`px-3 py-1.5 rounded-xl font-medium transition-all ${
                period === 'month' ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs' : 'text-[#663A29]'
              }`}
            >
              Este Mes
            </button>
            <button
              onClick={() => setPeriod('quarter')}
              className={`px-3 py-1.5 rounded-xl font-medium transition-all ${
                period === 'quarter' ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs' : 'text-[#663A29]'
              }`}
            >
              Trimestre
            </button>
            <button
              onClick={() => setPeriod('year')}
              className={`px-3 py-1.5 rounded-xl font-medium transition-all ${
                period === 'year' ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs' : 'text-[#663A29]'
              }`}
            >
              Año Completo
            </button>
          </div>

          <button
            onClick={handleExportCSV}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#FFFDF8] border border-[#663A29]/15 rounded-xl text-xs font-semibold text-[#663A29] hover:bg-[#FAF4E4] transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Grid 1: Gastos por Categoría & Distribución por Monedas */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Gastos por Categoría */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
            <h3 className="text-base font-serif-display font-semibold text-[#46261A]">
              Gastos por Grupo de Categoría
            </h3>
            <span className="text-xs text-[#8E6554]">Base CNY</span>
          </div>

          <div className="mt-5 space-y-3.5">
            {expensesByGroup.map((item) => (
              <div key={item.group} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-[#46261A]">{item.group}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-[#8E6554]">{item.percentage}%</span>
                    <span className="font-semibold text-[#46261A]">{formatMoney(item.amount, 'CNY')}</span>
                  </div>
                </div>
                <div className="h-2 w-full bg-[#FAF4E4] rounded-full overflow-hidden border border-[#663A29]/10">
                  <div
                    className="h-full bg-[#663A29] rounded-full transition-all duration-300"
                    style={{ width: `${Math.max(4, item.percentage)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Distribución por Monedas */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-base font-serif-display font-semibold text-[#46261A]">
                Distribución de Patrimonio por Moneda
              </h3>
              <span className="text-xs text-[#8E6554]">CNY · USD · ARS</span>
            </div>

            <div className="mt-5 space-y-4">
              {currencyDistribution.map((c) => (
                <div key={c.currency} className="p-3.5 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl flex items-center justify-between text-xs">
                  <div>
                    <span className="font-bold text-sm text-[#46261A]">{c.currency}</span>
                    <span className="text-[11px] text-[#8E6554] block mt-0.5">
                      {c.currency === 'CNY' ? 'Moneda local operativa' : c.currency === 'USD' ? 'Divisa internacional' : 'Moneda origen'}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-semibold text-sm text-[#46261A] block">
                      {formatMoney(c.amountCNY, 'CNY')}
                    </span>
                    <span className="text-[10px] text-[#8E6554] font-medium">{c.pct}% del total</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#663A29]/10 text-xs text-[#8E6554]">
            Tipos de cambio manuales actualizables en la sección de Ajustes.
          </div>
        </div>
      </div>

      {/* Grid 2: Presupuesto vs Real & Ingresos por Fuente */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Presupuesto vs Real */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
            <h3 className="text-base font-serif-display font-semibold text-[#46261A]">
              Presupuesto vs. Gastos Reales
            </h3>
            <span className="text-xs text-[#8E6554]">Principales Rubros</span>
          </div>

          <div className="mt-5 space-y-4">
            {budgetVsReal.map((item) => {
              const pct = item.budget > 0 ? Math.min(100, Math.round((item.spent / item.budget) * 100)) : 0;
              return (
                <div key={item.name} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium text-[#46261A]">{item.name}</span>
                    <span className="text-[#8E6554]">
                      {formatMoney(item.spent, 'CNY')} de {formatMoney(item.budget, 'CNY')}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#FAF4E4] rounded-full overflow-hidden border border-[#663A29]/10">
                    <div
                      className="h-full bg-emerald-700 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Ingresos por Fuente */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-base font-serif-display font-semibold text-[#46261A]">
                Ingresos Cobrados por Fuente
              </h3>
              <span className="text-xs text-[#8E6554]">Freelance</span>
            </div>

            <div className="mt-5 space-y-3">
              {incomeBySource.length === 0 ? (
                <p className="text-xs text-[#8E6554] py-8 text-center">
                  Aún no hay cobros registrados en este período.
                </p>
              ) : (
                incomeBySource.map((s) => (
                  <div
                    key={s.source}
                    className="p-3 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl flex items-center justify-between text-xs"
                  >
                    <span className="font-medium text-[#46261A]">{s.source}</span>
                    <span className="font-semibold text-emerald-800">{formatMoney(s.amount, 'CNY')}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#663A29]/10 text-xs text-[#8E6554]">
            Proyectos confirmados en pipeline: Marga Studio (¥8.500) y Modelaje Shanghai (¥4.200).
          </div>
        </div>
      </div>
    </div>
  );
};
