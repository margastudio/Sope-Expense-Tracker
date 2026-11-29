import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { Account, Currency } from '../../types/finance';
import { convertCurrency, formatMoney } from '../../utils/finance';
import {
  Wallet,
  Building,
  CreditCard,
  ArrowRightLeft,
  Plus,
  Coins,
  ShieldCheck,
  Check,
  X,
} from 'lucide-react';

export const AccountsView: React.FC = () => {
  const {
    accounts,
    exchangeRates,
    totalLiquidBalanceCNY,
    addAccount,
    updateAccount,
    transferBetweenAccounts,
  } = useFinance();

  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [isAddAccountModalOpen, setIsAddAccountModalOpen] = useState(false);

  // Transfer form
  const [fromAccountId, setFromAccountId] = useState(accounts[0]?.id || '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id || '');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNotes, setTransferNotes] = useState('');

  // Add account form
  const [newAccName, setNewAccName] = useState('');
  const [newAccType, setNewAccType] = useState<Account['type']>('bank');
  const [newAccCurrency, setNewAccCurrency] = useState<Currency>('CNY');
  const [newAccBalance, setNewAccBalance] = useState('');
  const [newAccInstitution, setNewAccInstitution] = useState('');

  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(transferAmount);
    if (!val || val <= 0 || fromAccountId === toAccountId) return;
    transferBetweenAccounts(fromAccountId, toAccountId, val, transferNotes);
    setTransferAmount('');
    setTransferNotes('');
    setIsTransferModalOpen(false);
  };

  const handleAddAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAccName.trim()) return;
    addAccount({
      name: newAccName.trim(),
      type: newAccType,
      currency: newAccCurrency,
      balance: parseFloat(newAccBalance) || 0,
      isLiquid: true,
      institution: newAccInstitution.trim() || undefined,
    });
    setNewAccName('');
    setNewAccBalance('');
    setNewAccInstitution('');
    setIsAddAccountModalOpen(false);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Cuentas y Multimoneda
          </h2>
          <p className="text-xs text-[#8E6554]">
            Gestión de saldos en CNY, USD y ARS con consolidación en tiempo real
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setIsTransferModalOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#FFFDF8] border border-[#663A29]/15 rounded-xl text-xs font-semibold text-[#663A29] hover:bg-[#FAF4E4] transition-colors"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Transferir entre cuentas</span>
          </button>

          <button
            onClick={() => setIsAddAccountModalOpen(true)}
            className="flex items-center gap-1.5 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>+ Nueva Cuenta</span>
          </button>
        </div>
      </div>

      {/* Net Consolidated Strip */}
      <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-widest block">
            Patrimonio Líquido Consolidado en Moneda Principal
          </span>
          <span className="text-3xl font-serif-display font-bold text-[#46261A] mt-1 block">
            {formatMoney(totalLiquidBalanceCNY, 'CNY')}
          </span>
          <p className="text-xs text-[#8E6554] mt-1">
            Suma de todas las cuentas líquidas al tipo de cambio configurado
          </p>
        </div>

        <div className="p-3 bg-[#FAF4E4]/80 border border-[#663A29]/10 rounded-2xl text-xs space-y-1">
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
            Cotizaciones Vigentes
          </span>
          <div className="text-[11px] text-[#46261A] font-medium">
            1 USD = <strong>¥{exchangeRates.USD_TO_CNY.toFixed(2)} CNY</strong> · 1 CNY = <strong>${exchangeRates.CNY_TO_ARS.toFixed(0)} ARS</strong>
          </div>
          <span className="text-[10px] text-[#8E6554] block">
            Transferencias entre cuentas propias no computan como gasto/ingreso
          </span>
        </div>
      </div>

      {/* Account Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {accounts.map((acc) => {
          const cnyEquivalent = convertCurrency(acc.balance, acc.currency, 'CNY', exchangeRates);
          return (
            <div
              key={acc.id}
              className="p-5 bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div className="w-9 h-9 rounded-xl bg-[#FAF4E4] border border-[#663A29]/10 flex items-center justify-center text-[#663A29]">
                    {acc.type === 'digital_wallet' ? (
                      <Wallet className="w-4 h-4" />
                    ) : acc.type === 'bank' ? (
                      <Building className="w-4 h-4" />
                    ) : (
                      <Coins className="w-4 h-4" />
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-[#663A29] px-2 py-0.5 bg-[#FAF4E4] rounded-lg border border-[#663A29]/10">
                    {acc.currency}
                  </span>
                </div>

                <div className="mt-4">
                  <h3 className="font-serif-display font-semibold text-[#46261A] text-base leading-tight">
                    {acc.name}
                  </h3>
                  <p className="text-[11px] text-[#8E6554] mt-0.5">
                    {acc.institution || 'Billetera Digital'}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#663A29]/8">
                  <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                    Saldo Disponible
                  </span>
                  <span className="text-xl font-serif-display font-semibold text-[#46261A] block mt-0.5">
                    {formatMoney(acc.balance, acc.currency)}
                  </span>
                </div>
              </div>

              {/* Equiv CNY if not CNY */}
              <div className="mt-4 pt-2.5 border-t border-[#663A29]/8 text-[11px] text-[#8E6554] flex items-center justify-between">
                <span>Equivalente:</span>
                <span className="font-semibold text-[#46261A]">
                  {formatMoney(cnyEquivalent, 'CNY')}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Transfer Between Accounts Modal */}
      {isTransferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Transferir entre Cuentas Propias
              </h3>
              <button
                onClick={() => setIsTransferModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Cuenta de Origen (Se debita)
                </label>
                <select
                  value={fromAccountId}
                  onChange={(e) => setFromAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} — {formatMoney(a.balance, a.currency)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Cuenta de Destino (Se acredita)
                </label>
                <select
                  value={toAccountId}
                  onChange={(e) => setToAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                >
                  {accounts
                    .filter((a) => a.id !== fromAccountId)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} — {formatMoney(a.balance, a.currency)}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Importe a Transferir (en moneda de origen)
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold text-sm text-[#46261A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Nota / Motivo
                </label>
                <input
                  type="text"
                  placeholder="Ej: Fondeo de Wise, retiro a Alipay..."
                  value={transferNotes}
                  onChange={(e) => setTransferNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setIsTransferModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Ejecutar Transferencia
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Account Modal */}
      {isAddAccountModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Agregar Nueva Cuenta
              </h3>
              <button
                onClick={() => setIsAddAccountModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddAccountSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Nombre de la cuenta
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Banco BOC, Efectivo, Tarjeta..."
                  value={newAccName}
                  onChange={(e) => setNewAccName(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Tipo
                  </label>
                  <select
                    value={newAccType}
                    onChange={(e) => setNewAccType(e.target.value as Account['type'])}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="bank">Banco</option>
                    <option value="digital_wallet">Billetera Digital</option>
                    <option value="cash">Efectivo</option>
                    <option value="savings">Ahorro</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Moneda
                  </label>
                  <select
                    value={newAccCurrency}
                    onChange={(e) => setNewAccCurrency(e.target.value as Currency)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="CNY">CNY (¥)</option>
                    <option value="USD">USD ($)</option>
                    <option value="ARS">ARS ($)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Saldo Inicial
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={newAccBalance}
                  onChange={(e) => setNewAccBalance(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Institución
                </label>
                <input
                  type="text"
                  placeholder="Ej: Bank of China, Alipay..."
                  value={newAccInstitution}
                  onChange={(e) => setNewAccInstitution(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setIsAddAccountModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Guardar Cuenta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
