import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { calculateFreelanceScenarios, calculateRunway, formatMoney } from '../../utils/finance';
import {
  Compass,
  Calendar,
  AlertTriangle,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react';

export const SimulatorView: React.FC = () => {
  const {
    totalLiquidBalanceCNY,
    commitments,
    freelanceProjects,
    exchangeRates,
    goals,
  } = useFinance();

  const [activeScenario, setActiveScenario] = useState<'conservador' | 'realista' | 'optimista'>('realista');
  const [filipinasMonthlySim, setFilipinasMonthlySim] = useState<number>(500);
  const [postponedCommitmentIds, setPostponedCommitmentIds] = useState<string[]>([]);

  // Base monthly expenses from active commitments + regular living expenses
  const activeCommitments = commitments.filter(
    (c) => c.status !== 'Pagado' && !postponedCommitmentIds.includes(c.id)
  );
  const totalCommitmentsCNY = activeCommitments.reduce((sum, c) => sum + c.amountCNY, 0);

  // Scenarios calculation
  const scenarios = useMemo(() => {
    return calculateFreelanceScenarios(
      totalLiquidBalanceCNY,
      totalCommitmentsCNY,
      freelanceProjects,
      exchangeRates
    );
  }, [totalLiquidBalanceCNY, totalCommitmentsCNY, freelanceProjects, exchangeRates]);

  const currentScenarioData = scenarios[activeScenario];

  // Dynamic Safe to Spend in this simulation
  const simulatedSafeToSpend = Math.max(0, totalLiquidBalanceCNY - totalCommitmentsCNY);
  const simulatedWeeklySafe = Math.round((simulatedSafeToSpend / 4.3) * 100) / 100;
  const simulatedDailySafe = Math.round((simulatedSafeToSpend / 30) * 100) / 100;

  // Runway under current conditions
  const runway = calculateRunway(totalLiquidBalanceCNY, totalCommitmentsCNY);

  // 30, 60, 90 days runway simulation without new income
  const projection30 = Math.round((totalLiquidBalanceCNY - totalCommitmentsCNY) * 100) / 100;
  const projection60 = Math.round((totalLiquidBalanceCNY - totalCommitmentsCNY * 2) * 100) / 100;
  const projection90 = Math.round((totalLiquidBalanceCNY - totalCommitmentsCNY * 3) * 100) / 100;

  // Break-even monthly income required
  const breakEvenMonthly = totalCommitmentsCNY;

  // Filipinas Goal Simulation
  const filipinasGoal = goals.find((g) => g.id.includes('filipinas')) || goals[1];
  const filipinasTarget = filipinasGoal ? filipinasGoal.targetAmount : 12000;
  const filipinasAccumulated = filipinasGoal ? filipinasGoal.accumulatedAmount : 2400;
  const filipinasPending = Math.max(0, filipinasTarget - filipinasAccumulated);
  const monthsToFilipinas = filipinasMonthlySim > 0 ? Math.ceil(filipinasPending / filipinasMonthlySim) : 99;

  // Postponable commitments list
  const postponableList = commitments.filter((c) => c.status !== 'Pagado');

  const togglePostpone = (id: string) => {
    setPostponedCommitmentIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const amountFreedByPostponing = commitments
    .filter((c) => postponedCommitmentIds.includes(c.id))
    .reduce((sum, c) => sum + c.amountCNY, 0);

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Simulador Financiero & Planificación
          </h2>
          <p className="text-xs text-[#8E6554]">
            Respuestas cuantitativas a preguntas críticas de liquidez y proyecciones
          </p>
        </div>

        {/* Scenario Switcher */}
        <div className="flex items-center gap-1 p-1 bg-[#F5EEDC] border border-[#663A29]/10 rounded-2xl text-xs">
          {(
            [
              { id: 'conservador', label: 'Conservador' },
              { id: 'realista', label: 'Realista' },
              { id: 'optimista', label: 'Optimista' },
            ] as const
          ).map((s) => (
            <button
              key={s.id}
              onClick={() => setActiveScenario(s.id)}
              className={`px-3 py-1.5 rounded-xl font-medium transition-all ${
                activeScenario === s.id
                  ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs'
                  : 'text-[#663A29] hover:bg-[#663A29]/8'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {/* Scenario explanation pill-free note */}
      <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl text-xs flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-[#46261A]">Escenario Activo: {activeScenario.toUpperCase()}</span>
          <span className="text-[#8E6554]">·</span>
          <span className="text-[#8E6554]">
            {activeScenario === 'conservador'
              ? 'Solo cuenta dinero cobrado en mano. Sin nuevos cobros freelance.'
              : activeScenario === 'realista'
              ? 'Suma proyectos confirmados y en proceso (Marga Studio + Modelaje Shanghai).'
              : 'Incluye propuestas potenciales en negociación (Fintech Mobile Co.).'}
          </span>
        </div>
        <span className="font-semibold text-emerald-800 hidden md:block">
          Ingresos entrantes: +{formatMoney(currentScenarioData.incoming, 'CNY')}
        </span>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 7 QUESTIONS MATRIX                                            */}
      {/* ------------------------------------------------------------- */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {/* Q1: Runway actual */}
        <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#8E6554] text-[10px] uppercase font-semibold tracking-wider">
              <Calendar className="w-3.5 h-3.5" />
              <span>1. ¿Cuánto tiempo puedo vivir?</span>
            </div>
            <h3 className="text-sm font-semibold text-[#46261A] mt-1.5">
              Runway con tu dinero actual
            </h3>
            <p className="text-3xl font-serif-display font-bold text-[#46261A] mt-2">
              {currentScenarioData.runwayDays} días
            </p>
            <p className="text-xs text-[#8E6554] mt-1">
              Aproximadamente {(Math.round((currentScenarioData.runwayDays / 30) * 10) / 10)} meses manteniendo el ritmo actual de compromisos esenciales (base sin ingresos: {runway.months} meses).
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-[#663A29]/8 text-[11px] text-[#8E6554]">
            Sin depender de deudas adicionales
          </div>
        </div>

        {/* Q2: Gasto semanal seguro */}
        <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#8E6554] text-[10px] uppercase font-semibold tracking-wider">
              <Compass className="w-3.5 h-3.5" />
              <span>2. ¿Cuánto puedo gastar por semana?</span>
            </div>
            <h3 className="text-sm font-semibold text-[#46261A] mt-1.5">
              Presupuesto libre semanal
            </h3>
            <p className="text-3xl font-serif-display font-bold text-emerald-800 mt-2">
              {formatMoney(simulatedWeeklySafe, 'CNY')} / sem
            </p>
            <p className="text-xs text-[#8E6554] mt-1">
              Equivale a <strong>{formatMoney(simulatedDailySafe, 'CNY')}/día</strong> de dinero 100% libre para ocio y extras sin poner en riesgo pagos fijos.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-[#663A29]/8 text-[11px] text-[#8E6554]">
            Margen de seguridad protegido
          </div>
        </div>

        {/* Q3: Reserva próximo mes */}
        <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#8E6554] text-[10px] uppercase font-semibold tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>3. ¿Cuánto reservar para el próximo mes?</span>
            </div>
            <h3 className="text-sm font-semibold text-[#46261A] mt-1.5">
              Fondo fijo comprometido
            </h3>
            <p className="text-3xl font-serif-display font-bold text-[#B96B74] mt-2">
              {formatMoney(totalCommitmentsCNY, 'CNY')}
            </p>
            <p className="text-xs text-[#8E6554] mt-1">
              Suma obligatoria: UDE (¥4.729) + Alquiler (¥1.000) + Contra (¥1.000) + Tsinghua, perro y servicios.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-[#663A29]/8 text-[11px] text-[#8E6554]">
            {activeCommitments.length} conceptos activos
          </div>
        </div>

        {/* Q4: Escenario Sin Trabajo 30 / 60 / 90 días */}
        <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between md:col-span-2 lg:col-span-1">
          <div>
            <div className="flex items-center gap-2 text-[#8E6554] text-[10px] uppercase font-semibold tracking-wider">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>4. ¿Si no consigo trabajo en 30/60/90 días?</span>
            </div>
            <h3 className="text-sm font-semibold text-[#46261A] mt-1.5">
              Proyección de saldo disponible
            </h3>

            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between items-center p-2 rounded-xl bg-[#FAF4E4]/60">
                <span className="font-medium text-[#46261A]">30 días:</span>
                <span className={`font-semibold ${projection30 >= 0 ? 'text-emerald-800' : 'text-[#B96B74]'}`}>
                  {formatMoney(projection30, 'CNY')}
                </span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-[#FAF4E4]/60">
                <span className="font-medium text-[#46261A]">60 días:</span>
                <span className={`font-semibold ${projection60 >= 0 ? 'text-emerald-800' : 'text-[#B96B74]'}`}>
                  {formatMoney(projection60, 'CNY')}
                </span>
              </div>
              <div className="flex justify-between items-center p-2 rounded-xl bg-[#FAF4E4]/60">
                <span className="font-medium text-[#46261A]">90 días:</span>
                <span className={`font-semibold ${projection90 >= 0 ? 'text-emerald-800' : 'text-[#B96B74]'}`}>
                  {formatMoney(projection90, 'CNY')}
                </span>
              </div>
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[#663A29]/8 text-[11px] text-[#8E6554]">
            {projection60 < 0 ? 'Requiere nuevos ingresos antes de 60 días' : 'Liquidez suficiente'}
          </div>
        </div>

        {/* Q5: Ganancia mensual para punto de equilibrio */}
        <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#8E6554] text-[10px] uppercase font-semibold tracking-wider">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>5. ¿Cuánto necesito ganar mensualmente?</span>
            </div>
            <h3 className="text-sm font-semibold text-[#46261A] mt-1.5">
              Punto de Equilibrio (Break-Even)
            </h3>
            <p className="text-3xl font-serif-display font-bold text-[#46261A] mt-2">
              {formatMoney(breakEvenMonthly, 'CNY')} / mes
            </p>
            <p className="text-xs text-[#8E6554] mt-1">
              Con 1 proyecto de Marga Studio (¥8.500) o 2 proyectos de modelaje cubres el 100% de tus obligaciones mensuales.
            </p>
          </div>
          <div className="mt-4 pt-3 border-t border-[#663A29]/8 text-[11px] text-[#8E6554]">
            Meta mínima de facturación mensual
          </div>
        </div>

        {/* Q6: Cuánto destinar a Filipinas */}
        <div className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-[#8E6554] text-[10px] uppercase font-semibold tracking-wider">
              <Compass className="w-3.5 h-3.5" />
              <span>6. ¿Cuánto puedo destinar a Filipinas?</span>
            </div>
            <h3 className="text-sm font-semibold text-[#46261A] mt-1.5">
              Simulador Fondo Viaje & Visa
            </h3>

            <div className="mt-3">
              <div className="flex justify-between text-xs text-[#46261A] font-semibold">
                <span>Aporte mensual:</span>
                <span>{formatMoney(filipinasMonthlySim, 'CNY')} / mes</span>
              </div>
              <input
                type="range"
                min="100"
                max="3000"
                step="50"
                value={filipinasMonthlySim}
                onChange={(e) => setFilipinasMonthlySim(parseInt(e.target.value))}
                className="w-full mt-2 accent-[#663A29]"
              />
              <div className="flex justify-between text-[10px] text-[#8E6554] mt-1">
                <span>¥100</span>
                <span>¥3.000</span>
              </div>
            </div>

            <div className="mt-3 p-2 bg-[#FAF4E4]/60 rounded-xl text-xs text-[#46261A]">
              Faltan {formatMoney(filipinasPending, 'CNY')}. A este ritmo alcanzas la meta en <strong>{monthsToFilipinas} meses</strong> (a tiempo para febrero 2027).
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-[#663A29]/8 text-[11px] text-[#8E6554]">
            Meta total: {formatMoney(filipinasTarget, 'CNY')}
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* Q7: INTERACTIVE POSTPONABLE EXPENSES CHECKLIST                */}
      {/* ------------------------------------------------------------- */}
      <section className="bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#663A29]/10">
          <div>
            <h3 className="text-lg font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
              <span>7. ¿Qué gastos puedo posponer para ganar liquidez?</span>
            </h3>
            <p className="text-xs text-[#8E6554]">
              Desmarca un gasto para posponerlo temporalmente y observa cómo aumenta tu Safe to Spend de inmediato.
            </p>
          </div>

          <div className="text-right">
            <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
              Liquidez liberada al posponer
            </span>
            <span className="text-xl font-serif-display font-semibold text-emerald-800">
              +{formatMoney(amountFreedByPostponing, 'CNY')}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
          {postponableList.map((c) => {
            const isPostponed = postponedCommitmentIds.includes(c.id);
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => togglePostpone(c.id)}
                className={`p-3.5 rounded-2xl border text-left transition-all ${
                  isPostponed
                    ? 'bg-[#FAF4E4]/40 border-[#663A29]/10 opacity-60'
                    : 'bg-[#FFFDF8] border-[#663A29]/20 shadow-xs hover:border-[#663A29]/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#46261A]">{c.concept}</span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                      isPostponed
                        ? 'bg-[#FDF0EE] text-[#B96B74]'
                        : 'bg-[#F0F7ED] text-[#2B4B27]'
                    }`}
                  >
                    {isPostponed ? 'Pospuesto' : 'Activo'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs mt-2 text-[#8E6554]">
                  <span>{c.categoryGroup}</span>
                  <span className="font-semibold text-[#46261A]">{formatMoney(c.amountCNY, 'CNY')}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
};
