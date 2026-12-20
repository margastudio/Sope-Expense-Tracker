import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  Account,
  AccountType,
  Currency,
  Debt,
  ExchangeRates,
  FreelanceProject,
  Goal,
  PlannedCommitment,
  SavingVault,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import { convertCurrency } from '../utils/finance';

export interface DbAccountRow {
  id: string;
  user_id?: string | null;
  name: string;
  type: string;
  currency: string;
  balance: number | string;
  is_liquid: boolean;
  institution?: string | null;
  created_at?: string;
}

export interface DbTransactionRow {
  id: string;
  user_id?: string | null;
  description: string;
  amount: number | string;
  currency: string;
  category_group: string;
  category_name: string;
  date: string;
  account_id: string;
  target_account_id?: string | null;
  type: string;
  status: string;
  notes?: string | null;
  exchange_rate_to_cny?: number | string | null;
  amount_cny?: number | string | null;
  related_goal_id?: string | null;
  related_debt_id?: string | null;
  related_project_id?: string | null;
  source?: string | null;
  idempotency_key?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface SupabaseFinanceSnapshot {
  accounts: Account[];
  transactions: Transaction[];
  debts: Debt[] | null;
  goals: Goal[] | null;
  savings: SavingVault[] | null;
  commitments: PlannedCommitment[] | null;
  freelanceProjects: FreelanceProject[] | null;
}

export interface LocalSyncApiResponse {
  ok: boolean;
  accounts_synced: number;
  transactions_created: number;
  transactions_already_synced: number;
  error?: string;
}

const VALID_CURRENCIES: readonly Currency[] = ['CNY', 'USD', 'ARS'];
const VALID_ACCOUNT_TYPES: readonly AccountType[] = ['digital_wallet', 'bank', 'cash', 'savings'];
const VALID_TX_TYPES: readonly TransactionType[] = [
  'gasto',
  'ingreso',
  'transferencia',
  'pago_deuda',
  'aporte_objetivo',
];

function safeCurrency(value: string | undefined | null): Currency {
  const upper = (value || 'CNY').toUpperCase() as Currency;
  return VALID_CURRENCIES.includes(upper) ? upper : 'CNY';
}

function safeAccountType(value: string | undefined | null): AccountType {
  const lower = (value || 'bank') as AccountType;
  return VALID_ACCOUNT_TYPES.includes(lower) ? lower : 'bank';
}

function safeTransactionType(value: string | undefined | null): TransactionType {
  const lower = (value || 'gasto') as TransactionType;
  return VALID_TX_TYPES.includes(lower) ? lower : 'gasto';
}

function safeTransactionStatus(value: string | undefined | null): TransactionStatus {
  return value === 'pendiente' ? 'pendiente' : 'pagado';
}

export function scopeUserRecordId(userId: string, rawId: string): string {
  const prefix = userId.slice(0, 8);
  if (rawId.startsWith(`acc-${prefix}-`) || rawId.startsWith(`${prefix}-`)) {
    return rawId;
  }
  const clean = rawId.replace(/[^a-zA-Z0-9_-]/g, '');
  if (rawId.startsWith('acc-')) {
    return `acc-${prefix}-${clean}`;
  }
  return `${prefix}-${clean}`;
}

export function mapDbAccountToApp(row: DbAccountRow): Account {
  return {
    id: row.id,
    name: row.name,
    type: safeAccountType(row.type),
    currency: safeCurrency(row.currency),
    balance: Number(row.balance) || 0,
    isLiquid: row.is_liquid !== false,
    institution: row.institution ?? undefined,
  };
}

export function mapAppAccountToDb(userId: string, account: Account): DbAccountRow {
  return {
    id: account.id,
    user_id: userId,
    name: account.name,
    type: account.type,
    currency: account.currency,
    balance: Number(account.balance) || 0,
    is_liquid: account.isLiquid,
    institution: account.institution || null,
  };
}

export function mapDbTransactionToApp(
  row: DbTransactionRow,
  rates: ExchangeRates
): Transaction {
  const currency = safeCurrency(row.currency);
  const amount = Number(row.amount) || 0;
  const fallbackRate =
    currency === 'CNY' ? 1 : currency === 'USD' ? rates.USD_TO_CNY : rates.ARS_TO_CNY;
  const rate =
    row.exchange_rate_to_cny !== null &&
    row.exchange_rate_to_cny !== undefined &&
    Number(row.exchange_rate_to_cny) > 0
      ? Number(row.exchange_rate_to_cny)
      : fallbackRate;
  const amountCNY =
    row.amount_cny !== null && row.amount_cny !== undefined && Number.isFinite(Number(row.amount_cny))
      ? Number(row.amount_cny)
      : convertCurrency(amount, currency, 'CNY', rates);

  const markerMatch = row.notes ? /\[WX:([^\]]+)\]/.exec(row.notes) : null;
  const externalId =
    row.idempotency_key?.startsWith('wx:')
      ? row.idempotency_key.slice(3)
      : markerMatch?.[1] || undefined;

