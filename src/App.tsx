import React, { useState } from 'react';
import { AuthProvider } from './context/AuthContext';
import { FinanceProvider } from './context/FinanceContext';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { QuickAddModal } from './components/QuickAddModal';
import { WeChatCsvImportModal } from './components/WeChatCsvImportModal';
import { AuthModal } from './components/AuthModal';
import { OverviewView } from './components/views/OverviewView';
import { AnalyticsView } from './components/views/AnalyticsView';
import { TransactionsView } from './components/views/TransactionsView';
import { BudgetsView } from './components/views/BudgetsView';
import { AccountsView } from './components/views/AccountsView';
import { SavingsView } from './components/views/SavingsView';
import { GoalsView } from './components/views/GoalsView';
import { DebtsView } from './components/views/DebtsView';
import { IncomeView } from './components/views/IncomeView';
import { SimulatorView } from './components/views/SimulatorView';
import { ReportsView } from './components/views/ReportsView';
import { SettingsView } from './components/views/SettingsView';
import { Plus } from 'lucide-react';

function AppContent() {
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [wechatImportOpen, setWechatImportOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const renderActiveView = () => {
    switch (activeTab) {
      case 'overview':
        return (
          <OverviewView
            onNavigate={setActiveTab}
            onOpenQuickAdd={() => setQuickAddOpen(true)}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        );
      case 'analytics':
        return (
          <AnalyticsView
            onOpenQuickAdd={() => setQuickAddOpen(true)}
            onOpenWeChatImport={() => setWechatImportOpen(true)}
          />
        );
      case 'transactions':
        return <TransactionsView onOpenQuickAdd={() => setQuickAddOpen(true)} />;
      case 'budgets':
        return <BudgetsView />;
      case 'accounts':
        return <AccountsView />;
      case 'savings':
        return <SavingsView />;
      case 'goals':
        return <GoalsView />;
      case 'debts':
        return <DebtsView />;
      case 'income':
        return <IncomeView />;
      case 'simulator':
        return <SimulatorView />;
      case 'reports':
        return <ReportsView />;
      case 'settings':
        return <SettingsView />;
      default:
        return (
          <OverviewView
            onNavigate={setActiveTab}
            onOpenQuickAdd={() => setQuickAddOpen(true)}
            onOpenAuth={() => setAuthModalOpen(true)}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#FBF5DB] text-[#46261A] flex flex-col md:flex-row antialiased selection:bg-[#E8B4B8]/30">
      {/* Sidebar (Desktop sticky & mobile drawer) */}
      <Sidebar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header
          activeTab={activeTab}
          onOpenQuickAdd={() => setQuickAddOpen(true)}
          onOpenWeChatImport={() => setWechatImportOpen(true)}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="flex-1 px-4 md:px-8 py-6 max-w-7xl w-full mx-auto">
          {renderActiveView()}
        </main>
      </div>

      {/* Floating Action Button (FAB) for fast < 10s transaction logging */}
      <div className="fixed bottom-6 right-6 z-40">
        <button
          onClick={() => setQuickAddOpen(true)}
          aria-label="Registrar nueva transacción en menos de 10 segundos"
          className="group flex items-center gap-2.5 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] px-4 py-3.5 rounded-2xl shadow-[0_4px_20px_rgba(102,58,41,0.28)] hover:shadow-[0_6px_24px_rgba(102,58,41,0.38)] transition-all duration-200 active:scale-95"
        >
          <Plus className="w-5 h-5 group-hover:rotate-90 transition-transform duration-200" />
          <span className="font-semibold text-xs tracking-wide pr-1">
            Transacción Rápida
          </span>
        </button>
      </div>

      {/* Quick Add Modal */}
      <QuickAddModal isOpen={quickAddOpen} onClose={() => setQuickAddOpen(false)} />

      {/* WeChat Pay CSV Importer Modal */}
      <WeChatCsvImportModal
        isOpen={wechatImportOpen}
        onClose={() => setWechatImportOpen(false)}
      />

      {/* Supabase Auth & Sync Modal */}
      <AuthModal isOpen={authModalOpen} onClose={() => setAuthModalOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <FinanceProvider>
        <AppContent />
      </FinanceProvider>
    </AuthProvider>
  );
}
