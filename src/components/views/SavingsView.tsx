import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { Currency, SavingCategory, SavingVault } from '../../types/finance';
import { convertCurrency, formatMoney } from '../../utils/finance';
import {
  PiggyBank,
  Plus,
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  ShieldCheck,
  Trash2,
  X,
  TrendingUp,
  Wallet,
  CreditCard,
} from 'lucide-react';

export const SavingsView: React.FC = () => {
  const {
    accounts,
    savings,
    debts,
    exchangeRates,
    netWorthBreakdown,
    addSavingVault,
    deleteSavingVault,
    depositToSaving,
    withdrawFromSaving,
  } = useFinance();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [depositVault, setDepositVault] = useState<SavingVault | null>(null);
  const [withdrawVault, setWithdrawVault] = useState<SavingVault | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Add vault form
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<SavingCategory>('emergencia');
  const [newCurrency, setNewCurrency] = useState<Currency>('CNY');
  const [newBalance, setNewBalance] = useState('');
  const [newTarget, setNewTarget] = useState('');
  const [newYield, setNewYield] = useState('');
  const [newLocation, setNewLocation] = useState('');
  const [newNotes, setNewNotes] = useState('');

  // Deposit form
  const [depositSource, setDepositSource] = useState<string>(accounts[0]?.id || 'external');
  const [depositAmount, setDepositAmount] = useState('');
  const [depositNotes, setDepositNotes] = useState('');

  // Withdraw form
  const [withdrawTarget, setWithdrawTarget] = useState<string>(accounts[0]?.id || '');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawNotes, setWithdrawNotes] = useState('');

  const categoryLabels: Record<SavingCategory, string> = {
    emergencia: 'Emergencia',
    objetivo: 'Objetivo',
    inversion: 'Inversión / Rendimiento',
    largo_plazo: 'Largo Plazo',
    general: 'Reserva General',
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    addSavingVault({
      name: newName.trim(),
      category: newCategory,
      currency: newCurrency,
      balance: parseFloat(newBalance) || 0,
      targetAmount: parseFloat(newTarget) || undefined,
      annualYieldRate: parseFloat(newYield) || 0,
      location: newLocation.trim() || 'Cuenta de Ahorro',
      notes: newNotes.trim() || undefined,
    });

    setNewName('');
    setNewBalance('');
    setNewTarget('');
    setNewYield('');
    setNewLocation('');
    setNewNotes('');
    setIsAddModalOpen(false);
  };

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(depositAmount);
    if (!depositVault || !val || val <= 0) return;

    depositToSaving(depositVault.id, depositSource, val, depositNotes);
    setDepositAmount('');
    setDepositNotes('');
    setDepositVault(null);
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(withdrawAmount);
    if (!withdrawVault || !withdrawTarget || !val || val <= 0) return;

    withdrawFromSaving(withdrawVault.id, withdrawTarget, val, withdrawNotes);
    setWithdrawAmount('');
    setWithdrawNotes('');
    setWithdrawVault(null);
  };

  const liquidPercent =
    netWorthBreakdown.grossAssetsCNY > 0
      ? Math.round((netWorthBreakdown.liquidAssetsCNY / netWorthBreakdown.grossAssetsCNY) * 100)
      : 100;
  const savingsPercent = 100 - liquidPercent;

  return (
    <div className="space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Ahorro y Patrimonio Neto
          </h2>
          <p className="text-xs text-[#8E6554]">
            Reservas separadas del gasto diario · Consolidación real de activos y pasivos en CNY
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Fondo de Ahorro</span>
        </button>
      </div>

      {/* 1. PATRIMONIO NETO HERO PANEL */}
      <section className="bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 md:p-8 shadow-[0_4px_24px_rgba(102,58,41,0.06)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-6 border-b border-[#663A29]/10">
          <div>
            <span className="text-[11px] uppercase tracking-widest font-semibold text-[#8E6554] block">
              Patrimonio Neto Consolidado · Activos Totales menos Deudas
            </span>
            <h3 className="text-3xl md:text-5xl font-serif-display font-bold text-[#46261A] tracking-tight mt-1">
              {formatMoney(netWorthBreakdown.netWorthCNY, 'CNY')}
            </h3>
            <p className="text-xs md:text-sm text-[#8E6554] mt-1.5 max-w-2xl">
              Tus ahorros protegidos suman patrimonio real sin mezclarse con tu Safe to Spend operativo diario.
            </p>
          </div>

          <div className="flex flex-col items-start md:items-end">
            <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl border bg-[#FAF4E4] border-[#663A29]/15 text-xs font-semibold text-[#46261A]">
              <Landmark className="w-4 h-4 text-[#663A29]" />
              <span>{netWorthBreakdown.savingsRatioPercent}% de activos en ahorro</span>
            </div>
            <span className="text-[11px] text-[#8E6554] mt-1">
              Activos brutos: {formatMoney(netWorthBreakdown.grossAssetsCNY, 'CNY')}
            </span>
          </div>
        </div>

        {/* Equation Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6">
          <div className="p-4 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
            <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
              Liquidez Operativa
            </span>
            <span className="text-xl font-serif-display font-semibold text-[#46261A] mt-0.5 block">
              {formatMoney(netWorthBreakdown.liquidAssetsCNY, 'CNY')}
            </span>
            <span className="text-[11px] text-[#8E6554] mt-1 block">
              Cuentas para uso y compromisos
            </span>
          </div>

          <div className="p-4 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
            <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
              + Ahorros y Reservas
            </span>
            <span className="text-xl font-serif-display font-semibold text-emerald-800 mt-0.5 block">
              +{formatMoney(netWorthBreakdown.savingsTotalCNY, 'CNY')}
            </span>
            <span className="text-[11px] text-[#8E6554] mt-1 block">
              {savings.length} bóvedas configuradas
            </span>
          </div>

          <div className="p-4 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
            <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
              - Deudas Pendientes
            </span>
            <span className="text-xl font-serif-display font-semibold text-[#B96B74] mt-0.5 block">
              -{formatMoney(netWorthBreakdown.totalDebtsCNY, 'CNY')}
            </span>
            <span className="text-[11px] text-[#8E6554] mt-1 block">
              Obligaciones vigentes
            </span>
          </div>

          <div className="p-4 bg-[#FAF4E4]/60 border border-[#663A29]/10 rounded-2xl">
            <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
              = Patrimonio Neto
            </span>
            <span className="text-xl font-serif-display font-semibold text-[#46261A] mt-0.5 block">
              {formatMoney(netWorthBreakdown.netWorthCNY, 'CNY')}
            </span>
            <span className="text-[11px] text-[#8E6554] mt-1 block">
              Valor real neto consolidado
            </span>
          </div>
        </div>

        {/* Asset Composition Bar */}
        <div className="mt-6 pt-5 border-t border-[#663A29]/10 space-y-2">
          <div className="flex justify-between text-xs text-[#8E6554]">
            <span>Distribución de Activos Brutos</span>
            <span>
              Liquidez {liquidPercent}% · Ahorros {savingsPercent}%
            </span>
          </div>
          <div className="h-2.5 w-full bg-[#FAF4E4] rounded-full overflow-hidden flex border border-[#663A29]/10">
            <div
              className="bg-[#663A29] h-full transition-all duration-500"
              style={{ width: `${liquidPercent}%` }}
            />
            <div
              className="bg-emerald-700 h-full transition-all duration-500"
              style={{ width: `${savingsPercent}%` }}
            />
          </div>
        </div>
      </section>

      {/* 2. RESERVAS DE AHORRO (VAULTS) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
              Mis Reservas de Ahorro
            </h3>
            <p className="text-xs text-[#8E6554]">
              Aparta dinero desde tus cuentas líquidas o registra reservas externas en CNY, USD o ARS
            </p>
          </div>
        </div>

        {savings.length === 0 ? (
          <div className="p-8 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl text-center text-xs text-[#8E6554]">
            No tienes fondos de ahorro creados aún. Crea tu primer fondo con el botón superior.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {savings.map((vault) => {
              const balanceCNY = convertCurrency(vault.balance, vault.currency, 'CNY', exchangeRates);
              const targetPct =
                vault.targetAmount && vault.targetAmount > 0
                  ? Math.min(100, Math.round((vault.balance / vault.targetAmount) * 100))
                  : null;

              return (
                <div
                  key={vault.id}
                  className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider">
                          {categoryLabels[vault.category]} · {vault.location}
                        </span>
                        <h4 className="text-base font-serif-display font-semibold text-[#46261A] mt-0.5">
                          {vault.name}
                        </h4>
                      </div>

                      {confirmDeleteId === vault.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              deleteSavingVault(vault.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-1 bg-[#B96B74] text-white rounded-lg text-[10px] font-semibold"
                          >
                            Borrar
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-1 text-[10px] text-[#8E6554]"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(vault.id)}
                          aria-label={`Eliminar ${vault.name}`}
                          className="p-1 rounded-lg text-[#8E6554] hover:text-[#B96B74] hover:bg-[#B96B74]/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#663A29]/8">
                      <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                        Saldo Ahorrado
                      </span>
                      <div className="flex items-baseline justify-between mt-0.5">
                        <span className="text-2xl font-serif-display font-semibold text-[#46261A]">
                          {formatMoney(vault.balance, vault.currency)}
                        </span>
                        {vault.currency !== 'CNY' && (
                          <span className="text-xs text-[#8E6554]">
                            ≈ {formatMoney(balanceCNY, 'CNY')}
                          </span>
                        )}
                      </div>
                    </div>

                    {targetPct !== null && vault.targetAmount && (
                      <div className="mt-3 space-y-1">
                        <div className="flex justify-between text-[11px] text-[#8E6554]">
                          <span>Meta: {formatMoney(vault.targetAmount, vault.currency)}</span>
                          <span className="font-semibold text-[#46261A]">{targetPct}%</span>
                        </div>
                        <div className="h-1.5 w-full bg-[#FAF4E4] rounded-full overflow-hidden border border-[#663A29]/10">
                          <div
                            className="h-full bg-emerald-700 rounded-full transition-all duration-300"
                            style={{ width: `${targetPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {vault.annualYieldRate !== undefined && vault.annualYieldRate > 0 && (
                      <div className="mt-3 flex items-center gap-1.5 text-[11px] text-emerald-800 font-medium">
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>Rendimiento estimado: {vault.annualYieldRate}% anual</span>
                      </div>
                    )}

                    {vault.notes && (
                      <p className="text-[11px] text-[#8E6554] mt-2 italic line-clamp-2">
                        {vault.notes}
                      </p>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="mt-5 pt-3 border-t border-[#663A29]/8 flex items-center gap-2">
                    <button
                      onClick={() => {
                        setDepositVault(vault);
                        setDepositSource(accounts[0]?.id || 'external');
                      }}
                      className="flex-1 flex items-center justify-center gap-1 py-2 px-3 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold transition-colors"
                    >
                      <ArrowDownLeft className="w-3.5 h-3.5" />
                      <span>Depositar</span>
                    </button>

                    <button
                      onClick={() => {
                        setWithdrawVault(vault);
                        setWithdrawTarget(accounts[0]?.id || '');
                      }}
                      disabled={vault.balance <= 0}
                      className="flex-1 flex items-center justify-center gap-1 py-2 px-3 bg-[#FAF4E4] hover:bg-[#EFE4CE] disabled:opacity-40 text-[#663A29] rounded-xl text-xs font-semibold border border-[#663A29]/15 transition-colors"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" />
                      <span>Retirar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. BALANCE GENERAL: ACTIVOS VS PASIVOS */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Activos */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs">
          <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
            <h3 className="text-base font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#8E6554]" />
              Detalle de Activos (Liquidez + Ahorros)
            </h3>
            <span className="text-xs font-semibold text-emerald-800">
              {formatMoney(netWorthBreakdown.grossAssetsCNY, 'CNY')}
            </span>
          </div>

          <div className="mt-3 divide-y divide-[#663A29]/8 text-xs">
            {accounts.map((acc) => (
              <div key={acc.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-medium text-[#46261A] block">{acc.name}</span>
                  <span className="text-[10px] text-[#8E6554]">Cuenta líquida · {acc.currency}</span>
                </div>
                <span className="font-semibold text-[#46261A]">
                  {formatMoney(convertCurrency(acc.balance, acc.currency, 'CNY', exchangeRates), 'CNY')}
                </span>
              </div>
            ))}
            {savings.map((sav) => (
              <div key={sav.id} className="py-2.5 flex items-center justify-between">
                <div>
                  <span className="font-medium text-[#46261A] block">{sav.name}</span>
                  <span className="text-[10px] text-emerald-800">Reserva ahorro · {sav.location}</span>
                </div>
                <span className="font-semibold text-emerald-800">
                  {formatMoney(convertCurrency(sav.balance, sav.currency, 'CNY', exchangeRates), 'CNY')}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Pasivos */}
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-base font-serif-display font-semibold text-[#46261A] flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#8E6554]" />
                Detalle de Pasivos y Deudas
              </h3>
              <span className="text-xs font-semibold text-[#B96B74]">
                -{formatMoney(netWorthBreakdown.totalDebtsCNY, 'CNY')}
              </span>
            </div>

            <div className="mt-3 divide-y divide-[#663A29]/8 text-xs">
              {debts.filter((d) => d.status !== 'pagado').length === 0 ? (
                <p className="py-6 text-center text-[#8E6554]">
                  ¡No tienes deudas activas pendientes!
                </p>
              ) : (
                debts
                  .filter((d) => d.status !== 'pagado')
                  .map((d) => (
                    <div key={d.id} className="py-2.5 flex items-center justify-between">
                      <div>
                        <span className="font-medium text-[#46261A] block">{d.creditor}</span>
                        <span className="text-[10px] text-[#8E6554]">Vence: {d.dueDate}</span>
                      </div>
                      <span className="font-semibold text-[#B96B74]">
                        -{formatMoney(convertCurrency(d.pendingBalance, d.currency, 'CNY', exchangeRates), 'CNY')}
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#663A29]/10 flex items-center justify-between text-xs">
            <span className="text-[#8E6554]">Patrimonio Neto Resultante:</span>
            <span className="font-serif-display text-lg font-bold text-[#46261A]">
              {formatMoney(netWorthBreakdown.netWorthCNY, 'CNY')}
            </span>
          </div>
        </div>
      </section>

      {/* MODAL: DEPOSIT TO SAVING */}
      {depositVault && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Depositar en {depositVault.name}
              </h3>
              <button
                onClick={() => setDepositVault(null)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleDepositSubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Origen de los fondos
                </label>
                <select
                  value={depositSource}
                  onChange={(e) => setDepositSource(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      Transferir desde {a.name} ({formatMoney(a.balance, a.currency)})
                    </option>
                  ))}
                  <option value="external">
                    Registrar ahorro previo / externo (no descuenta de cuentas)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Importe a ahorrar ({depositVault.currency})
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={depositAmount}
                  onChange={(e) => setDepositAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold text-sm text-[#46261A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Nota (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Ahorro mensual de diciembre..."
                  value={depositNotes}
                  onChange={(e) => setDepositNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setDepositVault(null)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Confirmar Ahorro
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: WITHDRAW FROM SAVING */}
      {withdrawVault && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Retirar de {withdrawVault.name}
              </h3>
              <button
                onClick={() => setWithdrawVault(null)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleWithdrawSubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Cuenta Líquida de Destino
                </label>
                <select
                  value={withdrawTarget}
                  onChange={(e) => setWithdrawTarget(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatMoney(a.balance, a.currency)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Importe a retirar (máx. {formatMoney(withdrawVault.balance, withdrawVault.currency)})
                </label>
                <input
                  type="number"
                  step="0.01"
                  max={withdrawVault.balance}
                  required
                  placeholder="0.00"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold text-sm text-[#46261A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Motivo (Opcional)
                </label>
                <input
                  type="text"
                  placeholder="Ej: Pago urgente..."
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setWithdrawVault(null)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Transferir a Liquidez
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: ADD NEW SAVING VAULT */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Nuevo Fondo de Ahorro
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Nombre de la Reserva
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Fondo Máster Tsinghua, Ahorro USD..."
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Categoría
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as SavingCategory)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="emergencia">Emergencia</option>
                    <option value="objetivo">Objetivo</option>
                    <option value="inversion">Inversión</option>
                    <option value="largo_plazo">Largo Plazo</option>
                    <option value="general">General</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Moneda
                  </label>
                  <select
                    value={newCurrency}
                    onChange={(e) => setNewCurrency(e.target.value as Currency)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="CNY">CNY (¥)</option>
                    <option value="USD">USD ($)</option>
                    <option value="ARS">ARS ($)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Saldo Inicial
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={newBalance}
                    onChange={(e) => setNewBalance(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Meta (Opcional)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ej: 15000"
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Ubicación / Banco
                  </label>
                  <input
                    type="text"
                    placeholder="Ej: Alipay Yu'e Bao, Wise..."
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Rendimiento % anual
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="0"
                    value={newYield}
                    onChange={(e) => setNewYield(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Notas
                </label>
                <input
                  type="text"
                  placeholder="Descripción breve..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Crear Fondo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