  return {
    id: row.id,
    description: row.description,
    amount,
    currency,
    categoryGroup: row.category_group || 'PERSONAL',
    categoryName: row.category_name || 'Otros',
    date: row.date,
    accountId: row.account_id,
    targetAccountId: row.target_account_id ?? undefined,
    type: safeTransactionType(row.type),
    status: safeTransactionStatus(row.status),
    notes: row.notes ?? undefined,
    exchangeRateToCNY: rate,
    amountCNY,
    relatedGoalId: row.related_goal_id ?? undefined,
    relatedDebtId: row.related_debt_id ?? undefined,
    relatedProjectId: row.related_project_id ?? undefined,
    externalId,
    source: row.source === 'wechat_csv' ? 'wechat_csv' : row.source === 'gemini' ? 'gemini' : 'manual',
  };
}

export function mapAppTransactionToDb(
  userId: string,
  tx: Transaction,
  source = 'app_web'
): DbTransactionRow {
  const effectiveSource = tx.source === 'wechat_csv' ? 'wechat_csv' : source;
  const idempotencyKey =
    tx.externalId && tx.source === 'wechat_csv'
      ? `wx:${tx.externalId}`
      : `web:${tx.id}`;

  return {
    id: tx.id,
    user_id: userId,
    description: tx.description,
    amount: tx.amount,
    currency: tx.currency,
    category_group: tx.categoryGroup,
    category_name: tx.categoryName,
    date: tx.date,
    account_id: tx.accountId,
    target_account_id: tx.targetAccountId || null,
    type: tx.type,
    status: tx.status,
    notes: tx.notes || null,
    exchange_rate_to_cny: tx.exchangeRateToCNY,
    amount_cny: tx.amountCNY,
    related_goal_id: tx.relatedGoalId || null,
    related_debt_id: tx.relatedDebtId || null,
    related_project_id: tx.relatedProjectId || null,
    source: effectiveSource,
    idempotency_key: idempotencyKey,
  };
}

export function mergeTransactionsUnique(
  incoming: Transaction[],
  existing: Transaction[]
): Transaction[] {
  const byId = new Map<string, Transaction>();
  for (const tx of incoming) {
    byId.set(tx.id, tx);
  }
  for (const tx of existing) {
    if (!byId.has(tx.id)) {
      byId.set(tx.id, tx);
    }
  }
  return Array.from(byId.values()).sort((a, b) => b.date.localeCompare(a.date));
}

function isOptionalTableUnavailable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    error.code === '42501' ||
    Boolean(error.message?.includes('does not exist'))
  );
}

