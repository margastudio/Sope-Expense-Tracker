import React, { useState } from 'react';
import { useFinance } from '../../context/FinanceContext';
import { FreelanceProject, FreelanceService, ProjectStatus, Currency } from '../../types/finance';
import { convertCurrency, formatMoney } from '../../utils/finance';
import {
  Briefcase,
  Plus,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ArrowRight,
  ShieldAlert,
  Sparkles,
  Calendar,
  X,
} from 'lucide-react';

export const IncomeView: React.FC = () => {
  const {
    freelanceProjects,
    accounts,
    exchangeRates,
    addFreelanceProject,
    updateFreelanceProject,
    collectFreelanceProject,
  } = useFinance();

  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [isCollectModalOpen, setIsCollectModalOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [targetAccountId, setTargetAccountId] = useState<string>(accounts[0]?.id || '');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // New project state
  const [client, setClient] = useState('');
  const [service, setService] = useState<FreelanceService>('Diseño UX/UI');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<Currency>('CNY');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [status, setStatus] = useState<ProjectStatus>('en_proceso');
  const [associatedExpenses, setAssociatedExpenses] = useState('');
  const [notes, setNotes] = useState('');

  const services: FreelanceService[] = [
    'Diseño UX/UI',
    'Diseño web',
    'Proyectos de Marga Studio',
    'Trabajos de modelaje',
    'Otros trabajos freelance',
  ];

  const statuses: { id: ProjectStatus; label: string }[] = [
    { id: 'potencial', label: 'Potencial' },
    { id: 'confirmado', label: 'Confirmado' },
    { id: 'en_proceso', label: 'En Proceso' },
    { id: 'entregado', label: 'Entregado' },
    { id: 'cobrado', label: 'Cobrado' },
  ];

  const filtered = freelanceProjects.filter((p) => {
    if (filterStatus !== 'all' && p.status !== filterStatus) return false;
    return true;
  });

  // Calculate totals
  let totalCobradoCNY = 0;
  let totalPendienteCobroCNY = 0;
  let totalPotencialCNY = 0;

  freelanceProjects.forEach((p) => {
    const netAmount = p.agreedAmount - p.associatedExpenses;
    const cny = convertCurrency(netAmount, p.currency, 'CNY', exchangeRates);

    if (p.status === 'cobrado') {
      totalCobradoCNY += cny;
    } else if (p.status === 'potencial') {
      totalPotencialCNY += cny;
    } else {
      totalPendienteCobroCNY += cny;
    }
  });

  const handleOpenCollect = (projectId: string) => {
    setSelectedProjectId(projectId);
    setIsCollectModalOpen(true);
  };

  const handleConfirmCollect = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId || !targetAccountId) return;
    collectFreelanceProject(selectedProjectId, targetAccountId);
    setIsCollectModalOpen(false);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(amount);
    if (!client.trim() || !val || val <= 0) return;

    addFreelanceProject({
      client: client.trim(),
      service,
      agreedAmount: val,
      currency,
      deliveryDate: deliveryDate || new Date().toISOString().slice(0, 10),
      paymentDate: paymentDate || new Date().toISOString().slice(0, 10),
      status,
      associatedExpenses: parseFloat(associatedExpenses) || 0,
      notes: notes.trim() || undefined,
    });

    setClient('');
    setAmount('');
    setAssociatedExpenses('');
    setNotes('');
    setIsAddModalOpen(false);
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-serif-display font-semibold text-[#46261A]">
            Ingresos Variables y Freelance
          </h2>
          <p className="text-xs text-[#8E6554]">
            Diseño UX/UI, Web, Marga Studio y trabajos de modelaje
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-1.5 px-4 py-2 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>+ Nuevo Proyecto Freelance</span>
        </button>
      </div>

      {/* Golden Rule Banner */}
      <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl shadow-xs flex items-start gap-3.5">
        <ShieldAlert className="w-5 h-5 text-[#8E6554] shrink-0 mt-0.5" />
        <div className="text-xs">
          <p className="font-semibold text-[#46261A]">
            Regla de Oro: Solo el dinero efectivamente cobrado es liquidez disponible
          </p>
          <p className="text-[#8E6554] mt-0.5">
            Los proyectos potenciales, confirmados o entregados pendientes de pago se reflejan en el flujo proyectado pero <strong>nunca</strong> se suman al dinero disponible ni al Safe to Spend hasta que confirmas su cobro.
          </p>
        </div>
      </div>

      {/* Aggregate KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl shadow-xs">
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
            Efectivamente Cobrado (Líquido)
          </span>
          <span className="text-2xl font-serif-display font-semibold text-emerald-800 mt-1 block">
            {formatMoney(totalCobradoCNY, 'CNY')}
          </span>
          <span className="text-[11px] text-[#8E6554]">Depositado en tus cuentas</span>
        </div>

        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl shadow-xs">
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
            Por Cobrar (Confirmado + En proceso)
          </span>
          <span className="text-2xl font-serif-display font-semibold text-[#46261A] mt-1 block">
            {formatMoney(totalPendienteCobroCNY, 'CNY')}
          </span>
          <span className="text-[11px] text-[#8E6554]">Flujo comprometido próximo</span>
        </div>

        <div className="p-4 bg-[#FFFDF8] border border-[#663A29]/12 rounded-2xl shadow-xs">
          <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
            Pipeline Potencial
          </span>
          <span className="text-2xl font-serif-display font-semibold text-[#8E6554] mt-1 block">
            {formatMoney(totalPotencialCNY, 'CNY')}
          </span>
          <span className="text-[11px] text-[#8E6554]">Propuestas en negociación</span>
        </div>
      </div>

      {/* Status Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 p-1 bg-[#F5EEDC] border border-[#663A29]/10 rounded-2xl text-xs">
        <button
          onClick={() => setFilterStatus('all')}
          className={`px-3.5 py-1.5 rounded-xl font-medium transition-all ${
            filterStatus === 'all'
              ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs'
              : 'text-[#663A29] hover:bg-[#663A29]/8'
          }`}
        >
          Todos ({freelanceProjects.length})
        </button>
        {statuses.map((s) => (
          <button
            key={s.id}
            onClick={() => setFilterStatus(s.id)}
            className={`px-3.5 py-1.5 rounded-xl font-medium whitespace-nowrap transition-all ${
              filterStatus === s.id
                ? 'bg-[#663A29] text-[#FBF5DB] shadow-xs'
                : 'text-[#663A29] hover:bg-[#663A29]/8'
            }`}
          >
            {s.label} ({freelanceProjects.filter((p) => p.status === s.id).length})
          </button>
        ))}
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((proj) => {
          const isCollected = proj.status === 'cobrado';
          const net = proj.agreedAmount - proj.associatedExpenses;
          const netCNY = convertCurrency(net, proj.currency, 'CNY', exchangeRates);

          return (
            <div
              key={proj.id}
              className={`p-6 bg-[#FFFDF8] border rounded-3xl shadow-xs flex flex-col justify-between transition-all ${
                isCollected ? 'border-[#663A29]/10' : 'border-[#663A29]/15'
              }`}
            >
              <div>
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] uppercase font-semibold text-[#8E6554] tracking-wider block">
                      {proj.service}
                    </span>
                    <h3 className="text-base font-serif-display font-semibold text-[#46261A] mt-0.5">
                      {proj.client}
                    </h3>
                  </div>

                  {/* Status Dropdown/Badge */}
                  <select
                    value={proj.status}
                    onChange={(e) =>
                      updateFreelanceProject({
                        ...proj,
                        status: e.target.value as ProjectStatus,
                      })
                    }
                    className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border focus:outline-none ${
                      isCollected
                        ? 'bg-[#F0F7ED] border-[#7CA677]/30 text-[#2B4B27]'
                        : proj.status === 'potencial'
                        ? 'bg-[#F7F4EE] border-[#663A29]/15 text-[#8E6554]'
                        : 'bg-[#FFF7E8] border-[#D4A359]/30 text-[#6A4712]'
                    }`}
                  >
                    <option value="potencial">Potencial</option>
                    <option value="confirmado">Confirmado</option>
                    <option value="en_proceso">En Proceso</option>
                    <option value="entregado">Entregado</option>
                    <option value="cobrado">Cobrado</option>
                  </select>
                </div>

                {proj.notes && (
                  <p className="text-xs text-[#8E6554] mt-2 italic">{proj.notes}</p>
                )}

                {/* Amount breakdown */}
                <div className="mt-4 pt-3 border-t border-[#663A29]/8 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                      Honorarios Acordados
                    </span>
                    <span className="text-base font-serif-display font-semibold text-[#46261A] block mt-0.5">
                      {formatMoney(proj.agreedAmount, proj.currency)}
                    </span>
                    {proj.currency !== 'CNY' && (
                      <span className="text-[10px] text-[#8E6554]">
                        ≈ {formatMoney(convertCurrency(proj.agreedAmount, proj.currency, 'CNY', exchangeRates), 'CNY')}
                      </span>
                    )}
                  </div>

                  <div>
                    <span className="text-[10px] text-[#8E6554] uppercase tracking-wider block font-semibold">
                      Neto (Menos Gastos)
                    </span>
                    <span className="text-base font-serif-display font-semibold text-emerald-800 block mt-0.5">
                      {formatMoney(net, proj.currency)}
                    </span>
                    {proj.associatedExpenses > 0 && (
                      <span className="text-[10px] text-[#B96B74]">
                        Gastos: -{formatMoney(proj.associatedExpenses, proj.currency)}
                      </span>
                    )}
                  </div>
                </div>

                {/* Dates */}
                <div className="mt-4 pt-3 border-t border-[#663A29]/8 text-[11px] text-[#8E6554] flex justify-between">
                  <span>Entrega: {proj.deliveryDate}</span>
                  <span>Cobro est.: {proj.paymentDate}</span>
                </div>
              </div>

              {/* Bottom Action */}
              {!isCollected && (
                <div className="mt-5 pt-3 border-t border-[#663A29]/8 flex justify-end">
                  <button
                    onClick={() => handleOpenCollect(proj.id)}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#663A29] hover:bg-[#46261A] text-[#FBF5DB] rounded-xl text-xs font-semibold shadow-xs transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Cobrar y Liquidar Fondos</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Collect Modal */}
      {isCollectModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Confirmar Cobro de Proyecto
              </h3>
              <button
                onClick={() => setIsCollectModalOpen(false)}
                className="p-1 rounded-full text-[#8E6554] hover:bg-[#663A29]/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleConfirmCollect} className="mt-4 space-y-3.5 text-xs">
              <p className="text-[#8E6554]">
                Al confirmar el cobro, el dinero pasará a ser <strong>liquidez real</strong> y se sumará inmediatamente al saldo de la cuenta que elijas.
              </p>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Cuenta de Destino del Depósito
                </label>
                <select
                  value={targetAccountId}
                  onChange={(e) => setTargetAccountId(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl text-[#46261A]"
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.currency}) — Saldo actual: {formatMoney(a.balance, a.currency)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-[#663A29]/10">
                <button
                  type="button"
                  onClick={() => setIsCollectModalOpen(false)}
                  className="px-3 py-1.5 text-xs text-[#8E6554]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#663A29] text-[#FBF5DB] rounded-xl font-semibold"
                >
                  Confirmar Cobro Efectivo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Project Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#46261A]/40 backdrop-blur-xs">
          <div className="w-full max-w-md bg-[#FFFDF8] border border-[#663A29]/15 rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-[#663A29]/10">
              <h3 className="text-lg font-serif-display font-semibold text-[#46261A]">
                Nuevo Proyecto Freelance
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
                  Cliente / Empresa
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ej: Marga Studio, Brand Co..."
                  value={client}
                  onChange={(e) => setClient(e.target.value)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Servicio
                </label>
                <select
                  value={service}
                  onChange={(e) => setService(e.target.value as FreelanceService)}
                  className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                >
                  {services.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Importe Acordado
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Moneda
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl font-semibold"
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
                    Gastos Asociados
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={associatedExpenses}
                    onChange={(e) => setAssociatedExpenses(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Estado Inicial
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as ProjectStatus)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  >
                    <option value="potencial">Potencial</option>
                    <option value="confirmado">Confirmado</option>
                    <option value="en_proceso">En Proceso</option>
                    <option value="entregado">Entregado</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Fecha de Entrega
                  </label>
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                    Fecha Estimada Cobro
                  </label>
                  <input
                    type="date"
                    value={paymentDate}
                    onChange={(e) => setPaymentDate(e.target.value)}
                    className="w-full px-3 py-2 bg-[#FAF4E4] border border-[#663A29]/20 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8E6554] mb-1">
                  Notas / Alcance
                </label>
                <input
                  type="text"
                  placeholder="Detalle del proyecto..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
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
                  Guardar Proyecto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
