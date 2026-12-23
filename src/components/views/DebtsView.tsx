import React, { useState, useMemo } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { Debt, Currency } from '../../types/finance';
import { formatMoney } from '../../utils/finance';
import {
  CreditCard,
  Calendar,
  Plus,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';

export const DebtsView: React.FC = () => {
  const { debts, accounts, addDebt, updateDebt, deleteDebt, payDebtInstallment } = useFinance();

  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isAddDebtModalOpen, setIsAddDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);
  const [editTotalInput, setEditTotalInput] = useState('');
  const [editPendingInput, setEditPendingInput] = useState('');
  const [deletingDebt, setDeletingDebt] = useState<Debt | null>(null);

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

  const totalDebtsPendingCNY = useMemo(
    () => debts.reduce((sum, d) => (d.status === 'pagado' ? sum : sum + d.pendingBalanceCNY), 0),
    [debts]
  );

  const nextPendingDebt = useMemo(() => {
    const pending = debts.filter((d) => d.status !== 'pagado');
    if (pending.length === 0) return null;
    return [...pending].sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31'))[0];
  }, [debts]);

  const handleOpenPayModal = (debt: Debt) => {
    setSelectedDebtId(debt.id);
    setPayAmount(debt.installmentAmount ? debt.installmentAmount.toString() : debt.pendingBalance.toString());
    setIsPayModalOpen(true);
  };

  const handleOpenEditModal = (debt: Debt) => {
    setEditingDebt({ ...debt });
    setEditTotalInput(String(debt.totalAmount));
    setEditPendingInput(String(debt.pendingBalance));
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

    const totalInst = Math.max(1, parseInt(newInstallmentsTotal) || 1);
    const paidInst = Math.min(totalInst, Math.max(0, parseInt(newInstallmentsPaid) || 0));
    const installmentVal = total / totalInst;
    const pending = Math.max(0, total - paidInst * installmentVal);

    addDebt({
      creditor: newCreditor.trim(),
      totalAmount: total,
      currency: newCurrency,
      dueDate: newDueDate || new Date().toISOString().slice(0, 10),
      installmentsTotal: totalInst,
      installmentsPaid: paidInst,
      installmentAmount: Math.round(installmentVal * 100) / 100,
      pendingBalance: Math.round(pending * 100) / 100,
      status: pending <= 0 ? 'pagado' : 'pendiente',
      notes: newNotes.trim() || undefined,
    });

    setNewCreditor('');
    setNewTotalAmount('');
    setNewDueDate('');
    setNewInstallmentsTotal('1');
    setNewInstallmentsPaid('0');
    setNewNotes('');
    setIsAddDebtModalOpen(false);
  };

  const handleEditDebtSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDebt || !editingDebt.creditor.trim()) return;

    const parsedTotal = parseFloat(editTotalInput);
    const parsedPending = parseFloat(editPendingInput);
    const totalAmount = Number.isFinite(parsedTotal) && parsedTotal >= 0 ? parsedTotal : 0;
    const pendingBalance =
      editingDebt.status === 'pagado'
        ? 0
        : Number.isFinite(parsedPending) && parsedPending >= 0
        ? parsedPending
        : 0;

    updateDebt({
      ...editingDebt,
      creditor: editingDebt.creditor.trim(),
      totalAmount,
      pendingBalance,
      notes: editingDebt.notes?.trim() || undefined,
    });

    setEditingDebt(null);
  };

  const handleConfirmDelete = () => {
    if (!deletingDebt) return;
    deleteDebt(deletingDebt.id);
    setDeletingDebt(null);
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
          type="button"
          onClick={() => setIsAddDebtModalOpen(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva Obligación</span>
        </button>
      </div>

      {/* Overview Banner */}
      <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-widest block">
            Saldo Total de Obligaciones Pendientes
          </span>
          <span className="text-3xl font-serif-display font-bold text-[#B96B74] mt-1 block tabular-nums">
            {formatMoney(totalDebtsPendingCNY, 'CNY')}
          </span>
          <p className="text-xs text-[#8E6554] mt-1">
            Impacta directamente en el patrimonio neto y la reserva de liquidez
          </p>
        </div>

        {/* Dynamic Calendar Alert Box */}
        <div className="p-3.5 bg-[#FAF4E4]/90 border border-[#663A29]/10 rounded-2xl flex items-center gap-3 max-w-md">
          <Calendar className="w-5 h-5 text-[#8E6554] shrink-0" />
          {nextPendingDebt ? (
            <div className="text-xs">
              <p className="font-semibold text-[#46261A]">
                Próximo Vencimiento: {nextPendingDebt.creditor}
              </p>
              <p className="text-[#8E6554] text-[11px] mt-0.5 tabular-nums">
                {nextPendingDebt.dueDate} · Saldo pendiente de{' '}
                {formatMoney(nextPendingDebt.pendingBalance, nextPendingDebt.currency)}.
              </p>
            </div>
          ) : (
            <div className="text-xs">
              <p className="font-semibold text-[#215A3E]">Sin vencimientos pendientes</p>
              <p className="text-[#8E6554] text-[11px] mt-0.5">
                Todas tus deudas y obligaciones registradas están al día.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Debts Cards List */}
      {debts.length === 0 ? (
        <div className="bg-[#FFFDF8] border border-[#663A29]/12 rounded-3xl p-12 text-center shadow-xs space-y-3">
          <CreditCard className="w-8 h-8 text-[#8E6554]/60 mx-auto" />
          <p className="text-sm font-medium text-[#46261A]">
            No tenés deudas u obligaciones registradas.
          </p>
          <p className="text-xs text-[#8E6554]">
            Agregá una obligación para hacer seguimiento de cuotas y vencimientos.
          </p>
          <button
            type="button"
            onClick={() => setIsAddDebtModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva Obligación</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {debts.map((d) => {
            const isPaid = d.status === 'pagado';
            const progressPercent =
              d.totalAmount > 0
                ? Math.min(100, Math.max(0, Math.round(((d.totalAmount - d.pendingBalance) / d.totalAmount) * 100)))
                : 100;

            return (
              <div
                key={d.id}
                className={`p-6 bg-[#FFFDF8] border rounded-3xl shadow-xs transition-all ${
                  isPaid ? 'border-[#663A29]/8 opacity-80' : 'border-[#663A29]/15'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#663A29]/8">
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                        isPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-[#FDF0EE] text-[#B96B74]'
                      }`}
                    >
                      <CreditCard className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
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
                  <div className="flex items-center gap-2 self-start md:self-auto shrink-0">
                    {!isPaid && (
                      <button
                        type="button"
                        onClick={() => handleOpenPayModal(d)}
                        className="px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors whitespace-nowrap"
                      >
                        Registrar Pago de Cuota
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(d)}
                      title="Editar deuda"
                      aria-label={`Editar ${d.creditor}`}
                      className="p-2 rounded-xl border border-[#663A29]/15 bg-[#FAF4E4]/60 text-[#663A29] hover:text-[#46261A] hover:bg-[#F5EEDC] transition-colors"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeletingDebt(d)}
                      title="Eliminar deuda"
                      aria-label={`Eliminar ${d.creditor}`}
                      className="p-2 rounded-xl border border-[#663A29]/15 bg-[#FAF4E4]/60 text-[#8E6554] hover:text-[#B96B74] hover:border-[#B96B74]/30 hover:bg-[#B96B74]/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress and installments info */}
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  <div>
                    <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                      Saldo Pendiente
                    </span>
                    <span className="text-lg font-serif-display font-semibold text-[#B96B74] block mt-0.5 tabular-nums">
                      {formatMoney(d.pendingBalance, d.currency)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                      Importe Total Deuda
                    </span>
                    <span className="text-lg font-serif-display font-semibold text-[#46261A] block mt-0.5 tabular-nums">
                      {formatMoney(d.totalAmount, d.currency)}
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                      Cuotas Pagadas
                    </span>
                    <span className="text-sm font-semibold text-[#46261A] block mt-1 tabular-nums">
                      {d.installmentsPaid} de {d.installmentsTotal} cuotas
                    </span>
                  </div>

                  <div>
                    <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                      Vencimiento Cuota
                    </span>
                    <span className="text-sm font-semibold text-[#46261A] block mt-1 tabular-nums">
                      {d.dueDate}
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4 pt-3 border-t border-[#663A29]/8 space-y-1">
                  <div className="flex justify-between text-[11px] text-[#8E6554]">
                    <span>Progreso de amortización</span>
                    <span className="font-semibold text-[#46261A] tabular-nums">
                      {progressPercent}% amortizado
                    </span>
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
      )}

      {/* Pay Modal */}
      {isPayModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Registrar Pago de Cuota"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Registrar Pago de Cuota
              </h3>
              <button
                type="button"
                aria-label="Cerrar modal de pago"
                onClick={() => setIsPayModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handlePaySubmit} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label
                  htmlFor="pay-debt-account"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Cuenta Pagadora (Se debita)
                </label>
                <select
                  id="pay-debt-account"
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
                <label
                  htmlFor="pay-debt-amount"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Importe del Pago
                </label>
                <input
                  id="pay-debt-amount"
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
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Agregar Nueva Deuda u Obligación"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Agregar Nueva Deuda u Obligación
              </h3>
              <button
                type="button"
                aria-label="Cerrar modal de nueva deuda"
                onClick={() => setIsAddDebtModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddDebtSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label
                  htmlFor="new-debt-creditor"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Acreedor / Institución
                </label>
                <input
                  id="new-debt-creditor"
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
                  <label
                    htmlFor="new-debt-total"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Importe Total
                  </label>
                  <input
                    id="new-debt-total"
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
                  <label
                    htmlFor="new-debt-currency"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Moneda
                  </label>
                  <select
                    id="new-debt-currency"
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
                  <label
                    htmlFor="new-debt-inst-total"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Cuotas Totales
                  </label>
                  <input
                    id="new-debt-inst-total"
                    type="number"
                    min="1"
                    value={newInstallmentsTotal}
                    onChange={(e) => setNewInstallmentsTotal(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label
                    htmlFor="new-debt-inst-paid"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Cuotas Ya Pagadas
                  </label>
                  <input
                    id="new-debt-inst-paid"
                    type="number"
                    min="0"
                    value={newInstallmentsPaid}
                    onChange={(e) => setNewInstallmentsPaid(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="new-debt-due"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Fecha Próximo Vencimiento
                </label>
                <input
                  id="new-debt-due"
                  type="date"
                  value={newDueDate}
                  onChange={(e) => setNewDueDate(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="new-debt-notes"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Notas / Condiciones
                </label>
                <input
                  id="new-debt-notes"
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

      {/* Edit Debt Modal */}
      {editingDebt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Editar Deuda u Obligación"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs"
        >
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Editar Deuda u Obligación
              </h3>
              <button
                type="button"
                aria-label="Cerrar modal de edición"
                onClick={() => setEditingDebt(null)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditDebtSubmit} className="mt-4 space-y-3 text-xs">
              <div>
                <label
                  htmlFor="edit-debt-creditor"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Acreedor / Institución
                </label>
                <input
                  id="edit-debt-creditor"
                  type="text"
                  required
                  value={editingDebt.creditor}
                  onChange={(e) => setEditingDebt({ ...editingDebt, creditor: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-debt-total"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Importe Total
                  </label>
                  <input
                    id="edit-debt-total"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={editTotalInput}
                    onChange={(e) => setEditTotalInput(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-debt-pending"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Saldo Pendiente
                  </label>
                  <input
                    id="edit-debt-pending"
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    disabled={editingDebt.status === 'pagado'}
                    value={editingDebt.status === 'pagado' ? '0' : editPendingInput}
                    onChange={(e) => setEditPendingInput(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl disabled:opacity-60"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-debt-currency"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Moneda
                  </label>
                  <select
                    id="edit-debt-currency"
                    value={editingDebt.currency}
                    onChange={(e) =>
                      setEditingDebt({ ...editingDebt, currency: e.target.value as Currency })
                    }
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="CNY">CNY (¥)</option>
                    <option value="USD">USD ($)</option>
                    <option value="ARS">ARS ($)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="edit-debt-status"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Estado
                  </label>
                  <select
                    id="edit-debt-status"
                    value={editingDebt.status}
                    onChange={(e) => {
                      const nextStatus = e.target.value as Debt['status'];
                      setEditingDebt({ ...editingDebt, status: nextStatus });
                      if (nextStatus === 'pendiente' && (parseFloat(editPendingInput) || 0) <= 0) {
                        setEditPendingInput(editTotalInput || '0');
                      }
                    }}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="pendiente">Pendiente</option>
                    <option value="pagado">Liquidada</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-debt-inst-total"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Cuotas Totales
                  </label>
                  <input
                    id="edit-debt-inst-total"
                    type="number"
                    min="1"
                    value={editingDebt.installmentsTotal}
                    onChange={(e) =>
                      setEditingDebt({
                        ...editingDebt,
                        installmentsTotal: Math.max(1, parseInt(e.target.value) || 1),
                      })
                    }
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-debt-inst-paid"
                    className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                  >
                    Cuotas Pagadas
                  </label>
                  <input
                    id="edit-debt-inst-paid"
                    type="number"
                    min="0"
                    value={editingDebt.installmentsPaid}
                    onChange={(e) =>
                      setEditingDebt({
                        ...editingDebt,
                        installmentsPaid: Math.max(0, parseInt(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-debt-due"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Fecha Próximo Vencimiento
                </label>
                <input
                  id="edit-debt-due"
                  type="date"
                  value={editingDebt.dueDate}
                  onChange={(e) => setEditingDebt({ ...editingDebt, dueDate: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-debt-notes"
                  className="block text-[11px] font-semibold text-[#8E6554] mb-1"
                >
                  Notas / Condiciones
                </label>
                <input
                  id="edit-debt-notes"
                  type="text"
                  placeholder="Detalles..."
                  value={editingDebt.notes || ''}
                  onChange={(e) => setEditingDebt({ ...editingDebt, notes: e.target.value })}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setEditingDebt(null)}
                  className="px-3.5 py-1.5 text-xs text-[#8E6554] hover:text-[#46261A]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingDebt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar eliminación de deuda"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs"
        >
          <div className="w-full max-w-sm bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                ¿Eliminar deuda?
              </h3>
              <p className="text-xs text-[#8E6554]">
                Vas a eliminar <strong className="text-[#46261A]">{deletingDebt.creditor}</strong>
                {deletingDebt.status !== 'pagado' && (
                  <>
                    {' '}
                    (saldo pendiente:{' '}
                    <span className="font-semibold text-[#B96B74]">
                      {formatMoney(deletingDebt.pendingBalance, deletingDebt.currency)}
                    </span>
                    )
                  </>
                )}
                . Esta acción no borra movimientos ya pagados en tu historial.
              </p>
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-[#663A29]/10">
              <button
                type="button"
                onClick={() => setDeletingDebt(null)}
                className="px-3.5 py-2 text-xs font-medium text-[#663A29] hover:bg-[#FAF4E4] rounded-xl transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-[#B96B74] hover:bg-[#9D525B] text-[#FFFDF8] rounded-xl text-xs font-semibold transition-colors"
              >
                Eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