export async function fetchUserFinanceFromSupabase(
  supabase: SupabaseClient,
  userId: string,
  rates: ExchangeRates
): Promise<SupabaseFinanceSnapshot> {
  const [accountsRes, transactionsRes] = await Promise.all([
    supabase
      .from('accounts')
      .select('id, user_id, name, type, currency, balance, is_liquid, institution, created_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: true }),
    supabase
      .from('transactions')
      .select(
        'id, user_id, description, amount, currency, category_group, category_name, date, account_id, target_account_id, type, status, notes, exchange_rate_to_cny, amount_cny, related_goal_id, related_debt_id, related_project_id, source, created_at'
      )
      .eq('user_id', userId)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(500),
  ]);

  if (accountsRes.error) {
    throw new Error(`Error leyendo cuentas desde Supabase: ${accountsRes.error.message}`);
  }
  if (transactionsRes.error) {
    throw new Error(`Error leyendo movimientos desde Supabase: ${transactionsRes.error.message}`);
  }

  const accounts = ((accountsRes.data || []) as DbAccountRow[]).map(mapDbAccountToApp);
  const transactions = ((transactionsRes.data || []) as DbTransactionRow[]).map((row) =>
    mapDbTransactionToApp(row, rates)
  );

  const [debtsRes, goalsRes, savingsRes, commitmentsRes, projectsRes] = await Promise.all([
    supabase.from('debts').select('*').eq('user_id', userId),
    supabase.from('goals').select('*').eq('user_id', userId),
    supabase.from('savings_vaults').select('*').eq('user_id', userId),
    supabase.from('planned_commitments').select('*').eq('user_id', userId),
    supabase.from('freelance_projects').select('*').eq('user_id', userId),
  ]);

  const debts: Debt[] | null =
    !debtsRes.error && Array.isArray(debtsRes.data) && debtsRes.data.length > 0
      ? debtsRes.data.map((d: Record<string, unknown>) => {
          const currency = safeCurrency(String(d.currency || 'CNY'));
          const pendingBalance = Number(d.pending_balance) || 0;
          const rate =
            currency === 'CNY' ? 1 : currency === 'USD' ? rates.USD_TO_CNY : rates.ARS_TO_CNY;
          return {
            id: String(d.id),
            creditor: String(d.creditor || ''),
            totalAmount: Number(d.total_amount) || 0,
            currency,
            dueDate: String(d.due_date || ''),
            installmentsTotal: Number(d.installments_total) || 1,
            installmentsPaid: Number(d.installments_paid) || 0,
            installmentAmount: Number(d.installment_amount) || 0,
            pendingBalance,
            status: (d.status as Debt['status']) || 'pendiente',
            notes: d.notes ? String(d.notes) : undefined,
            exchangeRateToCNY: rate,
            pendingBalanceCNY: convertCurrency(pendingBalance, currency, 'CNY', rates),
          };
        })
      : isOptionalTableUnavailable(debtsRes.error)
      ? null
      : null;

  const goals: Goal[] | null =
    !goalsRes.error && Array.isArray(goalsRes.data) && goalsRes.data.length > 0
      ? goalsRes.data.map((g: Record<string, unknown>) => ({
          id: String(g.id),
          name: String(g.name || ''),
          targetAmount: Number(g.target_amount) || 0,
          accumulatedAmount: Number(g.accumulated_amount) || 0,
          currency: safeCurrency(String(g.currency || 'CNY')),
          estimatedDate: String(g.estimated_date || ''),
          priority: (g.priority as Goal['priority']) || 'media',
          notes: g.notes ? String(g.notes) : undefined,
        }))
      : null;

  const savings: SavingVault[] | null =
    !savingsRes.error && Array.isArray(savingsRes.data) && savingsRes.data.length > 0
      ? savingsRes.data.map((s: Record<string, unknown>) => ({
          id: String(s.id),
          name: String(s.name || ''),
          category: (s.category as SavingVault['category']) || 'general',
          currency: safeCurrency(String(s.currency || 'CNY')),
          balance: Number(s.balance) || 0,
          targetAmount: s.target_amount !== null && s.target_amount !== undefined ? Number(s.target_amount) : undefined,
          annualYieldRate:
            s.annual_yield_rate !== null && s.annual_yield_rate !== undefined
              ? Number(s.annual_yield_rate)
              : undefined,
          location: String(s.location || ''),
          notes: s.notes ? String(s.notes) : undefined,
          updatedAt: String(s.updated_at || new Date().toISOString().slice(0, 10)),
        }))
      : null;

  const commitments: PlannedCommitment[] | null =
    !commitmentsRes.error &&
    Array.isArray(commitmentsRes.data) &&
    commitmentsRes.data.length > 0
      ? commitmentsRes.data.map((c: Record<string, unknown>) => ({
          id: String(c.id),
          concept: String(c.concept || ''),
          amountCNY: Number(c.amount_cny) || 0,
          status: (c.status as PlannedCommitment['status']) || 'Previsto',
          categoryGroup: String(c.category_group || 'PERSONAL'),
          dueDate: c.due_date ? String(c.due_date) : undefined,
          canPostpone: Boolean(c.can_postpone),
        }))
      : null;

  const freelanceProjects: FreelanceProject[] | null =
    !projectsRes.error && Array.isArray(projectsRes.data) && projectsRes.data.length > 0
      ? projectsRes.data.map((p: Record<string, unknown>) => {
          const currency = safeCurrency(String(p.currency || 'CNY'));
          const rate =
            currency === 'CNY' ? 1 : currency === 'USD' ? rates.USD_TO_CNY : rates.ARS_TO_CNY;
          return {
            id: String(p.id),
            client: String(p.client || ''),
            service: (p.service as FreelanceProject['service']) || 'Otros trabajos freelance',
            agreedAmount: Number(p.agreed_amount) || 0,
            currency,
            deliveryDate: String(p.delivery_date || ''),
            paymentDate: String(p.payment_date || ''),
            status: (p.status as FreelanceProject['status']) || 'potencial',
            associatedExpenses: Number(p.associated_expenses) || 0,
            notes: p.notes ? String(p.notes) : undefined,
            exchangeRateToCNY: rate,
          };
        })
      : null;

  return {
    accounts,
    transactions,
    debts,
    goals,
    savings,
    commitments,
    freelanceProjects,
  };
}

export async function uploadLocalStateToSupabaseApi(
  accessToken: string,
  accounts: Account[],
  transactions: Transaction[]
): Promise<LocalSyncApiResponse> {
  const response = await fetch('/api/sync/local', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({ accounts, transactions }),
  });
  const data = (await response.json().catch(() => ({}))) as LocalSyncApiResponse;
  if (!response.ok || !data.ok) {
    throw new Error(data.error || `Error sincronizando (${response.status})`);
  }
  return data;
}

