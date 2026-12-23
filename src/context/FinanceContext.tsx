import React, { createContext, useContext, useEffect, useState, useMemo, useCallback, useRef } from 'react';
import {
  Account,
  BudgetCategory,
  Currency,
  Debt,
  ExchangeRates,
  FinancialAlert,
  FreelanceProject,
  Goal,
  PlannedCommitment,
  SavingVault,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import {
  INITIAL_ACCOUNTS,
  INITIAL_BUDGET_CATEGORIES,
  INITIAL_COMMITMENTS,
  INITIAL_DEBTS,
  INITIAL_EXCHANGE_RATES,
  INITIAL_FREELANCE_PROJECTS,
  INITIAL_GOALS,
  INITIAL_SAVINGS,
  INITIAL_TRANSACTIONS,
} from '../data/initialData';
import {
  calculateNetWorthBreakdown,
  calculateSafeToSpend,
  convertCurrency,
  NetWorthBreakdown,
  SafeToSpendResult,
} from '../utils/finance';
import { useAuth } from './AuthContext';
import {
  deleteAccountInSupabase,
  deleteTransactionInSupabase,
  fetchUserFinanceFromSupabase,
  mapDbTransactionToApp,
  mergeTransactionsUnique,
  uploadLocalStateToSupabaseApi,
  upsertAccountInSupabase,
  upsertTransactionInSupabase,
  type DbTransactionRow,
} from '../lib/supabaseFinanceSync';

const STORAGE_KEY = 'sope_finance_state_v1';
const LEGACY_STORAGE_KEY = 'bloom_finance_state_v1';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface GeminiCommandOutcome {
  ok: boolean;
  reply: string;
  recordedTransactions: Transaction[];
  error?: string;
}

interface FinanceContextType {
  accounts: Account[];
  transactions: Transaction[];
  categories: BudgetCategory[];
  debts: Debt[];
  goals: Goal[];
  freelanceProjects: FreelanceProject[];
  commitments: PlannedCommitment[];
  savings: SavingVault[];
  exchangeRates: ExchangeRates;
  displayCurrency: Currency;
  setDisplayCurrency: (currency: Currency) => void;
  totalLiquidBalanceCNY: number;
  totalSavingsCNY: number;
  totalDebtsCNY: number;
  totalNetWorthCNY: number;
  netWorthBreakdown: NetWorthBreakdown;
  safeToSpendResult: SafeToSpendResult;
  monthlyIncomeCNY: number;
  monthlyExpensesCNY: number;
  monthlyBalanceCNY: number;
  alerts: FinancialAlert[];
  // Cloud & Gemini state
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  needsInitialUpload: boolean;
  lastSyncMessage: string | null;
  syncFromSupabase: () => Promise<void>;
  uploadLocalToSupabase: () => Promise<{ ok: boolean; message: string }>;
  submitGeminiCommand: (message: string) => Promise<GeminiCommandOutcome>;
  // Actions
  addTransaction: (data: Omit<Transaction, 'id' | 'exchangeRateToCNY' | 'amountCNY'>) => Transaction;
  importTransactionsBatch: (items: Array<Omit<Transaction, 'id' | 'exchangeRateToCNY' | 'amountCNY'> & { id?: string }>) => { importedCount: number; skippedDuplicates: number };
  updateTransaction: (transaction: Transaction) => void;
  deleteTransaction: (id: string) => void;
  addAccount: (data: Omit<Account, 'id'>) => void;
  updateAccount: (account: Account) => void;
  deleteAccount: (id: string) => void;
  transferBetweenAccounts: (fromId: string, toId: string, amount: number, notes?: string) => void;
  addSavingVault: (data: Omit<SavingVault, 'id' | 'updatedAt'>) => void;
  updateSavingVault: (vault: SavingVault) => void;
  deleteSavingVault: (id: string) => void;
  depositToSaving: (vaultId: string, sourceAccountId: string | 'external', amount: number, notes?: string) => void;
  withdrawFromSaving: (vaultId: string, targetAccountId: string, amount: number, notes?: string) => void;
  updateBudget: (categoryId: string, monthlyBudgetCNY: number) => void;
  addDebt: (data: Omit<Debt, 'id' | 'exchangeRateToCNY' | 'pendingBalanceCNY'>) => void;
  updateDebt: (debt: Debt) => void;
  deleteDebt: (id: string) => void;
  payDebtInstallment: (debtId: string, accountId: string, amount: number) => void;
  addGoal: (data: Omit<Goal, 'id'>) => void;
  contributeToGoal: (goalId: string, accountId: string, amount: number, currency: Currency) => void;
  addFreelanceProject: (data: Omit<FreelanceProject, 'id' | 'exchangeRateToCNY'>) => void;
  updateFreelanceProject: (project: FreelanceProject) => void;
  collectFreelanceProject: (projectId: string, targetAccountId: string) => void;
  toggleCommitmentStatus: (id: string, newStatus: 'Pendiente de pago' | 'Previsto' | 'Pagado') => void;
  addCommitment: (data: Omit<PlannedCommitment, 'id'>) => void;
  deleteCommitment: (id: string) => void;
  updateExchangeRates: (newRates: Partial<ExchangeRates>) => void;
  resetToDefaults: () => void;
  exportDataJSON: () => string;
  importDataJSON: (jsonString: string) => boolean;
}

const FinanceContext = createContext<FinanceContextType | undefined>(undefined);

export const FinanceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Try to load persisted data from localStorage
  const loadInitialState = () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          accounts: Array.isArray(parsed.accounts) ? parsed.accounts : INITIAL_ACCOUNTS,
          transactions: Array.isArray(parsed.transactions)
            ? [...parsed.transactions].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
            : INITIAL_TRANSACTIONS,
          categories: Array.isArray(parsed.categories) ? parsed.categories : INITIAL_BUDGET_CATEGORIES,
          debts: Array.isArray(parsed.debts) ? parsed.debts : INITIAL_DEBTS,
          goals: Array.isArray(parsed.goals) ? parsed.goals : INITIAL_GOALS,
          freelanceProjects: Array.isArray(parsed.freelanceProjects) ? parsed.freelanceProjects : INITIAL_FREELANCE_PROJECTS,
          commitments: Array.isArray(parsed.commitments) ? parsed.commitments : INITIAL_COMMITMENTS,
          savings: Array.isArray(parsed.savings) ? parsed.savings : INITIAL_SAVINGS,
          exchangeRates: parsed.exchangeRates || INITIAL_EXCHANGE_RATES,
        };
      }
    } catch (e) {
      console.warn('Error reading from localStorage, using seed defaults', e);
    }
    return {
      accounts: INITIAL_ACCOUNTS,
      transactions: INITIAL_TRANSACTIONS,
      categories: INITIAL_BUDGET_CATEGORIES,
      debts: INITIAL_DEBTS,
      goals: INITIAL_GOALS,
      freelanceProjects: INITIAL_FREELANCE_PROJECTS,
      commitments: INITIAL_COMMITMENTS,
      savings: INITIAL_SAVINGS,
      exchangeRates: INITIAL_EXCHANGE_RATES,
    };
  };

  const { supabase, session, user } = useAuth();
  const initial = loadInitialState();

  const [accounts, setAccounts] = useState<Account[]>(initial.accounts);
  const [transactions, setTransactions] = useState<Transaction[]>(initial.transactions);
  const [categories, setCategories] = useState<BudgetCategory[]>(initial.categories);
  const [debts, setDebts] = useState<Debt[]>(initial.debts);
  const [goals, setGoals] = useState<Goal[]>(initial.goals);
  const [freelanceProjects, setFreelanceProjects] = useState<FreelanceProject[]>(initial.freelanceProjects);
  const [commitments, setCommitments] = useState<PlannedCommitment[]>(initial.commitments);
  const [savings, setSavings] = useState<SavingVault[]>(initial.savings);
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(initial.exchangeRates);
  const [displayCurrency, setDisplayCurrency] = useState<Currency>(() => {
    try {
      const saved = localStorage.getItem('sope_display_currency_v1');
      if (saved === 'CNY' || saved === 'USD' || saved === 'ARS') return saved;
    } catch {
      // ignore storage errors
    }
    return 'CNY';
  });

  useEffect(() => {
    try {
      localStorage.setItem('sope_display_currency_v1', displayCurrency);
    } catch {
      // ignore storage errors
    }
  }, [displayCurrency]);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [needsInitialUpload, setNeedsInitialUpload] = useState(false);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);
  const lastPulledUserRef = useRef<string | null>(null);

  // Auto-sync to localStorage
  useEffect(() => {
    try {
      const stateToPersist = {
        accounts,
        transactions,
        categories,
        debts,
        goals,
        freelanceProjects,
        commitments,
        savings,
        exchangeRates,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stateToPersist));
    } catch (e) {
      console.error('Failed to save state to localStorage', e);
    }
  }, [accounts, transactions, categories, debts, goals, freelanceProjects, commitments, savings, exchangeRates]);

  // Total liquid money available in CNY
  const totalLiquidBalanceCNY = useMemo(() => {
    return accounts.reduce((acc, account) => {
      if (!account.isLiquid) return acc;
      const cny = convertCurrency(account.balance, account.currency, 'CNY', exchangeRates);
      return acc + cny;
    }, 0);
  }, [accounts, exchangeRates]);

  // Total pending debts in CNY
  const totalDebtsCNY = useMemo(() => {
    return debts.reduce((sum, d) => {
      if (d.status === 'pagado') return sum;
      return sum + convertCurrency(d.pendingBalance, d.currency, 'CNY', exchangeRates);
    }, 0);
  }, [debts, exchangeRates]);

  // Net worth & Savings consolidated breakdown
  const netWorthBreakdown = useMemo(() => {
    return calculateNetWorthBreakdown(totalLiquidBalanceCNY, savings, totalDebtsCNY, exchangeRates);
  }, [totalLiquidBalanceCNY, savings, totalDebtsCNY, exchangeRates]);

  const totalSavingsCNY = netWorthBreakdown.savingsTotalCNY;
  const totalNetWorthCNY = netWorthBreakdown.netWorthCNY;

  // Active pending transactions (not marked as pagado)
  const pendingTransactionsCNY = useMemo(() => {
    return transactions.reduce((sum, t) => {
      if (t.status === 'pendiente' && t.type === 'gasto') {
        return sum + t.amountCNY;
      }
      return sum;
    }, 0);
  }, [transactions]);

  // Safe to Spend calculation
  const safeToSpendResult = useMemo(() => {
    return calculateSafeToSpend(totalLiquidBalanceCNY, commitments, pendingTransactionsCNY);
  }, [totalLiquidBalanceCNY, commitments, pendingTransactionsCNY]);

  // Monthly stats (current month)
  const { monthlyIncomeCNY, monthlyExpensesCNY, monthlyBalanceCNY } = useMemo(() => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    let income = 0;
    let expense = 0;

    transactions.forEach((tx) => {
      if (tx.status !== 'pagado') return;
      if (tx.date.startsWith(currentMonth)) {
        if (tx.type === 'ingreso') {
          income += tx.amountCNY;
        } else if (tx.type === 'gasto' || tx.type === 'pago_deuda') {
          expense += tx.amountCNY;
        }
      }
    });

    return {
      monthlyIncomeCNY: Math.round(income * 100) / 100,
      monthlyExpensesCNY: Math.round(expense * 100) / 100,
      monthlyBalanceCNY: Math.round((income - expense) * 100) / 100,
    };
  }, [transactions]);

  // Automated Smart Alerts
  const alerts = useMemo<FinancialAlert[]>(() => {
    const list: FinancialAlert[] = [];

    // 1. Safe to Spend Critical Alert
    if (safeToSpendResult.safeToSpend < 500) {
      list.push({
        id: 'alert-safe-critical',
        type: 'danger',
        title: 'Safe to Spend en zona crítica',
        message: `Te quedan solo ¥${safeToSpendResult.safeToSpend.toLocaleString()} de margen libre tras reservar las obligaciones fijas. Evita gastos discrecionales.`,
      });
    } else if (safeToSpendResult.percentageCommitted > 80) {
      list.push({
        id: 'alert-safe-caution',
        type: 'warning',
        title: 'Alto porcentaje comprometido',
        message: `El ${safeToSpendResult.percentageCommitted}% de tu liquidez está asignada a pagos esenciales y deudas este mes.`,
      });
    }

    // 2. Upcoming Debts
    debts.forEach((debt) => {
      if (debt.status !== 'pagado' && debt.dueDate) {
        list.push({
          id: `alert-debt-${debt.id}`,
          type: 'warning',
          title: `Vencimiento de cuota: ${debt.creditor}`,
          message: `Vence el ${debt.dueDate} por ¥${debt.pendingBalance.toLocaleString()}. Recuerda asegurar la liquidez en la cuenta de pago.`,
          date: debt.dueDate,
        });
      }
    });

    // 3. Planned commitments nearing due date
    commitments.forEach((c) => {
      if (c.status === 'Pendiente de pago' && c.dueDate) {
        list.push({
          id: `alert-comm-${c.id}`,
          type: 'info',
          title: `Compromiso pendiente: ${c.concept}`,
          message: `Importe: ¥${c.amountCNY.toLocaleString()} (Vence el ${c.dueDate}).`,
          date: c.dueDate,
        });
      }
    });

    return list;
  }, [safeToSpendResult, debts, commitments]);

  // -------------------------------------------------------------
  // SUPABASE DIRECT READ / SYNC
  // -------------------------------------------------------------

  const syncFromSupabase = useCallback(async () => {
    if (!supabase || !user?.id) {
      setSyncStatus('local');
      return;
    }

    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const snapshot = await fetchUserFinanceFromSupabase(supabase, user.id, exchangeRates);
      const hasCloudCore = snapshot.accounts.length > 0 || snapshot.transactions.length > 0;

      if (hasCloudCore) {
        if (snapshot.accounts.length > 0) setAccounts(snapshot.accounts);
        setTransactions(snapshot.transactions);
        if (snapshot.debts) setDebts(snapshot.debts);
        if (snapshot.goals) setGoals(snapshot.goals);
        if (snapshot.savings) setSavings(snapshot.savings);
        if (snapshot.commitments) setCommitments(snapshot.commitments);
        if (snapshot.freelanceProjects) setFreelanceProjects(snapshot.freelanceProjects);
        setNeedsInitialUpload(false);
        setLastSyncMessage(
          `Sincronizado con Supabase (${snapshot.transactions.length} movimientos, ${snapshot.accounts.length} cuentas).`
        );
      } else {
        setNeedsInitialUpload(true);
        setLastSyncMessage(
          'Tu cuenta de Supabase aún no tiene movimientos. Puedes subir tus datos locales sin duplicarlos.'
        );
      }

      setSyncStatus('synced');
      setLastSyncedAt(new Date().toISOString());
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'Error sincronizando con Supabase');
    }
  }, [supabase, user?.id, exchangeRates]);

  useEffect(() => {
    if (!supabase || !user?.id) {
      lastPulledUserRef.current = null;
      setSyncStatus('local');
      setNeedsInitialUpload(false);
      return;
    }
    if (lastPulledUserRef.current !== user.id) {
      lastPulledUserRef.current = user.id;
      void syncFromSupabase();
    }
  }, [supabase, user?.id, syncFromSupabase]);

  const uploadLocalToSupabase = useCallback(async () => {
    if (!session?.access_token || !user?.id) {
      return { ok: false, message: 'Inicia sesión en Supabase antes de sincronizar.' };
    }

    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const res = await uploadLocalStateToSupabaseApi(
        session.access_token,
        accounts,
        transactions
      );
      await syncFromSupabase();
      const msg = `Sincronización completada: ${res.accounts_synced} cuentas, ${res.transactions_created} movimientos nuevos y ${res.transactions_already_synced} ya existentes.`;
      setLastSyncMessage(msg);
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al subir datos locales';
      setSyncStatus('error');
      setSyncError(msg);
      return { ok: false, message: msg };
    }
  }, [session?.access_token, user?.id, accounts, transactions, syncFromSupabase]);

  const persistAccountChanges = useCallback(
    (updatedAccounts: Account[]) => {
      if (!supabase || !user?.id) return;
      for (const acc of updatedAccounts) {
        void upsertAccountInSupabase(supabase, user.id, acc).catch((err) => {
          setSyncError(err instanceof Error ? err.message : 'Error sincronizando cuenta');
        });
      }
    },
    [supabase, user?.id]
  );

  const computeAccountUpdatesForTransaction = useCallback(
    (currentAccounts: Account[], tx: Transaction, direction: 1 | -1): Account[] => {
      const changed: Account[] = [];
      currentAccounts.forEach((acc) => {
        if (tx.type === 'transferencia' && tx.targetAccountId) {
          if (acc.id === tx.accountId) {
            changed.push({ ...acc, balance: Math.round((acc.balance - tx.amount * direction) * 100) / 100 });
          } else if (acc.id === tx.targetAccountId) {
            const converted = convertCurrency(tx.amount, tx.currency, acc.currency, exchangeRates);
            changed.push({ ...acc, balance: Math.round((acc.balance + converted * direction) * 100) / 100 });
          }
        } else if (acc.id === tx.accountId) {
          const delta = tx.type === 'ingreso' ? tx.amount * direction : -tx.amount * direction;
          changed.push({ ...acc, balance: Math.round((acc.balance + delta) * 100) / 100 });
        }
      });
      return changed;
    },
    [exchangeRates]
  );

  // -------------------------------------------------------------
  // ACTIONS
  // -------------------------------------------------------------

  const applyTransactionEffects = (tx: Transaction, direction: 1 | -1) => {
    // 1. Account balances
    if (tx.type === 'transferencia' && tx.targetAccountId) {
      setAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id === tx.accountId) {
            return { ...acc, balance: Math.round((acc.balance - tx.amount * direction) * 100) / 100 };
          }
          if (acc.id === tx.targetAccountId) {
            const sourceCurrency = tx.currency;
            const targetAcc = prev.find((a) => a.id === tx.targetAccountId);
            const targetCurr = targetAcc ? targetAcc.currency : sourceCurrency;
            const converted = convertCurrency(tx.amount, sourceCurrency, targetCurr, exchangeRates);
            return { ...acc, balance: Math.round((acc.balance + converted * direction) * 100) / 100 };
          }
          return acc;
        })
      );
    } else {
      setAccounts((prev) =>
        prev.map((acc) => {
          if (acc.id !== tx.accountId) return acc;
          const delta = tx.type === 'ingreso' ? tx.amount * direction : -tx.amount * direction;
          return { ...acc, balance: Math.round((acc.balance + delta) * 100) / 100 };
        })
      );
    }

    // 2. Goal progress if aporte_objetivo
    if (tx.type === 'aporte_objetivo' && tx.relatedGoalId) {
      setGoals((prev) =>
        prev.map((g) => {
          if (g.id === tx.relatedGoalId) {
            const added = convertCurrency(tx.amount, tx.currency, g.currency, exchangeRates);
            return {
              ...g,
              accumulatedAmount: Math.max(0, Math.round((g.accumulatedAmount + added * direction) * 100) / 100),
            };
          }
          return g;
        })
      );
    }

    // 3. Debt reduction if pago_deuda
    if (tx.type === 'pago_deuda' && tx.relatedDebtId) {
      setDebts((prev) =>
        prev.map((d) => {
          if (d.id === tx.relatedDebtId) {
            const paid = convertCurrency(tx.amount, tx.currency, d.currency, exchangeRates);
            const newPending = Math.max(0, d.pendingBalance - paid * direction);
            return {
              ...d,
              pendingBalance: Math.round(newPending * 100) / 100,
              pendingBalanceCNY: convertCurrency(newPending, d.currency, 'CNY', exchangeRates),
              status: newPending <= 0 ? 'pagado' : 'pendiente',
              installmentsPaid: direction === 1 ? d.installmentsPaid + 1 : Math.max(0, d.installmentsPaid - 1),
            };
          }
          return d;
        })
      );
    }
  };

  const addTransaction = (data: Omit<Transaction, 'id' | 'exchangeRateToCNY' | 'amountCNY'>): Transaction => {
    const rate = data.currency === 'CNY' ? 1 : data.currency === 'USD' ? exchangeRates.USD_TO_CNY : exchangeRates.ARS_TO_CNY;
    const amountCNY = convertCurrency(data.amount, data.currency, 'CNY', exchangeRates);

    const newTx: Transaction = {
      ...data,
      id: `tx-${crypto.randomUUID()}`,
      exchangeRateToCNY: rate,
      amountCNY,
    };

    setTransactions((prev) =>
      [newTx, ...prev].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    );

    if (newTx.status === 'pagado') {
      applyTransactionEffects(newTx, 1);
      const changedAccs = computeAccountUpdatesForTransaction(accounts, newTx, 1);
      persistAccountChanges(changedAccs);
    }

    if (supabase && user?.id) {
      void upsertTransactionInSupabase(supabase, user.id, newTx).then(() => {
        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
      }).catch((err) => {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Error guardando movimiento en Supabase');
      });
    }

    return newTx;
  };

  const importTransactionsBatch = (
    items: Array<Omit<Transaction, 'id' | 'exchangeRateToCNY' | 'amountCNY'> & { id?: string }>
  ): { importedCount: number; skippedDuplicates: number } => {
    const existingIds = new Set<string>();
    const existingExternalIds = new Set<string>();
    const markerRegex = /\[WX:([^\]]+)\]/g;
    for (const tx of transactions) {
      existingIds.add(tx.id);
      if (tx.externalId) existingExternalIds.add(tx.externalId.trim());
      if (tx.notes) {
        let match: RegExpExecArray | null;
        while ((match = markerRegex.exec(tx.notes)) !== null) {
          if (match[1]) existingExternalIds.add(match[1].trim());
        }
        markerRegex.lastIndex = 0;
      }
    }

    const toAdd: Transaction[] = [];
    let skippedDuplicates = 0;

    for (const item of items) {
      const extId = item.externalId?.trim();
      const targetId = item.id || (extId ? `wx-${extId}` : `tx-${crypto.randomUUID()}`);
      if (existingIds.has(targetId) || (extId && existingExternalIds.has(extId))) {
        skippedDuplicates += 1;
        continue;
      }
      existingIds.add(targetId);
      if (extId) existingExternalIds.add(extId);

      const rate =
        item.currency === 'CNY'
          ? 1
          : item.currency === 'USD'
          ? exchangeRates.USD_TO_CNY
          : exchangeRates.ARS_TO_CNY;
      const amountCNY = convertCurrency(item.amount, item.currency, 'CNY', exchangeRates);
      toAdd.push({
        ...item,
        id: targetId,
        exchangeRateToCNY: rate,
        amountCNY,
      });
    }

    if (toAdd.length === 0) {
      return { importedCount: 0, skippedDuplicates };
    }

    setTransactions((prev) => mergeTransactionsUnique(toAdd, prev));

    // Apply liquid balance updates once across all imported confirmed transactions
    let workingAccounts = accounts;
    const touchedAccountIds = new Set<string>();
    for (const tx of toAdd) {
      if (tx.status !== 'pagado') continue;
      const updated = computeAccountUpdatesForTransaction(workingAccounts, tx, 1);
      if (updated.length > 0) {
        for (const u of updated) touchedAccountIds.add(u.id);
        workingAccounts = workingAccounts.map((acc) => updated.find((u) => u.id === acc.id) || acc);
      }
    }
    if (touchedAccountIds.size > 0) {
      setAccounts(workingAccounts);
      persistAccountChanges(workingAccounts.filter((a) => touchedAccountIds.has(a.id)));
    }

    if (supabase && user?.id) {
      void Promise.all(toAdd.map((tx) => upsertTransactionInSupabase(supabase, user.id, tx)))
        .then(() => {
          setLastSyncedAt(new Date().toISOString());
          setSyncStatus('synced');
        })
        .catch((err) => {
          setSyncStatus('error');
          setSyncError(
            err instanceof Error ? err.message : 'Error sincronizando CSV con Supabase'
          );
        });
    }

    return { importedCount: toAdd.length, skippedDuplicates };
  };

  const updateTransaction = (updatedTx: Transaction) => {
    const oldTx = transactions.find((t) => t.id === updatedTx.id);
    let workingAccounts = accounts;
    if (oldTx && oldTx.status === 'pagado') {
      applyTransactionEffects(oldTx, -1);
      const reverted = computeAccountUpdatesForTransaction(workingAccounts, oldTx, -1);
      workingAccounts = workingAccounts.map((a) => reverted.find((r) => r.id === a.id) || a);
    }
    const rate = updatedTx.currency === 'CNY' ? 1 : updatedTx.currency === 'USD' ? exchangeRates.USD_TO_CNY : exchangeRates.ARS_TO_CNY;
    const amountCNY = convertCurrency(updatedTx.amount, updatedTx.currency, 'CNY', exchangeRates);
    const finalized = { ...updatedTx, exchangeRateToCNY: rate, amountCNY };

    if (finalized.status === 'pagado') {
      applyTransactionEffects(finalized, 1);
      const applied = computeAccountUpdatesForTransaction(workingAccounts, finalized, 1);
      persistAccountChanges(applied);
    } else if (oldTx && oldTx.status === 'pagado') {
      persistAccountChanges(
        workingAccounts.filter((a) => accounts.some((orig) => orig.id === a.id && orig.balance !== a.balance))
      );
    }

    setTransactions((prev) =>
      prev
        .map((t) => (t.id === finalized.id ? finalized : t))
        .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    );

    if (supabase && user?.id) {
      void upsertTransactionInSupabase(supabase, user.id, finalized).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Error actualizando movimiento en Supabase');
      });
    }
  };

  const deleteTransaction = (id: string) => {
    const tx = transactions.find((t) => t.id === id);
    if (tx && tx.status === 'pagado') {
      applyTransactionEffects(tx, -1);
      const reverted = computeAccountUpdatesForTransaction(accounts, tx, -1);
      persistAccountChanges(reverted);
    }
    setTransactions((prev) => prev.filter((t) => t.id !== id));

    if (supabase && user?.id) {
      void deleteTransactionInSupabase(supabase, user.id, id).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Error eliminando movimiento en Supabase');
      });
    }
  };

  const addAccount = (data: Omit<Account, 'id'>) => {
    const prefix = user?.id ? `acc-${user.id.slice(0, 8)}-${Date.now()}` : `acc-${Date.now()}`;
    const newAcc: Account = { ...data, id: prefix };
    setAccounts((prev) => [...prev, newAcc]);
    if (supabase && user?.id) {
      void upsertAccountInSupabase(supabase, user.id, newAcc).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Error guardando cuenta en Supabase');
      });
    }
  };

  const updateAccount = (acc: Account) => {
    setAccounts((prev) => prev.map((a) => (a.id === acc.id ? acc : a)));
    if (supabase && user?.id) {
      void upsertAccountInSupabase(supabase, user.id, acc).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Error actualizando cuenta en Supabase');
      });
    }
  };

  const deleteAccount = (id: string) => {
    setAccounts((prev) => prev.filter((a) => a.id !== id));
    if (supabase && user?.id) {
      void deleteAccountInSupabase(supabase, user.id, id).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Error eliminando cuenta en Supabase');
      });
    }
  };

  const submitGeminiCommand = useCallback(
    async (message: string): Promise<GeminiCommandOutcome> => {
      const trimmed = message.trim();
      if (!trimmed) {
        return {
          ok: false,
          reply: 'Escribe un movimiento para que Gemini lo anote.',
          recordedTransactions: [],
          error: 'Mensaje vacío',
        };
      }

      const requestId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `gem-${Date.now()}`;

      try {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
        };
        if (session?.access_token) {
          headers.Authorization = `Bearer ${session.access_token}`;
        }

        const response = await fetch('/api/gemini/command', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            message: trimmed,
            todayDate: new Date().toISOString().slice(0, 10),
            requestId,
            accounts: accounts.map((a) => ({
              id: a.id,
              name: a.name,
              currency: a.currency,
              type: a.type,
            })),
            categories: categories.map((c) => ({
              group: c.group,
              name: c.name,
              subcategories: c.subcategories,
            })),
            debts: debts.map((d) => ({
              id: d.id,
              name: d.creditor,
              currency: d.currency,
            })),
            goals: goals.map((g) => ({
              id: g.id,
              name: g.name,
              currency: g.currency,
            })),
          }),
        });

        const data = (await response.json().catch(() => ({}))) as {
          ok?: boolean;
          mode?: 'supabase' | 'local';
          reply?: string;
          error?: string;
          createdTransactions?: DbTransactionRow[];
          parsedMovements?: Array<{
            kind: TransactionType;
            input: {
              description: string;
              amount: number;
              currency?: Currency;
              category_group?: string;
              category_name?: string;
              account_id?: string;
              target_account_id?: string;
              related_debt_id?: string;
              related_goal_id?: string;
              date?: string;
              status?: TransactionStatus;
              notes?: string;
            };
          }>;
        };

        if (!response.ok || !data.ok) {
          const errMsg = data.error || `Error ${response.status} al procesar con Gemini`;
          return {
            ok: false,
            reply: errMsg,
            recordedTransactions: [],
            error: errMsg,
          };
        }

        if (
          data.mode === 'supabase' &&
          Array.isArray(data.createdTransactions) &&
          data.createdTransactions.length > 0
        ) {
          const mapped = data.createdTransactions.map((row) =>
            mapDbTransactionToApp(row, exchangeRates)
          );
          setTransactions((prev) => mergeTransactionsUnique(mapped, prev));
          for (const tx of mapped) {
            if (tx.status === 'pagado') {
              applyTransactionEffects(tx, 1);
              const changed = computeAccountUpdatesForTransaction(accounts, tx, 1);
              persistAccountChanges(changed);
            }
          }
          setLastSyncedAt(new Date().toISOString());
          setSyncStatus('synced');
          return {
            ok: true,
            reply: data.reply || 'Movimiento anotado en Supabase.',
            recordedTransactions: mapped,
          };
        }

        const recorded: Transaction[] = [];
        for (const item of data.parsedMovements || []) {
          const fallbackAccountId =
            item.input.account_id ||
            accounts.find((a) => a.currency === (item.input.currency || 'CNY'))?.id ||
            accounts[0]?.id ||
            'acc-alipay';

          const tx = addTransaction({
            description: item.input.description,
            amount: item.input.amount,
            currency: item.input.currency || 'CNY',
            categoryGroup: item.input.category_group || 'PERSONAL',
            categoryName: item.input.category_name || 'Otros',
            date: item.input.date || new Date().toISOString().slice(0, 10),
            accountId: fallbackAccountId,
            targetAccountId: item.input.target_account_id,
            relatedDebtId: item.input.related_debt_id,
            relatedGoalId: item.input.related_goal_id,
            type: item.kind,
            status: item.input.status || 'pagado',
            notes: item.input.notes,
          });
          recorded.push(tx);
        }

        return {
          ok: true,
          reply:
            data.reply ||
            (recorded.length > 0
              ? 'Movimiento anotado correctamente.'
              : 'No se encontró un movimiento para anotar.'),
          recordedTransactions: recorded,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'No se pudo conectar con Gemini';
        return {
          ok: false,
          reply: msg,
          recordedTransactions: [],
          error: msg,
        };
      }
    },
    [session?.access_token, accounts, categories, debts, goals, exchangeRates, computeAccountUpdatesForTransaction, persistAccountChanges]
  );

  const transferBetweenAccounts = (fromId: string, toId: string, amount: number, notes?: string) => {
    const fromAcc = accounts.find((a) => a.id === fromId);
    const toAcc = accounts.find((a) => a.id === toId);
    if (!fromAcc || !toAcc || amount <= 0) return;

    addTransaction({
      description: `Transferencia: ${fromAcc.name} → ${toAcc.name}`,
      amount,
      currency: fromAcc.currency,
      categoryGroup: 'PERSONAL',
      categoryName: 'Transferencia interna',
      date: new Date().toISOString().slice(0, 10),
      accountId: fromId,
      targetAccountId: toId,
      type: 'transferencia',
      status: 'pagado',
      notes: notes || 'Transferencia entre cuentas propias',
    });
  };

  const addSavingVault = (data: Omit<SavingVault, 'id' | 'updatedAt'>) => {
    const newVault: SavingVault = {
      ...data,
      id: `sav-${Date.now()}`,
      updatedAt: new Date().toISOString().slice(0, 10),
    };
    setSavings((prev) => [...prev, newVault]);
  };

  const updateSavingVault = (vault: SavingVault) => {
    setSavings((prev) =>
      prev.map((s) =>
        s.id === vault.id ? { ...vault, updatedAt: new Date().toISOString().slice(0, 10) } : s
      )
    );
  };

  const deleteSavingVault = (id: string) => {
    setSavings((prev) => prev.filter((s) => s.id !== id));
  };

  const depositToSaving = (
    vaultId: string,
    sourceAccountId: string | 'external',
    amount: number,
    notes?: string
  ) => {
    const vault = savings.find((s) => s.id === vaultId);
    if (!vault || amount <= 0) return;

    const today = new Date().toISOString().slice(0, 10);

    if (sourceAccountId === 'external') {
      // External saving deposit (does not deduct from liquid accounts, increases net worth)
      setSavings((prev) =>
        prev.map((s) =>
          s.id === vaultId
            ? { ...s, balance: Math.round((s.balance + amount) * 100) / 100, updatedAt: today }
            : s
        )
      );
      return;
    }

    const sourceAcc = accounts.find((a) => a.id === sourceAccountId);
    if (!sourceAcc) return;

    // Amount is entered in vault currency; convert to source account currency for debit
    const debitInSourceCurrency = convertCurrency(amount, vault.currency, sourceAcc.currency, exchangeRates);

    setAccounts((prev) =>
      prev.map((a) =>
        a.id === sourceAccountId
          ? { ...a, balance: Math.round((a.balance - debitInSourceCurrency) * 100) / 100 }
          : a
      )
    );

    setSavings((prev) =>
      prev.map((s) =>
        s.id === vaultId
          ? { ...s, balance: Math.round((s.balance + amount) * 100) / 100, updatedAt: today }
          : s
      )
    );

    // Log internal transfer in transaction history without affecting income/expense totals
    const rate =
      vault.currency === 'CNY'
        ? 1
        : vault.currency === 'USD'
        ? exchangeRates.USD_TO_CNY
        : exchangeRates.ARS_TO_CNY;
    const amountCNY = convertCurrency(amount, vault.currency, 'CNY', exchangeRates);

    const logTx: Transaction = {
      id: `tx-${Date.now()}`,
      description: `Ahorro: ${sourceAcc.name} → ${vault.name}`,
      amount,
      currency: vault.currency,
      categoryGroup: 'PERSONAL',
      categoryName: 'Reserva de Ahorro',
      date: today,
      accountId: sourceAccountId,
      type: 'transferencia',
      status: 'pagado',
      notes: notes || `Transferencia a reserva de ahorro (${vault.location})`,
      exchangeRateToCNY: rate,
      amountCNY,
    };
    setTransactions((prev) =>
      [logTx, ...prev].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    );

    if (supabase && user?.id) {
      const updatedSource: Account = {
        ...sourceAcc,
        balance: Math.round((sourceAcc.balance - debitInSourceCurrency) * 100) / 100,
      };
      persistAccountChanges([updatedSource]);
      void upsertTransactionInSupabase(supabase, user.id, logTx).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Error guardando transferencia en Supabase');
      });
    }
  };

  const withdrawFromSaving = (
    vaultId: string,
    targetAccountId: string,
    amount: number,
    notes?: string
  ) => {
    const vault = savings.find((s) => s.id === vaultId);
    const targetAcc = accounts.find((a) => a.id === targetAccountId);
    if (!vault || !targetAcc || amount <= 0 || amount > vault.balance) return;

    const today = new Date().toISOString().slice(0, 10);
    const creditInTargetCurrency = convertCurrency(amount, vault.currency, targetAcc.currency, exchangeRates);

    setSavings((prev) =>
      prev.map((s) =>
        s.id === vaultId
          ? { ...s, balance: Math.max(0, Math.round((s.balance - amount) * 100) / 100), updatedAt: today }
          : s
      )
    );

    setAccounts((prev) =>
      prev.map((a) =>
        a.id === targetAccountId
          ? { ...a, balance: Math.round((a.balance + creditInTargetCurrency) * 100) / 100 }
          : a
      )
    );

    const rate =
      vault.currency === 'CNY'
        ? 1
        : vault.currency === 'USD'
        ? exchangeRates.USD_TO_CNY
        : exchangeRates.ARS_TO_CNY;
    const amountCNY = convertCurrency(amount, vault.currency, 'CNY', exchangeRates);

    const logTx: Transaction = {
      id: `tx-${Date.now()}`,
      description: `Retiro ahorro: ${vault.name} → ${targetAcc.name}`,
      amount,
      currency: vault.currency,
      categoryGroup: 'PERSONAL',
      categoryName: 'Retiro de Ahorro',
      date: today,
      accountId: targetAccountId,
      type: 'transferencia',
      status: 'pagado',
      notes: notes || `Retiro desde ${vault.location} hacia liquidez`,
      exchangeRateToCNY: rate,
      amountCNY,
    };
    setTransactions((prev) =>
      [logTx, ...prev].sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    );

    if (supabase && user?.id) {
      const updatedTarget: Account = {
        ...targetAcc,
        balance: Math.round((targetAcc.balance + creditInTargetCurrency) * 100) / 100,
      };
      persistAccountChanges([updatedTarget]);
      void upsertTransactionInSupabase(supabase, user.id, logTx).catch((err) => {
        setSyncError(err instanceof Error ? err.message : 'Error guardando retiro en Supabase');
      });
    }
  };

  const updateBudget = (categoryId: string, monthlyBudgetCNY: number) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === categoryId ? { ...c, monthlyBudgetCNY } : c))
    );
  };

  const addDebt = (data: Omit<Debt, 'id' | 'exchangeRateToCNY' | 'pendingBalanceCNY'>) => {
    const rate = data.currency === 'CNY' ? 1 : data.currency === 'USD' ? exchangeRates.USD_TO_CNY : exchangeRates.ARS_TO_CNY;
    const pendingBalanceCNY = convertCurrency(data.pendingBalance, data.currency, 'CNY', exchangeRates);
    const newDebt: Debt = {
      ...data,
      id: `debt-${Date.now()}`,
      exchangeRateToCNY: rate,
      pendingBalanceCNY,
    };
    setDebts((prev) => [...prev, newDebt]);
  };

  const updateDebt = (updatedDebt: Debt) => {
    const rate =
      updatedDebt.currency === 'CNY'
        ? 1
        : updatedDebt.currency === 'USD'
        ? exchangeRates.USD_TO_CNY
        : exchangeRates.ARS_TO_CNY;
    const safeTotal = Math.max(0, Math.round((Number(updatedDebt.totalAmount) || 0) * 100) / 100);
    const safePending =
      updatedDebt.status === 'pagado'
        ? 0
        : Math.max(0, Math.round((Number(updatedDebt.pendingBalance) || 0) * 100) / 100);
    const safeInstTotal = Math.max(1, Math.round(Number(updatedDebt.installmentsTotal) || 1));
    const safeInstPaid = Math.min(
      safeInstTotal,
      Math.max(0, Math.round(Number(updatedDebt.installmentsPaid) || 0))
    );
    const finalized: Debt = {
      ...updatedDebt,
      totalAmount: safeTotal,
      pendingBalance: safePending,
      installmentsTotal: safeInstTotal,
      installmentsPaid: safeInstPaid,
      installmentAmount: Math.round((safeTotal / safeInstTotal) * 100) / 100,
      status: safePending <= 0 ? 'pagado' : 'pendiente',
      exchangeRateToCNY: rate,
      pendingBalanceCNY: convertCurrency(safePending, updatedDebt.currency, 'CNY', exchangeRates),
    };
    setDebts((prev) => prev.map((d) => (d.id === finalized.id ? finalized : d)));
  };

  const deleteDebt = (id: string) => {
    setDebts((prev) => prev.filter((d) => d.id !== id));
  };

  const payDebtInstallment = (debtId: string, accountId: string, amount: number) => {
    const debt = debts.find((d) => d.id === debtId);
    if (!debt || amount <= 0) return;

    addTransaction({
      description: `Pago cuota deuda: ${debt.creditor}`,
      amount,
      currency: debt.currency,
      categoryGroup: 'EDUCACIÓN',
      categoryName: 'Universidad',
      date: new Date().toISOString().slice(0, 10),
      accountId,
      type: 'pago_deuda',
      status: 'pagado',
      relatedDebtId: debtId,
      notes: `Pago registrado para ${debt.creditor}`,
    });

    // Update corresponding planned commitment accurately (full vs partial payment)
    const paidCNY = convertCurrency(amount, debt.currency, 'CNY', exchangeRates);
    const remainingAfterPayment = Math.max(0, debt.pendingBalance - amount);

    if (debt.creditor.toLowerCase().includes('ude')) {
      setCommitments((prev) =>
        prev.map((c) => {
          if (!c.concept.toLowerCase().includes('ude')) return c;
          if (remainingAfterPayment <= 0) {
            return { ...c, status: 'Pagado' };
          }
          return {
            ...c,
            amountCNY: Math.max(0, Math.round((c.amountCNY - paidCNY) * 100) / 100),
          };
        })
      );
    }
  };

  const addGoal = (data: Omit<Goal, 'id'>) => {
    const newGoal: Goal = { ...data, id: `goal-${Date.now()}` };
    setGoals((prev) => [...prev, newGoal]);
  };

  const contributeToGoal = (goalId: string, accountId: string, amount: number, currency: Currency) => {
    const goal = goals.find((g) => g.id === goalId);
    if (!goal || amount <= 0) return;

    addTransaction({
      description: `Aporte a objetivo: ${goal.name}`,
      amount,
      currency,
      categoryGroup: 'PERSONAL',
      categoryName: 'Ahorro / Objetivos',
      date: new Date().toISOString().slice(0, 10),
      accountId,
      type: 'aporte_objetivo',
      status: 'pagado',
      relatedGoalId: goalId,
      notes: `Aporte para ${goal.name}`,
    });
  };

  const addFreelanceProject = (data: Omit<FreelanceProject, 'id' | 'exchangeRateToCNY'>) => {
    const rate = data.currency === 'CNY' ? 1 : data.currency === 'USD' ? exchangeRates.USD_TO_CNY : exchangeRates.ARS_TO_CNY;
    const newProj: FreelanceProject = {
      ...data,
      id: `proj-${Date.now()}`,
      exchangeRateToCNY: rate,
    };
    setFreelanceProjects((prev) => [newProj, ...prev]);
  };

  const updateFreelanceProject = (project: FreelanceProject) => {
    setFreelanceProjects((prev) => prev.map((p) => (p.id === project.id ? project : p)));
  };

  const collectFreelanceProject = (projectId: string, targetAccountId: string) => {
    const proj = freelanceProjects.find((p) => p.id === projectId);
    if (!proj || proj.status === 'cobrado') return;

    // 1. Mark as cobrado
    setFreelanceProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, status: 'cobrado' } : p))
    );

    // 2. Register as liquid income transaction into the selected account!
    addTransaction({
      description: `Cobro Proyecto: ${proj.client}`,
      amount: proj.agreedAmount,
      currency: proj.currency,
      categoryGroup: 'TRABAJO',
      categoryName: proj.service,
      date: new Date().toISOString().slice(0, 10),
      accountId: targetAccountId,
      type: 'ingreso',
      status: 'pagado',
      relatedProjectId: projectId,
      notes: `Cobro efectivo del proyecto ${proj.client}`,
    });
  };

  const toggleCommitmentStatus = (id: string, newStatus: 'Pendiente de pago' | 'Previsto' | 'Pagado') => {
    setCommitments((prev) =>
      prev.map((c) => (c.id === id ? { ...c, status: newStatus } : c))
    );
  };

  const addCommitment = (data: Omit<PlannedCommitment, 'id'>) => {
    const newC: PlannedCommitment = { ...data, id: `c-${Date.now()}` };
    setCommitments((prev) => [...prev, newC]);
  };

  const deleteCommitment = (id: string) => {
    setCommitments((prev) => prev.filter((c) => c.id !== id));
  };

  const updateExchangeRates = (newRates: Partial<ExchangeRates>) => {
    setExchangeRates((prev) => {
      const updated = { ...prev, ...newRates };
      if (newRates.CNY_TO_ARS) {
        updated.ARS_TO_CNY = 1 / newRates.CNY_TO_ARS;
      }
      return updated;
    });
  };

  const resetToDefaults = () => {
    setAccounts(INITIAL_ACCOUNTS);
    setTransactions(INITIAL_TRANSACTIONS);
    setCategories(INITIAL_BUDGET_CATEGORIES);
    setDebts(INITIAL_DEBTS);
    setGoals(INITIAL_GOALS);
    setFreelanceProjects(INITIAL_FREELANCE_PROJECTS);
    setCommitments(INITIAL_COMMITMENTS);
    setSavings(INITIAL_SAVINGS);
    setExchangeRates(INITIAL_EXCHANGE_RATES);
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  };

  const exportDataJSON = () => {
    const data = {
      accounts,
      transactions,
      categories,
      debts,
      goals,
      freelanceProjects,
      commitments,
      savings,
      exchangeRates,
      exportedAt: new Date().toISOString(),
    };
    return JSON.stringify(data, null, 2);
  };

  const importDataJSON = (jsonString: string): boolean => {
    try {
      const parsed = JSON.parse(jsonString);
      if (parsed.accounts && parsed.transactions && parsed.categories) {
        setAccounts(parsed.accounts);
        setTransactions(parsed.transactions);
        setCategories(parsed.categories);
        if (parsed.debts) setDebts(parsed.debts);
        if (parsed.goals) setGoals(parsed.goals);
        if (parsed.freelanceProjects) setFreelanceProjects(parsed.freelanceProjects);
        if (parsed.commitments) setCommitments(parsed.commitments);
        if (parsed.savings) setSavings(parsed.savings);
        if (parsed.exchangeRates) setExchangeRates(parsed.exchangeRates);
        return true;
      }
      return false;
    } catch (e) {
      console.error('Failed to import JSON', e);
      return false;
    }
  };

  return (
    <FinanceContext.Provider
      value={{
        accounts,
        transactions,
        categories,
        debts,
        goals,
        freelanceProjects,
        commitments,
        savings,
        exchangeRates,
        displayCurrency,
        setDisplayCurrency,
        totalLiquidBalanceCNY,
        totalSavingsCNY,
        totalDebtsCNY,
        totalNetWorthCNY,
        netWorthBreakdown,
        safeToSpendResult,
        monthlyIncomeCNY,
        monthlyExpensesCNY,
        monthlyBalanceCNY,
        alerts,
        syncStatus,
        lastSyncedAt,
        syncError,
        needsInitialUpload,
        lastSyncMessage,
        syncFromSupabase,
        uploadLocalToSupabase,
        submitGeminiCommand,
        addTransaction,
        importTransactionsBatch,
        updateTransaction,
        deleteTransaction,
        addAccount,
        updateAccount,
        deleteAccount,
        transferBetweenAccounts,
        addSavingVault,
        updateSavingVault,
        deleteSavingVault,
        depositToSaving,
        withdrawFromSaving,
        updateBudget,
        addDebt,
        updateDebt,
        deleteDebt,
        payDebtInstallment,
        addGoal,
        contributeToGoal,
        addFreelanceProject,
        updateFreelanceProject,
        collectFreelanceProject,
        toggleCommitmentStatus,
        addCommitment,
        deleteCommitment,
        updateExchangeRates,
        resetToDefaults,
        exportDataJSON,
        importDataJSON,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
};

export const useFinance = () => {
  const context = useContext(FinanceContext);
  if (!context) {
    throw new Error('useFinance must be used within a FinanceProvider');
  }
  return context;
};
