import React from 'react';
import {
  LayoutDashboard,
  ArrowLeftRight,
  PieChart,
  Wallet,
  Target,
  CreditCard,
  Briefcase,
  Compass,
  BarChart3,
  LineChart,
  Sliders,
  PiggyBank,
  X,
  Cloud,
} from 'lucide-react';
import { useFinance } from '../context/FinanceContext';
import { useAuth } from '../context/AuthContext';
import { CorgiLogo } from './CorgiLogo';

interface SidebarProps {
  activeTab: string;
  onSelectTab: (tab: string) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onOpenAuth: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeTab,
  onSelectTab,
  mobileOpen,
  onCloseMobile,
  onOpenAuth,
}) => {
  const { exchangeRates, syncStatus } = useFinance();
  const { user } = useAuth();

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'analytics', label: 'Analytics', icon: LineChart },
    { id: 'transactions', label: 'Transacciones', icon: ArrowLeftRight },
    { id: 'budgets', label: 'Presupuestos', icon: PieChart },
    { id: 'accounts', label: 'Cuentas', icon: Wallet },
    { id: 'savings', label: 'Ahorro y Patrimonio', icon: PiggyBank },
    { id: 'goals', label: 'Objetivos', icon: Target },
    { id: 'debts', label: 'Deudas y Pagos', icon: CreditCard },
    { id: 'income', label: 'Ingresos Freelance', icon: Briefcase },
    { id: 'simulator', label: 'Simulador', icon: Compass },
    { id: 'reports', label: 'Reportes', icon: BarChart3 },
    { id: 'settings', label: 'Ajustes', icon: Sliders },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          onClick={onCloseMobile}
          className="fixed inset-0 bg-[#46261A]/30 backdrop-blur-xs z-40 md:hidden"
        />
      )}

      {/* Sidebar container */}
      <aside
        className={`fixed md:sticky top-0 left-0 h-screen w-64 bg-[#FBF5DB] border-r border-[#663A29]/12 flex flex-col justify-between z-50 transition-transform duration-200 ease-in-out ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        }`}
      >
        <div className="flex flex-col h-full overflow-y-auto px-4 py-5">
          {/* Logo Brand */}
          <div className="flex items-center justify-between pb-6 border-b border-[#663A29]/10 px-2">
            <div className="flex items-center gap-3">
              <CorgiLogo className="w-10 h-10" />
              <div>
                <span className="block text-xl font-serif-display font-semibold tracking-tight text-[#46261A] leading-tight">
                  Sope
                </span>
                <span className="block text-[10px] uppercase tracking-wider text-[#8E6554] font-medium">
                  Financial OS · CNY
                </span>
              </div>
            </div>

            <button
              onClick={onCloseMobile}
              className="md:hidden p-1.5 rounded-lg text-[#663A29] hover:bg-[#663A29]/5"
              aria-label="Cerrar menú"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Nav List */}
          <nav className="mt-5 space-y-1">
            <span className="px-3 text-[10px] uppercase font-semibold text-[#8E6554]/80 tracking-widest block mb-2">
              Navegación
            </span>
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    onSelectTab(item.id);
                    onCloseMobile();
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium text-left transition-all ${
                    isActive
                      ? 'bg-[#663A29] text-[#FBF5DB] shadow-[0_2px_6px_rgba(102,58,41,0.15)]'
                      : 'text-[#663A29] hover:bg-[#663A29]/6 hover:text-[#46261A]'
                  }`}
                >
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#FBF5DB]' : 'text-[#8E6554]'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Currency Rates Box at bottom */}
          <div className="mt-auto pt-6 border-t border-[#663A29]/10">
            <div className="p-3 bg-[#FFFDF8] border border-[#663A29]/10 rounded-xl space-y-1.5">
              <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                Tipos de Cambio Actuales
              </span>
              <div className="text-[11px] text-[#46261A] font-medium flex justify-between">
                <span>1 USD</span>
                <span>= ¥{exchangeRates.USD_TO_CNY.toFixed(2)} CNY</span>
              </div>
              <div className="text-[11px] text-[#46261A] font-medium flex justify-between">
                <span>1 CNY</span>
                <span>= ${exchangeRates.CNY_TO_ARS.toFixed(0)} ARS</span>
              </div>
            </div>

            {/* Supabase Account & Profile trigger */}
            <div className="mt-4 pt-3 border-t border-[#663A29]/10">
              <button
                type="button"
                onClick={() => {
                  onOpenAuth();
                  onCloseMobile();
                }}
                className="w-full p-2.5 rounded-xl bg-[#FFFDF8] hover:bg-[#F5EEDC] border border-[#663A29]/12 flex items-center justify-between gap-2 text-left transition-colors"
              >
                <div className="min-w-0">
                  <span className="block text-xs font-semibold text-[#46261A] truncate">
                    {user ? user.email : 'Conectar Supabase'}
                  </span>
                  <span className="block text-[11px] text-[#8E6554]">
                    {user
                      ? syncStatus === 'syncing'
                        ? 'Sincronizando...'
                        : 'Cuenta sincronizada'
                      : 'Iniciar sesión · Sync'}
                  </span>
                </div>
                <Cloud className="w-4 h-4 text-[#663A29] shrink-0" />
              </button>
            </div>

            <div className="mt-3 px-2 flex items-center justify-between text-xs text-[#8E6554]">
              <span className="font-medium text-[#46261A]">Marga Studio</span>
              <span className="text-[11px]">Shanghai / Remoto</span>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};