export async function upsertAccountInSupabase(
  supabase: SupabaseClient,
  userId: string,
  account: Account
): Promise<void> {
  const row = mapAppAccountToDb(userId, account);
  const { error } = await supabase.from('accounts').upsert(row, { onConflict: 'id' });
  if (error) {
    throw new Error(`Error guardando cuenta en Supabase: ${error.message}`);
  }
}

export async function deleteAccountInSupabase(
  supabase: SupabaseClient,
  userId: string,
  accountId: string
): Promise<void> {
  const { error } = await supabase
    .from('accounts')
    .delete()
    .eq('user_id', userId)
    .eq('id', accountId);
  if (error) {
    throw new Error(`Error eliminando cuenta en Supabase: ${error.message}`);
  }
}

export async function upsertTransactionInSupabase(
  supabase: SupabaseClient,
  userId: string,
  tx: Transaction
): Promise<void> {
  const row = mapAppTransactionToDb(userId, tx);
  const { error } = await supabase.from('transactions').upsert(row, { onConflict: 'id' });
  if (error) {
    throw new Error(`Error guardando movimiento en Supabase: ${error.message}`);
  }
}

export async function deleteTransactionInSupabase(
  supabase: SupabaseClient,
  userId: string,
  txId: string
): Promise<void> {
  const { error } = await supabase
    .from('transactions')
    .delete()
    .eq('user_id', userId)
    .eq('id', txId);
  if (error) {
    throw new Error(`Error eliminando movimiento en Supabase: ${error.message}`);
  }
}
