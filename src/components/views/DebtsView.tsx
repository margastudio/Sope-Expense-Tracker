import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { Debt, Currency } from '../../types/finance';
import { formatMoney } from '../../utils/finance';
import {
  CreditCard,
  Calendar,
  AlertCircle,
  Plus,
  CheckCircle2,
  Clock,
  ArrowRight,
  X,
} from 'lucide-react';

export const DebtsView: React.FC = () => {
  const { debts, accounts, addDebt, payDebtInstallment } = useFinance();

  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isAddDebtModalOpen, setIsAddDebtModalOpen] = useState(false);
  const [selectedDebtId, setSelectedDebtId] = useState<string>(debts[0]?.id || '');
  const [payAccountId, setPayAccountId] = useState<string>(accounts[0]?.id || '');
  const [payAmount, setPayAmount] = useState<string>('');

  // New debt form
  const [newCreditor, setNewCreditor] = useState('');
  const [newTotalAmount, setNewTotalAmount] = useState('');
  const [newCurrency, setNewCurrency] = useState<Currency>('CNY');
  const [newDueDate, setNewDueDate] = useState('');
  const [newInstallmentsTotal, setNewInstallmentsTotal] = useState('1');
  const [newInstallmentsPaid, setNewInstallmentsPaid] = useState('0');
  const [newNotes, setNewNotes] = useState('');

  const totalDebtsPendingCNY = debts.reduce((sum, d) => (d.status === 'pagado' ? sum : sum + d.pendingBalanceCNY), 0);

  const handleOpenPayModal = (debt: Debt) => {
    setSelectedDebtId(debt.id);
    setPayAmount(debt.installmentAmount ? debt.installmentAmount.toString() : debt.pendingBalance.toString());
    setIsPayModalOpen(true);
  };

  const handlePaySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(payAmount);
    if (!val || val <= 0) return;

    payDebtInstallment(selectedDebtId, payAccountId, val);
    setPayAmount('');
    setIsPayModalOpen(false);
  };

  const handleAddDebtSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseFloat(newTotalAmount);
    if (!newCreditor.trim() || !total || total <= 0) return;

    const totalInst = parseInt(newInstallmentsTotal) || 1;
    const paidInst = parseInt(newInstallmentsPaid) || 0;
    const installmentVal = total / totalInst;
    const pending = Math.max(0, total - paidInst * installmentVal);

    addDebt({
      creditor: newCreditor.trim(),
      totalAmount: total,
      currency: newCurrency,
      dueDate: newDueDate || '2026-11-30',
      installmentsTotal: totalInst,
      installmentsPaid: paidInst,
      installmentAmount: Math.round(installmentVal * 100) / 100,
      pendingBalance: Math.round(pending * 100) / 100,
      status: pending <= 0 ? 'pagado' : 'pendiente',
      notes: newNotes.trim() || undefined,
    });

    setNewCreditor('');
    setNewTotalAmount('');
    setNewNotes('');
    setIsAddDebtModalOpen(false);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Control de Deudas y Obligaciones
          </h2>
          <p className="text-xs text-[#8E6554]">
            Seguimiento de cuotas, calendario de vencimientos y amortizaciones
          </p>
        </div>

        <button
          onClick={() => setIsAddDebtModalOpen(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>+ Nueva Obligación</span>
        </button>
      </div>

      {/* Overview Banner */}
      <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-widest block">
            Saldo Total de Obligaciones Pendientes
          </span>
          <span className="text-3xl font-serif-display font-bold text-[#B96B74] mt-1 block">
            {formatMoney(totalDebtsPendingCNY, 'CNY')}
          </span>
          <p className="text-xs text-[#8E6554] mt-1">
            Impacta directamente en el patrimonio neto y la reserva de liquidez
          </p>
        </div>

        {/* Calendar Alert Box */}
        <div className="p-3.5 bg-[#FAF4E4]/90 border border-[#663A29]/10 rounded-2xl flex items-center gap-3 max-w-md">
          <Calendar className="w-5 h-5 text-[#8E6554] shrink-0" />
          <div className="text-xs">
            <p className="font-semibold text-[#46261A]">Próximo Vencimiento Clave: UDE</p>
            <p className="text-[#8E6554] text-[11px] mt-0.5">
              30 de noviembre de 2026 · Cuota final por ¥4.729 para liquidar la deuda universitaria.
            </p>
          </div>
        </div>
      </div>

      {/* Debts Cards List */}
      <div className="space-y-4">
        {debts.map((d) => {
          const isPaid = d.status === 'pagado';
          const progressPercent = d.totalAmount > 0 ? Math.round(((d.totalAmount - d.pendingBalance) / d.totalAmount) * 100) : 100;

          return (
            <div
              key={d.id}
              className={`p-6 bg-[#FFFDF8] border rounded-3xl shadow-xs transition-all ${
                isPaid ? 'border-[#663A29]/8 opacity-75' : 'border-[#663A29]/15'
              }`}
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#663A29]/8">
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                      isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-[#FDF0EE] text-[#B96B74]'
                    }`}
                  >
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                        {d.creditor}
                      </h3>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                          isPaid
                            ? 'bg-[#F0F7ED] border-[#7CA677]/30 text-[#2B4B27]'
                            : 'bg-[#FFF7E8] border-[#D4A359]/30 text-[#6A4712]'
                        }`}
                      >
                        {isPaid ? 'Liquidada' : 'Pendiente'}
                      </span>
                    </div>
                    {d.notes && <p className="text-xs text-[#8E6554] mt-0.5">{d.notes}</p>}
                  </div>
                </div>

                {/* Actions */}
                {!isPaid && (
                  <button
                    onClick={() => handleOpenPayModal(d)}
                    className="px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors self-start md:self-auto"
                  >
                    Registrar Pago de Cuota
                  </button>
                )}
              </div>

              {/* Progress and installments info */}
              <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div>
                  <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                    Saldo Pendiente
                  </span>
                  <span className="text-lg font-serif-display font-semibold text-[#B96B74] block mt-0.5">
                    {formatMoney(d.pendingBalance, d.currency)}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                    Importe Total Deuda
                  </span>
                  <span className="text-lg font-serif-display font-semibold text-[#46261A] block mt-0.5">
                    {formatMoney(d.totalAmount, d.currency)}
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                    Cuotas Pagadas
                  </span>
                  <span className="text-sm font-semibold text-[#46261A] block mt-1">
                    {d.installmentsPaid} de {d.installmentsTotal} cuotas
                  </span>
                </div>

                <div>
                  <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                    Vencimiento Cuota
                  </span>
                  <span className="text-sm font-semibold text-[#46261A] block mt-1">
                    {d.dueDate}
                  </span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mt-4 pt-3 border-t border-[#663A29]/8 space-y-1">
                <div className="flex justify-between text-[11px] text-[#8E6554]">
                  <span>Progreso de amortización</span>
                  <span className="font-semibold text-[#46261A]">{progressPercent}% amortizado</span>
                </div>
                <div className="h-2 w-full bg-[#FAF4E4] rounded-full overflow-hidden border border-[#663A29]/10">
                  <div
                    className="h-full bg-emerald-700 rounded-full transition-all duration-300"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pay Modal */}
      {isPayModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Registrar Pago de Cuota
              </h3>
              <button
                onClick={() => setIsPayModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePaySubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Cuenta Pagadora (Se debita)
                </label>
                <select
                  value={payAccountId}
                  onChange={(e) => setPayAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} — Saldo: {formatMoney(a.balance, a.currency)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Importe del Pago
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="0.00"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold text-sm text-[#46261A]"
                />
              </div>

              <div className="p-2.5 bg-[#FAF4E4]/60 rounded-xl text-[11px] text-[#8E6554]">
                Este pago reduce el saldo de la deuda y registra automáticamente un movimiento de egreso en tu cuenta bancaria/billetera.
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setIsPayModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Confirmar Pago de Cuota
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Debt Modal */}
      {isAddDebtModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Agregar Nueva Deuda u Obligación
              </h3>
              <button
                onClick={() => setIsAddDebtModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddDebtSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Acreedor / Institución
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Banco, Préstamo, Universidad..."
                  value={newCreditor}
                  onChange={(e) => setNewCreditor(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Importe Total
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={newTotalAmount}
                    onChange={(e) => setNewTotalAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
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
                    Cuotas Totales
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={newInstallmentsTotal}
                    onChange={(e) => setNewInstallmentsTotal(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Cuotas Ya Pagadas
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={newInstallmentsPaid}
                    onChange={(e) => setNewInstallmentsPaid(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Fecha Próximo Vencimiento
                </label>
                <input
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Notas / Condiciones
                </label>
                <input
                  type="text"
                  placeholder="Detalles..."
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setIsAddDebtModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Guardar Deuda
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
