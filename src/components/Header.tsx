import React from 'react';
import { useFinance } from '../context/FinanceContext';
import { formatMoney } from '../utils/finance';
import { Bell, Sparkles, Upload } from 'lucide-react';
import { CorgiLogo } from './CorgiLogo';

interface HeaderProps {
  activeTab: string;
  onOpenQuickAdd: () => void;
  onOpenWeChatImport: () => void;
  onOpenMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  onOpenQuickAdd,
  onOpenWeChatImport,
  onOpenMobileMenu,
}) => {
  const { safeToSpendResult, alerts, totalLiquidBalanceCNY } = useFinance();
  const [showAlertsMenu, setShowAlertsMenu] = React.useState(false);

  const tabTitles: Record<string, { title: string; subtitle: string }> = {
    overview: { title: 'Overview', subtitle: 'Tu sistema operativo financiero central' },
    analytics: { title: 'Analytics', subtitle: 'Gráficos mensuales, categorías y tendencia diaria' },
    transactions: { title: 'Transacciones', subtitle: 'Historial y registro multimoneda' },
    budgets: { title: 'Presupuestos', subtitle: 'Límites mensuales por categoría' },
    accounts: { title: 'Cuentas', subtitle: 'Billeteras y bancos en CNY, USD y ARS' },
    savings: { title: 'Ahorro y Patrimonio', subtitle: 'Reservas de ahorro y balance neto consolidado' },
    goals: { title: 'Objetivos', subtitle: 'Metas de ahorro y proyectos personales' },
    debts: { title: 'Deudas y Pagos', subtitle: 'Control de obligaciones y calendario' },
    income: { title: 'Ingresos Freelance', subtitle: 'Proyectos, servicios y facturación' },
    simulator: { title: 'Simulador', subtitle: 'Proyecciones de liquidez y escenarios' },
    reports: { title: 'Reportes', subtitle: 'Analíticas y distribución de gastos' },
    settings: { title: 'Ajustes', subtitle: 'Tipos de cambio y copias de seguridad' },
  };

  const current = tabTitles[activeTab] || { title: 'Sope', subtitle: 'Sistema Operativo' };

  return (
    <header className="sticky top-0 z-30 bg-[#FBF5DB]/90 backdrop-blur-md border-b border-[#663A29]/10 px-4 md:px-8 py-3.5 transition-all">
      <div className="flex items-center justify-between max-w-7xl mx-auto">
        {/* Left: Mobile hamburger & Section Title */}
        <div className="flex items-center gap-3">
          <button
            onClick={onOpenMobileMenu}
            aria-label="Abrir menú de navegación"
            className="md:hidden p-2 rounded-lg text-[#663A29] hover:bg-[#663A29]/5 focus:outline-none"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            </svg>
          </button>
          <CorgiLogo className="w-8 h-8 md:hidden" />
          <div>
            <h1 className="text-xl md:text-2xl font-serif-display font-medium text-[#46261A] tracking-tight">
              {current.title}
            </h1>
            <p className="text-xs text-[#8E6554] hidden sm:block">
              {current.subtitle}
            </p>
          </div>
        </div>

        {/* Right: Safe to Spend pill-free HUD & Quick Action */}
        <div className="flex items-center gap-4">
          {/* Safe to Spend summary glance */}
          <div className="hidden lg:flex items-center gap-3 bg-[#FFFDF8] border border-[#663A29]/12 rounded-xl px-3.5 py-1.5 shadow-[0_1px_3px_rgba(102,58,41,0.04)]">
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8E6554]">
                Safe to Spend
              </span>
              <span className={`text-sm font-semibold ${safeToSpendResult.safeToSpend < 500 ? 'text-amber-800' : 'text-[#46261A]'}`}>
                {formatMoney(safeToSpendResult.safeToSpend, 'CNY')}
              </span>
            </div>
            <div className="h-6 w-[1px] bg-[#663A29]/10" />
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-wider font-semibold text-[#8E6554]">
                Liquidez total
              </span>
              <span className="text-sm font-medium text-[#663A29]">
                {formatMoney(totalLiquidBalanceCNY, 'CNY')}
              </span>
            </div>
          </div>

          {/* Alerts Bell */}
          <div className="relative">
            <button
              onClick={() => setShowAlertsMenu(!showAlertsMenu)}
              aria-label={`Ver alertas (${alerts.length})`}
              className="relative p-2 rounded-xl text-[#663A29] hover:bg-[#663A29]/8 transition-colors"
            >
              <Bell className="w-5 h-5" />
              {alerts.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#B96B74] ring-2 ring-[#FBF5DB]" />
              )}
            </button>

            {/* Alerts Dropdown */}
            {showAlertsMenu && (
              <div className="absolute right-0 mt-2 w-80 md:w-96 bg-[#FFFDF8] border border-[#663A29]/15 rounded-2xl shadow-xl p-4 z-50 text-left">
                <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
                  <span className="text-sm font-semibold text-[#46261A] flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#8E6554]" />
                    Alertas y Compromisos
                  </span>
                  <span className="text-xs text-[#8E6554]">{alerts.length} activas</span>
                </div>
                <div className="mt-3 space-y-2.5 max-h-72 overflow-y-auto">
                  {alerts.length === 0 ? (
                    <p className="text-xs text-[#8E6554] py-4 text-center">
                      No hay alertas pendientes. Tus finanzas están en equilibrio.
                    </p>
                  ) : (
                    alerts.map((a) => (
                      <div
                        key={a.id}
                        className={`p-2.5 rounded-xl border text-xs ${
                          a.type === 'danger'
                            ? 'bg-[#FDF0EE] border-[#B96B74]/30 text-[#6B282F]'
                            : a.type === 'warning'
                            ? 'bg-[#FFF7E8] border-[#D4A359]/30 text-[#6A4712]'
                            : 'bg-[#F7F4EE] border-[#663A29]/15 text-[#46261A]'
                        }`}
                      >
                        <p className="font-semibold">{a.title}</p>
                        <p className="mt-0.5 text-[11px] opacity-90">{a.message}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Import WeChat CSV Button */}
          <button
            type="button"
            onClick={onOpenWeChatImport}
            aria-label="Importar CSV de WeChat Pay"
            className="flex items-center gap-1.5 bg-[#FFFDF8] hover:bg-[#FAF4E4] border border-[#663A29]/18 text-[#663A29] px-3 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden md:inline">+ Importar CSV (WeChat)</span>
            <span className="md:hidden sr-only">Importar CSV WeChat</span>
          </button>

          {/* Quick Add Button */}
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="flex items-center gap-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] px-3.5 py-2 rounded-xl text-xs md:text-sm font-medium shadow-[0_2px_8px_rgba(102,58,41,0.18)] transition-all active:scale-[0.98] whitespace-nowrap shrink-0"
          >
            <span className="text-base leading-none font-bold">+</span>
            <span className="hidden sm:inline">Transacción</span>
          </button>
        </div>
      </div>
    </header>
  );
};
