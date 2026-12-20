import React, { useMemo, useState } from 'react';
import { BarChart3, Plus, Upload } from 'lucide-react';
import { useFinance } from '../../context/FinanceContext';
import type { Currency } from '../../types/finance';
import { convertCurrency, formatMoney } from '../../utils/finance';
import {
  ANALYTICS_PERIOD_OPTIONS,
  AnalyticsPeriod,
  computeCategoryDonutData,
  computeDailyCumulativeExpenses,
  computeKpiComparison,
  computeMonthlyComparisonData,
  filterTransactionsByPeriod,
  isConfirmedFlow,
} from '../../utils/analytics';
import {
  CategoryDonutChart,
  DailyCumulativeAreaChart,
  MonthlyComparisonBarChart,
} from '../analytics/AnalyticsCharts';
import { TrendBadge } from '../TrendBadge';

interface AnalyticsViewProps {
  onOpenQuickAdd: () => void;
  onOpenWeChatImport: () => void;
}

const CURRENCIES: Currency[] = ['CNY', 'USD', 'ARS'];

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  onOpenQuickAdd,
  onOpenWeChatImport,
}) => {
  const { transactions, exchangeRates, displayCurrency, setDisplayCurrency } = useFinance();
  const [period, setPeriod] = useState<AnalyticsPeriod>('quarter');

  const now = useMemo(() => new Date(), []);

  const periodConfirmedCount = useMemo(
    () => filterTransactionsByPeriod(transactions, period, now).filter(isConfirmedFlow).length,
    [transactions, period, now]
  );

  const kpi = useMemo(
    () => computeKpiComparison(transactions, period, now),
    [transactions, period, now]
  );

  const monthlyData = useMemo(
    () => computeMonthlyComparisonData(transactions, period, now),
    [transactions, period, now]
  );

  const donutData = useMemo(
    () => computeCategoryDonutData(transactions, period, now),
    [transactions, period, now]
  );

  const dailyCumulative = useMemo(
    () => computeDailyCumulativeExpenses(transactions, now),
    [transactions, now]
  );

  const toDisplay = (amountCNY: number) =>
    convertCurrency(amountCNY, 'CNY', displayCurrency, exchangeRates);

  const currentMonthName = new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(now);

  return (
    <div className="space-y-6 pb-20">
      {/* Toolbar: Title + Global Period Selector + Currency Switch */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Analytics y Tendencias
          </h2>
          <p className="text-xs text-[#8E6554] mt-0.5">
            Ingresos, gastos, distribución por categoría y evolución diaria acumulada
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Global Period Selector */}
          <div
            role="group"
            aria-label="Selector de período"
            className="inline-flex items-center p-1 bg-[#F5EEDC] border border-[#663A29]/12 rounded-xl overflow-x-auto max-w-full"
          >
            {ANALYTICS_PERIOD_OPTIONS.map((opt) => {
              const active = period === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPeriod(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                    active
                      ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs'
                      : 'text-[#663A29] hover:text-[#46261A] hover:bg-[#FFFDF8]/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {/* Base currency display toggle */}
          <div
            role="group"
            aria-label="Moneda de visualización"
            className="inline-flex items-center p-1 bg-[#FFFDF8] border border-[#663A29]/12 rounded-xl"
          >
            {CURRENCIES.map((c) => {
              const active = displayCurrency === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDisplayCurrency(c)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#46261A] text-[#FBF5DB]'
                      : 'text-[#8E6554] hover:text-[#46261A]'
                  }`}
                >
                  {c}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* KPI Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#8E6554]">
            <span className="font-semibold tracking-wide">Balance neto</span>
            <span className="tabular-nums text-[11px]">{displayCurrency}</span>
          </div>
          <p
            className={`text-2xl md:text-3xl font-serif-display font-bold tabular-nums ${
              kpi.currentBalanceCNY >= 0 ? 'text-[#46261A]' : 'text-[#8F2F39]'
            }`}
          >
            {kpi.currentBalanceCNY > 0 ? '+' : ''}
            {formatMoney(toDisplay(kpi.currentBalanceCNY), displayCurrency)}
          </p>
          <div>
            <TrendBadge
              deltaPercent={kpi.balanceDeltaPercent}
              label={kpi.comparisonLabel}
            />
          </div>
        </div>

        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#8E6554]">
            <span className="font-semibold tracking-wide">Ingresos confirmados</span>
            <span className="tabular-nums text-[11px]">{displayCurrency}</span>
          </div>
          <p className="text-2xl md:text-3xl font-serif-display font-bold text-[#215A3E] tabular-nums">
            {formatMoney(toDisplay(kpi.currentIncomeCNY), displayCurrency)}
          </p>
          <div>
            <TrendBadge
              deltaPercent={kpi.incomeDeltaPercent}
              label={kpi.comparisonLabel}
            />
          </div>
        </div>

        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl flex flex-col justify-between gap-1.5">
          <div className="flex items-center justify-between text-xs text-[#8E6554]">
            <span className="font-semibold tracking-wide">Gastos y deudas pagadas</span>
            <span className="tabular-nums text-[11px]">{displayCurrency}</span>
          </div>
          <p className="text-2xl md:text-3xl font-serif-display font-bold text-[#46261A] tabular-nums">
            {formatMoney(toDisplay(kpi.currentExpensesCNY), displayCurrency)}
          </p>
          <div>
            <TrendBadge
              deltaPercent={kpi.expensesDeltaPercent}
              label={kpi.comparisonLabel}
              invertPolarity
            />
          </div>
        </div>
      </section>

      {/* Empty state if zero confirmed transactions in selected period */}
      {periodConfirmedCount === 0 ? (
        <section className="bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl px-6 py-14 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#FAF4E4] border border-[#663A29]/12 flex items-center justify-center mx-auto text-[#663A29]">
            <BarChart3 className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-serif-display font-semibold text-[#46261A] mt-4">
            Aún no hay movimientos confirmados en este período
          </h3>
          <p className="text-xs text-[#8E6554] max-w-md mx-auto mt-1.5 leading-relaxed">
            Importá un estado de cuenta CSV de WeChat Pay o registrá tu primer gasto manual para ver el análisis mensual, las categorías y la curva diaria acumulada.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenWeChatImport}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              <span>Importar CSV (WeChat)</span>
            </button>
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#FAF4E4] hover:bg-[#F5EEDC] border border-[#663A29]/20 text-[#46261A] rounded-xl text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar gasto manual</span>
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* 1. Grouped Bar Chart: Income vs Expenses per month */}
          <section className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-5 md:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#663A29]/10">
              <div>
                <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                  Ingresos vs. Gastos por Mes
                </h3>
                <p className="text-xs text-[#8E6554]">
                  Pasá el cursor sobre cada mes para ver el balance neto resultante
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs text-[#663A29]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#2F6B4F] inline-block" />
                  Ingresos
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#B96B74] inline-block" />
                  Gastos
                </span>
              </div>
            </div>
            <div className="mt-4">
              <MonthlyComparisonBarChart
                data={monthlyData}
                currency={displayCurrency}
                exchangeRates={exchangeRates}
              />
            </div>
          </section>

          {/* 2 & 3. Category Donut + Daily Cumulative Area */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <section className="xl:col-span-6 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-5 md:p-6">
              <div className="pb-4 border-b border-[#663A29]/10">
                <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                  Desglose por Categoría
                </h3>
                <p className="text-xs text-[#8E6554]">
                  Distribución porcentual de gastos según el período seleccionado
                </p>
              </div>
              <div className="mt-4">
                {donutData.items.length === 0 ? (
                  <div className="py-16 text-center text-xs text-[#8E6554]">
                    No se registraron gastos en este período.
                  </div>
                ) : (
                  <CategoryDonutChart
                    items={donutData.items}
                    totalCNY={donutData.totalCNY}
                    currency={displayCurrency}
                    exchangeRates={exchangeRates}
                  />
                )}
              </div>
            </section>

            <section className="xl:col-span-6 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-5 md:p-6">
              <div className="flex items-start justify-between gap-2 pb-4 border-b border-[#663A29]/10">
                <div>
                  <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                    Evolución Diaria Acumulada
                  </h3>
                  <p className="text-xs text-[#8E6554]">
                    Gasto acumulado día por día durante {currentMonthName}
                  </p>
                </div>
                {dailyCumulative.length > 0 && (
                  <span className="text-xs font-semibold text-[#46261A] tabular-nums whitespace-nowrap">
                    {formatMoney(
                      toDisplay(dailyCumulative[dailyCumulative.length - 1].cumulativeExpense),
                      displayCurrency
                    )}
                  </span>
                )}
              </div>
              <div className="mt-4">
                {dailyCumulative.length === 0 ? (
                  <div className="py-16 text-center text-xs text-[#8E6554] space-y-3">
                    <p>Sin gastos registrados en {currentMonthName} todavía.</p>
                    <button
                      type="button"
                      onClick={onOpenQuickAdd}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A] font-semibold hover:bg-[#F5EEDC]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar gasto</span>
                    </button>
                  </div>
                ) : (
                  <DailyCumulativeAreaChart
                    data={dailyCumulative}
                    currency={displayCurrency}
                    exchangeRates={exchangeRates}
                  />
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
};
