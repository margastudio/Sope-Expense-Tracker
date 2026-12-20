import React from 'react';
import { useFinance } from '../../context/FinanceContext';
import { convertCurrency, formatMoney } from '../../utils/finance';
import { computeKpiComparison } from '../../utils/analytics';
import type { Currency } from '../../types/finance';
import {
  ShieldAlert,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  ArrowRight,
  Target,
  CreditCard,
  Wallet,
  Upload,
} from 'lucide-react';
import { GeminiQuickInput } from '../GeminiQuickInput';
import { TrendBadge } from '../TrendBadge';

interface OverviewViewProps {
  onNavigate: (tab: string) => void;
  onOpenQuickAdd: () => void;
  onOpenAuth?: () => void;
}

export const OverviewView: React.FC<OverviewViewProps> = ({ onNavigate, onOpenAuth }) => {
  const {
    totalLiquidBalanceCNY,
    totalSavingsCNY,
    totalNetWorthCNY,
    safeToSpendResult,
    monthlyIncomeCNY,
    monthlyExpensesCNY,
    monthlyBalanceCNY,
    commitments,
    toggleCommitmentStatus,
    goals,
    debts,
    categories,
    transactions,
    exchangeRates,
    displayCurrency,
    setDisplayCurrency,
    needsInitialUpload,
    uploadLocalToSupabase,
    syncStatus,
  } = useFinance();

  const kpiTrend = React.useMemo(
    () => computeKpiComparison(transactions, 'month', new Date()),
    [transactions]
  );

  const toDisplay = (amountCNY: number) =>
    convertCurrency(amountCNY, 'CNY', displayCurrency, exchangeRates);

  // Total planned commitments sum
  const pendingCommitments = commitments.filter((c) => c.status !== 'Pagado');
  const totalCommitmentsAmount = pendingCommitments.reduce((sum, c) => sum + c.amountCNY, 0);

  // Total monthly budget
  const totalBudgetCNY = categories.reduce((sum, c) => sum + c.monthlyBudgetCNY, 0);
  const budgetRemaining = Math.max(0, totalBudgetCNY - monthlyExpensesCNY);
  const budgetUsedPercentage = totalBudgetCNY > 0 ? Math.min(100, Math.round((monthlyExpensesCNY / totalBudgetCNY) * 100)) : 0;

  return (
    <div className="space-y-8 pb-16">
      {/* ------------------------------------------------------------- */}
      {/* 1. HERO INDICATOR: SAFE TO SPEND                              */}
      {/* ------------------------------------------------------------- */}
      <section className="bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 md:p-8 shadow-[0_4px_24px_rgba(102,58,41,0.06)] relative overflow-hidden">
        {/* Subtle decorative watermark */}
        <div className="absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-[#E8B4B8]/15 via-transparent to-transparent pointer-events-none rounded-full blur-2xl" />

        <div className="relative z-10">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#663A29]/10">
            <div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-[11px] uppercase tracking-widest font-semibold text-[#8E6554]">
                  Cálculo de Liquidez Real · No confundir saldo bancario con dinero libre
                </span>
                <span className="hidden sm:inline text-xs text-[#8E6554]">·</span>
                <span className="text-xs font-medium text-[#663A29] whitespace-nowrap">Moneda Base: CNY</span>
              </div>
              <h2 className="text-3xl md:text-5xl font-serif-display font-bold text-[#46261A] tracking-tight mt-1">
                Safe to Spend: {formatMoney(safeToSpendResult.safeToSpend, 'CNY')}
              </h2>
              <p className="text-xs md:text-sm text-[#8E6554] mt-1.5 max-w-2xl">
                Dinero que puedes gastar hoy tras descontar alquiler, comida, servicios, deuda UDE y compromisos esenciales previstos.
              </p>
            </div>

            {/* Status callout badge */}
            <div className="flex flex-col items-start md:items-end">
              <div
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border text-xs font-semibold ${
                  safeToSpendResult.statusLevel === 'critical'
                    ? 'bg-[#FDF0EE] border-[#B96B74]/40 text-[#6B282F]'
                    : safeToSpendResult.statusLevel === 'caution'
                    ? 'bg-[#FFF7E8] border-[#D4A359]/40 text-[#6A4712]'
                    : 'bg-[#F0F7ED] border-[#7CA677]/40 text-[#2B4B27]'
                }`}
              >
                {safeToSpendResult.statusLevel === 'critical' ? (
                  <ShieldAlert className="w-4 h-4 text-[#B96B74]" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#7CA677]" />
                )}
                <span>
                  {safeToSpendResult.statusLevel === 'critical'
                    ? 'Margen ajustado (Atención)'
                    : safeToSpendResult.statusLevel === 'caution'
                    ? 'Margen moderado'
                    : 'Liquidez controlada'}
                </span>
              </div>
              <span className="text-[11px] text-[#8E6554] mt-1">
                {safeToSpendResult.percentageCommitted}% de liquidez ya comprometida
              </span>
            </div>
          </div>

          {/* Real Equation Breakdown Grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
            <div className="p-4 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
              <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                Dinero total disponible
              </span>
              <span className="text-xl font-serif-display font-semibold text-[#46261A] mt-0.5 block">
                {formatMoney(totalLiquidBalanceCNY, 'CNY')}
              </span>
              <span className="text-[11px] text-[#8E6554] mt-1 block">
                Alipay, WeChat & cuentas
              </span>
            </div>

            <div className="p-4 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
              <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                Menos compromisos previstos
              </span>
              <span className="text-xl font-serif-display font-semibold text-[#B96B74] mt-0.5 block">
                -{formatMoney(totalCommitmentsAmount, 'CNY')}
              </span>
              <span className="text-[11px] text-[#8E6554] mt-1 block">
                {pendingCommitments.length} obligaciones fijas
              </span>
            </div>

            <div className="p-4 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
              <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                Límite de gasto diario
              </span>
              <span className="text-xl font-serif-display font-semibold text-[#46261A] mt-0.5 block">
                {formatMoney(safeToSpendResult.dailyAllowance, 'CNY')} / día
              </span>
              <span className="text-[11px] text-[#8E6554] mt-1 block">
                Para los próximos 30 días
              </span>
            </div>

            <div className="p-4 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
              <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                Límite semanal seguro
              </span>
              <span className="text-xl font-serif-display font-semibold text-[#46261A] mt-0.5 block">
                {formatMoney(safeToSpendResult.weeklyAllowance, 'CNY')} / sem
              </span>
              <span className="text-[11px] text-[#8E6554] mt-1 block">
                Ritmo sostenible libre
              </span>
            </div>
          </div>
        </div>
      </section>

      {needsInitialUpload && (
        <section className="bg-[#FFF7E8] border border-[#D4A359]/40 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#6A4712]">
          <div>
            <p className="font-semibold">Tu cuenta de Supabase está lista para recibir tus movimientos actuales</p>
            <p className="mt-0.5 opacity-90">
              Subí tus cuentas y movimientos locales a Supabase sin duplicar ni perder datos.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncStatus === 'syncing'}
              onClick={() => void uploadLocalToSupabase()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold hover:bg-[#46261A] disabled:opacity-50 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Subir datos a Supabase</span>
            </button>
            {onOpenAuth && (
              <button
                type="button"
                onClick={onOpenAuth}
                className="px-3 py-2 text-[#663A29] font-semibold hover:underline whitespace-nowrap"
              >
                Ver cuenta
              </button>
            )}
          </div>
        </section>
      )}

      {/* ------------------------------------------------------------- */}
      {/* 1.5 ASISTENTE GEMINI PARA REGISTRO AUTOMÁTICO                 */}
      {/* ------------------------------------------------------------- */}
      <GeminiQuickInput />

      {/* ------------------------------------------------------------- */}
      {/* 2. STATS ROW: PATRIMONIO, GASTOS, INGRESOS, BALANCE           */}
      {/* ------------------------------------------------------------- */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-xs text-[#8E6554]">
            <span className="font-semibold text-[#46261A]">Resumen del mes</span>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="font-semibold text-[#663A29] hover:underline inline-flex items-center gap-1"
            >
              Ver Analytics <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div
            role="group"
            aria-label="Cambiar moneda de visualización KPI"
            className="inline-flex items-center p-0.5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-lg"
          >
            {(['CNY', 'USD', 'ARS'] as Currency[]).map((c) => {
              const active = displayCurrency === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setDisplayCurrency(c)}
                  className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Patrimonio Neto */}
          <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-[#8E6554] text-xs">
                <span className="font-semibold uppercase tracking-wider text-[10px]">Patrimonio Neto</span>
                <Wallet className="w-4 h-4 text-[#8E6554]" />
              </div>
              <p className="text-2xl font-serif-display font-semibold text-[#46261A] mt-2 tabular-nums">
                {formatMoney(toDisplay(totalNetWorthCNY), displayCurrency)}
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-[#8E6554] mt-1 tabular-nums">
                <span>Ahorros: {formatMoney(toDisplay(totalSavingsCNY), displayCurrency)}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('savings')}
              className="mt-2.5 text-[11px] font-semibold text-[#663A29] hover:underline flex items-center gap-1 self-start"
            >
              Ver ahorros y patrimonio <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          {/* Ingresos del Mes */}
          <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-[#8E6554] text-xs">
                <span className="font-semibold uppercase tracking-wider text-[10px]">Ingresos del Mes</span>
                <TrendingUp className="w-4 h-4 text-[#215A3E]" />
              </div>
              <p className="text-2xl font-serif-display font-semibold text-[#215A3E] mt-2 tabular-nums">
                {formatMoney(toDisplay(monthlyIncomeCNY), displayCurrency)}
              </p>
              <p className="text-[11px] text-[#8E6554] mt-1">
                Solo efectivamente cobrados
              </p>
            </div>
            <div className="mt-2.5">
              <TrendBadge deltaPercent={kpiTrend.incomeDeltaPercent} label="vs mes pasado" />
            </div>
          </div>

          {/* Gastos del Mes */}
          <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-[#8E6554] text-xs">
                <span className="font-semibold uppercase tracking-wider text-[10px]">Gastos del Mes</span>
                <TrendingDown className="w-4 h-4 text-[#B96B74]" />
              </div>
              <p className="text-2xl font-serif-display font-semibold text-[#46261A] mt-2 tabular-nums">
                {formatMoney(toDisplay(monthlyExpensesCNY), displayCurrency)}
              </p>
              <p className="text-[11px] text-[#8E6554] mt-1">
                Efectuados en {new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date())}
              </p>
            </div>
            <div className="mt-2.5">
              <TrendBadge
                deltaPercent={kpiTrend.expensesDeltaPercent}
                label="vs mes pasado"
                invertPolarity
              />
            </div>
          </div>

          {/* Balance Mensual */}
          <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between text-[#8E6554] text-xs">
                <span className="font-semibold uppercase tracking-wider text-[10px]">Balance Mensual</span>
                <span className={`text-xs font-semibold ${monthlyBalanceCNY >= 0 ? 'text-[#215A3E]' : 'text-[#8F2F39]'}`}>
                  {monthlyBalanceCNY >= 0 ? '+Neto' : '-Déficit'}
                </span>
              </div>
              <p className={`text-2xl font-serif-display font-semibold mt-2 tabular-nums ${monthlyBalanceCNY >= 0 ? 'text-[#46261A]' : 'text-[#8F2F39]'}`}>
                {formatMoney(toDisplay(monthlyBalanceCNY), displayCurrency)}
              </p>
              <p className="text-[11px] text-[#8E6554] mt-1">
                Ingresos cobrados - gastos
              </p>
            </div>
            <div className="mt-2.5">
              <TrendBadge deltaPercent={kpiTrend.balanceDeltaPercent} label="vs mes pasado" />
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* 3. RESUMEN VISUAL DEL PRESUPUESTO MENSUAL                     */}
      {/* ------------------------------------------------------------- */}
      <section className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#663A29]/10">
          <div>
            <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
              Presupuesto Mensual Consolidado
            </h3>
            <p className="text-xs text-[#8E6554]">
              Control de ejecución del gasto respecto al límite mensual presupuestado ({formatMoney(totalBudgetCNY, 'CNY')})
            </p>
          </div>
          <button
            onClick={() => onNavigate('budgets')}
            className="text-xs font-semibold text-[#663A29] hover:underline flex items-center gap-1 self-start sm:self-auto"
          >
            Ver detalle por categorías <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-5 space-y-3">
          {/* Progress bar */}
          <div className="h-3 w-full bg-[#FAF4E4] rounded-full overflow-hidden flex border border-[#663A29]/10">
            <div
              className="bg-[#663A29] transition-all duration-500 rounded-full"
              style={{ width: `${budgetUsedPercentage}%` }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-[#8E6554] pt-1">
            <div className="flex items-center gap-4">
              <span>
                <strong className="text-[#46261A] font-semibold">{formatMoney(monthlyExpensesCNY, 'CNY')}</strong> gastado ({budgetUsedPercentage}%)
              </span>
              <span>·</span>
              <span>
                <strong className="text-[#46261A] font-semibold">{formatMoney(budgetRemaining, 'CNY')}</strong> disponible
              </span>
            </div>
            <span className="font-medium text-[#663A29]">
              Tope mensual: {formatMoney(totalBudgetCNY, 'CNY')}
            </span>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* 4. OBLIGACIONES Y GASTOS PREVISTOS (DATOS ESPECÍFICOS)        */}
      {/* ------------------------------------------------------------- */}
      <section className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#663A29]/10">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Obligaciones y Gastos Previstos
              </h3>
              <span className="text-xs text-[#8E6554]">({commitments.length} conceptos)</span>
            </div>
            <p className="text-xs text-[#8E6554] mt-0.5">
              Gastos esenciales reservados. Haz clic en el estado para marcar como pagado o postergar.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[#663A29] bg-[#FAF4E4] px-3 py-1.5 rounded-xl border border-[#663A29]/10">
              Comprometido activo: {formatMoney(totalCommitmentsAmount, 'CNY')}
            </span>
          </div>
        </div>

        {/* Table of exact prompt obligations */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#663A29]/10 text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider">
                <th className="py-2.5 px-3">Concepto</th>
                <th className="py-2.5 px-3">Categoría</th>
                <th className="py-2.5 px-3 text-right">Importe</th>
                <th className="py-2.5 px-3">Vencimiento</th>
                <th className="py-2.5 px-3 text-center">Estado</th>
                <th className="py-2.5 px-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#663A29]/6">
              {commitments.map((c) => {
                const isPaid = c.status === 'Pagado';
                return (
                  <tr
                    key={c.id}
                    className={`transition-colors ${isPaid ? 'opacity-50 line-through bg-black/[0.01]' : 'hover:bg-[#FAF4E4]/40'}`}
                  >
                    <td className="py-3 px-3 font-medium text-[#46261A]">
                      {c.concept}
                    </td>
                    <td className="py-3 px-3 text-[#8E6554]">
                      {c.categoryGroup}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-[#46261A]">
                      {formatMoney(c.amountCNY, 'CNY')}
                    </td>
                    <td className="py-3 px-3 text-[#8E6554]">
                      {c.dueDate || 'Noviembre'}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                          c.status === 'Pagado'
                            ? 'bg-[#F0F7ED] border-[#7CA677]/30 text-[#2B4B27]'
                            : c.status === 'Pendiente de pago'
                            ? 'bg-[#FDF0EE] border-[#B96B74]/30 text-[#6B282F]'
                            : 'bg-[#FFF7E8] border-[#D4A359]/30 text-[#6A4712]'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right">
                      <button
                        onClick={() =>
                          toggleCommitmentStatus(
                            c.id,
                            c.status === 'Pagado' ? 'Pendiente de pago' : 'Pagado'
                          )
                        }
                        className="text-[11px] font-semibold text-[#663A29] hover:underline"
                      >
                        {c.status === 'Pagado' ? 'Reabrir' : 'Marcar Pagado'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 pt-3 border-t border-[#663A29]/10 flex flex-col sm:flex-row items-center justify-between text-xs text-[#8E6554] gap-2">
          <span>
            Total compromisos previstos originales: <strong>¥8.957</strong> · Saldo libre restante estimado: <strong>¥1.043</strong>
          </span>
          <button
            onClick={() => onNavigate('simulator')}
            className="text-[#663A29] font-medium hover:underline flex items-center gap-1"
          >
            Simular postergar gastos <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* 5. DUAL CARDS: PRÓXIMAS DEUDAS & OBJETIVOS DESTACADOS         */}
      {/* ------------------------------------------------------------- */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Deudas y Próximos Vencimientos */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-base font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#8E6554]" />
                Deudas y Obligaciones
              </h3>
              <button
                onClick={() => onNavigate('debts')}
                className="text-xs font-semibold text-[#663A29] hover:underline"
              >
                Ver todas ({debts.length})
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {debts.map((d) => (
                <div
                  key={d.id}
                  className="p-3.5 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl flex items-center justify-between"
                >
                  <div>
                    <p className="font-semibold text-xs text-[#46261A]">{d.creditor}</p>
                    <div className="text-[11px] text-[#8E6554] flex items-center gap-2 mt-0.5">
                      <span>Vence: {d.dueDate}</span>
                      <span>·</span>
                      <span>Cuota {d.installmentsPaid} de {d.installmentsTotal}</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="block font-semibold text-xs text-[#46261A]">
                      {formatMoney(d.pendingBalance, d.currency)}
                    </span>
                    <span className="text-[10px] text-[#B96B74] font-medium">Pendiente</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#663A29]/10 text-xs text-[#8E6554] flex justify-between items-center">
            <span>Alerta: Cuota UDE vence el 30 de noviembre</span>
            <button
              onClick={() => onNavigate('debts')}
              className="text-[#663A29] font-semibold hover:underline"
            >
              Registrar pago cuota
            </button>
          </div>
        </div>

        {/* Objetivos Financieros */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-base font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
                <Target className="w-4 h-4 text-[#8E6554]" />
                Objetivos de Ahorro Prioritarios
              </h3>
              <button
                onClick={() => onNavigate('goals')}
                className="text-xs font-semibold text-[#663A29] hover:underline"
              >
                Ver todos ({goals.length})
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {goals.slice(0, 3).map((g) => {
                const pct = Math.min(100, Math.round((g.accumulatedAmount / g.targetAmount) * 100));
                return (
                  <div key={g.id} className="p-3 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
                    <div className="flex justify-between items-center text-xs">
                      <span className="font-medium text-[#46261A] truncate max-w-[200px]">{g.name}</span>
                      <span className="font-semibold text-[#663A29]">{pct}%</span>
                    </div>
                    {/* Visual bar */}
                    <div className="h-1.5 w-full bg-[#EAE0CD] rounded-full overflow-hidden mt-2">
                      <div className="h-full bg-[#663A29] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex justify-between text-[10px] text-[#8E6554] mt-1.5">
                      <span>{formatMoney(g.accumulatedAmount, g.currency)} acumulado</span>
                      <span>Meta: {formatMoney(g.targetAmount, g.currency)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#663A29]/10 flex justify-between items-center text-xs text-[#8E6554]">
            <span>Filipinas y UDE como prioridades altas</span>
            <button
              onClick={() => onNavigate('goals')}
              className="text-[#663A29] font-semibold hover:underline"
            >
              Hacer aporte a objetivo
            </button>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* 6. ÚLTIMOS MOVIMIENTOS REGISTRADOS                            */}
      {/* ------------------------------------------------------------- */}
      <section className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs">
        <div className="flex items-center justify-between pb-4 border-b border-[#663A29]/10">
          <div>
            <h3 className="text-base font-serif-display font-semibold text-[#46261A]">
              Movimientos Recientes
            </h3>
            <p className="text-xs text-[#8E6554]">Historial de gastos e ingresos confirmados</p>
          </div>
          <button
            onClick={() => onNavigate('transactions')}
            className="text-xs font-semibold text-[#663A29] hover:underline flex items-center gap-1"
          >
            Ver todas las transacciones <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="mt-3 divide-y divide-[#663A29]/6">
          {transactions.slice(0, 5).map((t) => (
            <div key={t.id} className="py-3 flex items-center justify-between text-xs">
              <div className="flex items-center gap-3">
                <div
                  className={`w-7 h-7 rounded-lg flex items-center justify-center font-bold text-xs ${
                    t.type === 'ingreso'
                      ? 'bg-emerald-100 text-emerald-800'
                      : t.type === 'transferencia'
                      ? 'bg-[#F4ECE1] text-[#663A29]'
                      : 'bg-[#FDF0EE] text-[#B96B74]'
                  }`}
                >
                  {t.type === 'ingreso' ? '+' : t.type === 'transferencia' ? '⇄' : '-'}
                </div>
                <div>
                  <p className="font-semibold text-[#46261A]">{t.description}</p>
                  <p className="text-[11px] text-[#8E6554]">
                    {t.categoryGroup} · {t.categoryName} · {t.date}
                  </p>
                </div>
              </div>
              <div className="text-right">
                <p
                  className={`font-semibold ${
                    t.type === 'ingreso' ? 'text-emerald-800' : 'text-[#46261A]'
                  }`}
                >
                  {t.type === 'ingreso' ? '+' : '-'}
                  {formatMoney(t.amount, t.currency)}
                </p>
                {t.currency !== 'CNY' && (
                  <p className="text-[10px] text-[#8E6554]">≈ {formatMoney(t.amountCNY, 'CNY')}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
