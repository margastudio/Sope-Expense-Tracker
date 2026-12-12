import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export const ALLOWED_CURRENCIES = ['CNY', 'USD', 'ARS'] as const;
export type AllowedCurrency = (typeof ALLOWED_CURRENCIES)[number];

export const ALLOWED_TRANSACTION_TYPES = [
  'gasto',
  'ingreso',
  'transferencia',
  'pago_deuda',
  'aporte_objetivo',
] as const;
export type TransactionType = (typeof ALLOWED_TRANSACTION_TYPES)[number];

export const ALLOWED_STATUSES = ['pagado', 'pendiente'] as const;
export type TransactionStatus = (typeof ALLOWED_STATUSES)[number];

export const ALLOWED_CATEGORY_GROUPS = [
  'PERSONAL',
  'VIVIENDA',
  'EDUCACIÓN',
  'TRABAJO',
  'MASCOTA',
  'VIAJES',
] as const;
export type CategoryGroup = (typeof ALLOWED_CATEGORY_GROUPS)[number];

export interface AccountRecord {
  id: string;
  user_id: string;
  name: string;
  type: string;
  currency: AllowedCurrency;
  balance: number;
  is_liquid: boolean;
  institution?: string | null;
}

export interface OwnedEntityRecord {
  id: string;
  user_id: string;
}

export interface TransactionRecord {
  id: string;
  user_id: string;
  description: string;
  amount: number;
  currency: AllowedCurrency;
  category_group: string;
  category_name: string;
  date: string;
  account_id: string;
  target_account_id?: string | null;
  type: TransactionType;
  status: TransactionStatus;
  notes?: string | null;
  exchange_rate_to_cny: number;
  amount_cny: number;
  related_goal_id?: string | null;
  related_debt_id?: string | null;
  related_project_id?: string | null;
  source?: string | null;
  idempotency_key?: string | null;
  created_at: string;
  updated_at?: string;
}

export interface NormalizedTransaction {
  id: string;
  description: string;
  amount: number;
  currency: AllowedCurrency;
  amount_cny: number;
  exchange_rate_to_cny: number;
  type: TransactionType;
  status: TransactionStatus;
  category_group: string;
  category_name: string;
  date: string;
  account_id: string;
  target_account_id: string | null;
  related_goal_id: string | null;
  related_debt_id: string | null;
  related_project_id: string | null;
  notes: string | null;
  source: string;
  created_at: string;
  updated_at: string;
}

export interface ListMovimientosInput {
  limit?: number;
  type?: TransactionType | 'todos';
  currency?: AllowedCurrency;
  date_from?: string;
  date_to?: string;
  category_group?: string;
  account_id?: string;
}

export interface RegisterMovementInput {
  description: string;
  amount: number;
  currency?: AllowedCurrency;
  category_group?: string;
  category_name?: string;
  account_id?: string;
  target_account_id?: string;
  date?: string;
  status?: TransactionStatus;
  notes?: string;
  exchange_rate_to_cny?: number;
  idempotency_key?: string;
  related_goal_id?: string;
  related_debt_id?: string;
  related_project_id?: string;
  source?: string;
}

export interface LocalSyncAccountInput {
  id: string;
  name: string;
  type?: string;
  currency?: AllowedCurrency;
  balance?: number;
  isLiquid?: boolean;
  institution?: string;
}

export interface LocalSyncTransactionInput {
  id: string;
  description: string;
  amount: number;
  currency: AllowedCurrency;
  categoryGroup?: string;
  categoryName?: string;
  date: string;
  accountId: string;
  targetAccountId?: string;
  type: TransactionType;
  status?: TransactionStatus;
  notes?: string;
  exchangeRateToCNY?: number;
  relatedGoalId?: string;
  relatedDebtId?: string;
  relatedProjectId?: string;
}

export interface FinanceRepository {
  listAccounts(userId: string): Promise<AccountRecord[]>;
  findAccountById(userId: string, accountId: string): Promise<AccountRecord | null>;
  createDefaultAccount(userId: string): Promise<AccountRecord>;
  upsertUserAccount(account: AccountRecord): Promise<AccountRecord>;
  findDebtById(userId: string, debtId: string): Promise<{ exists: boolean; owned: boolean }>;
  findGoalById(userId: string, goalId: string): Promise<{ exists: boolean; owned: boolean }>;
  findProjectById(userId: string, projectId: string): Promise<{ exists: boolean; owned: boolean }>;
  listTransactions(
    userId: string,
    filters: {
      limit: number;
      type?: TransactionType;
      currency?: AllowedCurrency;
      date_from?: string;
      date_to?: string;
      category_group?: string;
      account_id?: string;
    }
  ): Promise<TransactionRecord[]>;
  findTransactionByIdempotencyKey(
    userId: string,
    idempotencyKey: string
  ): Promise<TransactionRecord | null>;
  findRecentDuplicate(
    userId: string,
    candidate: {
      type: TransactionType;
      amount: number;
      currency: AllowedCurrency;
      description: string;
      date: string;
      account_id: string;
      target_account_id?: string | null;
      sinceIso: string;
    }
  ): Promise<TransactionRecord | null>;
  insertTransaction(
    row: Omit<TransactionRecord, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ): Promise<TransactionRecord>;
}

const TRANSACTION_SELECT_COLUMNS =
  'id, user_id, description, amount, currency, category_group, category_name, date, account_id, target_account_id, type, status, notes, exchange_rate_to_cny, amount_cny, related_goal_id, related_debt_id, related_project_id, source, idempotency_key, created_at, updated_at';

export class FinanceValidationError extends Error {
  public readonly statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'FinanceValidationError';
    this.statusCode = statusCode;
  }
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === '42P01' || error.code === 'PGRST205';
}

export class SupabaseFinanceRepository implements FinanceRepository {
  constructor(private readonly adminClient: SupabaseClient) {}

  async listAccounts(userId: string): Promise<AccountRecord[]> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }
    const { data, error } = await this.adminClient
      .from('accounts')
      .select('id, user_id, name, type, currency, balance, is_liquid, institution')
      .eq('user_id', userId)
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Error al consultar cuentas: ${error.message}`);
    }
    return (data || []) as AccountRecord[];
  }

  async findAccountById(userId: string, accountId: string): Promise<AccountRecord | null> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }
    const { data, error } = await this.adminClient
      .from('accounts')
      .select('id, user_id, name, type, currency, balance, is_liquid, institution')
      .eq('user_id', userId)
      .eq('id', accountId)
      .maybeSingle();

    if (error) {
      throw new Error(`Error al verificar cuenta: ${error.message}`);
    }
    return (data as AccountRecord | null) || null;
  }

  async createDefaultAccount(userId: string): Promise<AccountRecord> {
    const id = `acc-${userId.slice(0, 8)}-main`;
    return this.upsertUserAccount({
      id,
      user_id: userId,
      name: 'Cuenta principal',
      type: 'bank',
      currency: 'CNY',
      balance: 0,
      is_liquid: true,
      institution: 'Sope',
    });
  }

  async upsertUserAccount(account: AccountRecord): Promise<AccountRecord> {
    if (!account.user_id) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }

    const ownExisting = await this.findAccountById(account.user_id, account.id);
    if (ownExisting) {
      const { data, error } = await this.adminClient
        .from('accounts')
        .update({
          name: account.name,
          type: account.type,
          currency: account.currency,
          balance: account.balance,
          is_liquid: account.is_liquid,
          institution: account.institution ?? null,
        })
        .eq('id', account.id)
        .eq('user_id', account.user_id)
        .select('id, user_id, name, type, currency, balance, is_liquid, institution')
        .single();

      if (error || !data) {
        throw new Error(`Error al actualizar cuenta del usuario: ${error?.message}`);
      }
      return data as AccountRecord;
    }

    const { data, error } = await this.adminClient
      .from('accounts')
      .insert(account)
      .select('id, user_id, name, type, currency, balance, is_liquid, institution')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new FinanceValidationError('El identificador de cuenta pertenece a otro usuario o es histórico sin reclamar', 403);
      }
      throw new Error(`Error al guardar cuenta del usuario: ${error.message}`);
    }
    if (!data) {
      throw new Error('Error al guardar cuenta del usuario');
    }
    return data as AccountRecord;
  }

  private async checkOptionalEntityOwnership(
    table: 'debts' | 'goals' | 'freelance_projects',
    userId: string,
    entityId: string
  ): Promise<{ exists: boolean; owned: boolean }> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }
    const { data, error } = await this.adminClient
      .from(table)
      .select('id, user_id')
      .eq('user_id', userId)
      .eq('id', entityId)
      .maybeSingle();

    if (error) {
      if (isMissingTableError(error)) {
        return { exists: false, owned: false };
      }
      throw new Error(`Error al verificar referencia en ${table}: ${error.message}`);
    }

    if (!data) {
      return { exists: true, owned: false };
    }
    return {
      exists: true,
      owned: (data as OwnedEntityRecord).user_id === userId,
    };
  }

  async findDebtById(userId: string, debtId: string) {
    return this.checkOptionalEntityOwnership('debts', userId, debtId);
  }

  async findGoalById(userId: string, goalId: string) {
    return this.checkOptionalEntityOwnership('goals', userId, goalId);
  }

  async findProjectById(userId: string, projectId: string) {
    return this.checkOptionalEntityOwnership('freelance_projects', userId, projectId);
  }

  async listTransactions(
    userId: string,
    filters: {
      limit: number;
      type?: TransactionType;
      currency?: AllowedCurrency;
      date_from?: string;
      date_to?: string;
      category_group?: string;
      account_id?: string;
    }
  ): Promise<TransactionRecord[]> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }
    let query = this.adminClient
      .from('transactions')
      .select(TRANSACTION_SELECT_COLUMNS)
      .eq('user_id', userId);

    if (filters.type) query = query.eq('type', filters.type);
    if (filters.currency) query = query.eq('currency', filters.currency);
    if (filters.date_from) query = query.gte('date', filters.date_from);
    if (filters.date_to) query = query.lte('date', filters.date_to);
    if (filters.category_group) query = query.eq('category_group', filters.category_group);
    if (filters.account_id) query = query.eq('account_id', filters.account_id);

    const { data, error } = await query
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(filters.limit);

    if (error) {
      throw new Error(`Error al consultar movimientos: ${error.message}`);
    }
    return (data || []) as TransactionRecord[];
  }

  async findTransactionByIdempotencyKey(
    userId: string,
    idempotencyKey: string
  ): Promise<TransactionRecord | null> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }
    const { data, error } = await this.adminClient
      .from('transactions')
      .select(TRANSACTION_SELECT_COLUMNS)
      .eq('user_id', userId)
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (error) {
      throw new Error(`Error al verificar idempotencia: ${error.message}`);
    }
    return (data as TransactionRecord | null) || null;
  }

  async findRecentDuplicate(
    userId: string,
    candidate: {
      type: TransactionType;
      amount: number;
      currency: AllowedCurrency;
      description: string;
      date: string;
      account_id: string;
      target_account_id?: string | null;
      sinceIso: string;
    }
  ): Promise<TransactionRecord | null> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }
    let query = this.adminClient
      .from('transactions')
      .select(TRANSACTION_SELECT_COLUMNS)
      .eq('user_id', userId)
      .eq('type', candidate.type)
      .eq('amount', candidate.amount)
      .eq('currency', candidate.currency)
      .eq('description', candidate.description)
      .eq('date', candidate.date)
      .eq('account_id', candidate.account_id)
      .gte('created_at', candidate.sinceIso);

    if (candidate.target_account_id) {
      query = query.eq('target_account_id', candidate.target_account_id);
    }

    const { data, error } = await query
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Error al comprobar duplicados recientes: ${error.message}`);
    }
    return (data as TransactionRecord | null) || null;
  }

  async insertTransaction(
    row: Omit<TransactionRecord, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ): Promise<TransactionRecord> {
    if (!row.user_id) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }
    const id = row.id || `tx-${crypto.randomUUID()}`;
    const { data, error } = await this.adminClient
      .from('transactions')
      .insert({ ...row, id })
      .select(TRANSACTION_SELECT_COLUMNS)
      .single();

    if (error) {
      if (error.code === '23505' && row.idempotency_key) {
        const existing = await this.findTransactionByIdempotencyKey(row.user_id, row.idempotency_key);
        if (existing) return existing;
      }
      throw new Error(`Error al registrar movimiento: ${error.message}`);
    }
    return data as TransactionRecord;
  }
}

export class InMemoryFinanceRepository implements FinanceRepository {
  public accounts: AccountRecord[] = [];
  public debts: OwnedEntityRecord[] = [];
  public goals: OwnedEntityRecord[] = [];
  public projects: OwnedEntityRecord[] = [];
  public transactions: TransactionRecord[] = [];

  async listAccounts(userId: string): Promise<AccountRecord[]> {
    return this.accounts.filter((a) => a.user_id === userId);
  }

  async findAccountById(userId: string, accountId: string): Promise<AccountRecord | null> {
    return this.accounts.find((a) => a.user_id === userId && a.id === accountId) || null;
  }

  async createDefaultAccount(userId: string): Promise<AccountRecord> {
    return this.upsertUserAccount({
      id: `acc-${userId.slice(0, 8)}-main`,
      user_id: userId,
      name: 'Cuenta principal',
      type: 'bank',
      currency: 'CNY',
      balance: 0,
      is_liquid: true,
      institution: 'Sope',
    });
  }

  async upsertUserAccount(account: AccountRecord): Promise<AccountRecord> {
    const existing = this.accounts.find((a) => a.id === account.id);
    if (existing) {
      if (existing.user_id !== account.user_id) {
        throw new FinanceValidationError('El identificador de cuenta pertenece a otro usuario', 403);
      }
      return existing;
    }
    this.accounts.push(account);
    return account;
  }

  async findDebtById(userId: string, debtId: string) {
    return {
      exists: true,
      owned: this.debts.some((d) => d.id === debtId && d.user_id === userId),
    };
  }

  async findGoalById(userId: string, goalId: string) {
    return {
      exists: true,
      owned: this.goals.some((g) => g.id === goalId && g.user_id === userId),
    };
  }

  async findProjectById(userId: string, projectId: string) {
    return {
      exists: true,
      owned: this.projects.some((p) => p.id === projectId && p.user_id === userId),
    };
  }

  async listTransactions(
    userId: string,
    filters: {
      limit: number;
      type?: TransactionType;
      currency?: AllowedCurrency;
      date_from?: string;
      date_to?: string;
      category_group?: string;
      account_id?: string;
    }
  ): Promise<TransactionRecord[]> {
    return this.transactions
      .filter((tx) => {
        if (tx.user_id !== userId) return false;
        if (filters.type && tx.type !== filters.type) return false;
        if (filters.currency && tx.currency !== filters.currency) return false;
        if (filters.date_from && tx.date < filters.date_from) return false;
        if (filters.date_to && tx.date > filters.date_to) return false;
        if (filters.category_group && tx.category_group !== filters.category_group) return false;
        if (filters.account_id && tx.account_id !== filters.account_id) return false;
        return true;
      })
      .sort((a, b) => {
        if (b.date !== a.date) return b.date.localeCompare(a.date);
        return b.created_at.localeCompare(a.created_at);
      })
      .slice(0, filters.limit);
  }

  async findTransactionByIdempotencyKey(
    userId: string,
    idempotencyKey: string
  ): Promise<TransactionRecord | null> {
    return (
      this.transactions.find(
        (tx) => tx.user_id === userId && tx.idempotency_key === idempotencyKey
      ) || null
    );
  }

  async findRecentDuplicate(
    userId: string,
    candidate: {
      type: TransactionType;
      amount: number;
      currency: AllowedCurrency;
      description: string;
      date: string;
      account_id: string;
      target_account_id?: string | null;
      sinceIso: string;
    }
  ): Promise<TransactionRecord | null> {
    return (
      this.transactions.find(
        (tx) =>
          tx.user_id === userId &&
          tx.type === candidate.type &&
          tx.amount === candidate.amount &&
          tx.currency === candidate.currency &&
          tx.description === candidate.description &&
          tx.date === candidate.date &&
          tx.account_id === candidate.account_id &&
          (!candidate.target_account_id ||
            tx.target_account_id === candidate.target_account_id) &&
          tx.created_at >= candidate.sinceIso
      ) || null
    );
  }

  async insertTransaction(
    row: Omit<TransactionRecord, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ): Promise<TransactionRecord> {
    if (row.idempotency_key) {
      const existing = await this.findTransactionByIdempotencyKey(row.user_id, row.idempotency_key);
      if (existing) return existing;
    }
    const now = new Date().toISOString();
    const created: TransactionRecord = {
      ...row,
      id: row.id || `tx-${crypto.randomUUID()}`,
      created_at: now,
      updated_at: now,
    };
    this.transactions.push(created);
    return created;
  }
}

export function normalizeCategoryGroup(
  raw?: string,
  fallback: CategoryGroup = 'PERSONAL'
): CategoryGroup {
  if (!raw || !raw.trim()) return fallback;
  const cleaned = raw
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const map: Record<string, CategoryGroup> = {
    PERSONAL: 'PERSONAL',
    VIVIENDA: 'VIVIENDA',
    EDUCACION: 'EDUCACIÓN',
    TRABAJO: 'TRABAJO',
    MASCOTA: 'MASCOTA',
    VIAJES: 'VIAJES',
  };
  return map[cleaned] || fallback;
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function normalizeTransactionOutput(row: TransactionRecord): NormalizedTransaction {
  return {
    id: row.id,
    description: row.description,
    amount: Number(row.amount),
    currency: row.currency,
    amount_cny: Number(row.amount_cny),
    exchange_rate_to_cny: Number(row.exchange_rate_to_cny),
    type: row.type,
    status: row.status,
    category_group: row.category_group,
    category_name: row.category_name,
    date: row.date,
    account_id: row.account_id,
    target_account_id: row.target_account_id ?? null,
    related_goal_id: row.related_goal_id ?? null,
    related_debt_id: row.related_debt_id ?? null,
    related_project_id: row.related_project_id ?? null,
    notes: row.notes ?? null,
    source: row.source || 'app',
    created_at: row.created_at,
    updated_at: row.updated_at || row.created_at,
  };
}

export interface FinanceServiceOptions {
  repo: FinanceRepository;
  defaultUsdToCny?: number;
  defaultCnyToArs?: number;
}

export class SopeFinanceService {
  private readonly repo: FinanceRepository;
  private readonly defaultUsdToCny: number;
  private readonly defaultCnyToArs: number;

  constructor(options: FinanceServiceOptions) {
    this.repo = options.repo;
    this.defaultUsdToCny = options.defaultUsdToCny ?? 7.24;
    this.defaultCnyToArs = options.defaultCnyToArs ?? 145;
  }

  async listarMovimientos(
    userId: string,
    input: ListMovimientosInput = {}
  ): Promise<{
    count: number;
    total_cny: number;
    movimientos: NormalizedTransaction[];
  }> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }

    const rawLimit = input.limit ?? 20;
    const limit = Math.max(1, Math.min(50, Math.floor(Number(rawLimit) || 20)));

    if (input.date_from && !isValidIsoDate(input.date_from)) {
      throw new FinanceValidationError('date_from debe tener formato YYYY-MM-DD válido');
    }
    if (input.date_to && !isValidIsoDate(input.date_to)) {
      throw new FinanceValidationError('date_to debe tener formato YYYY-MM-DD válido');
    }
    if (input.date_from && input.date_to && input.date_from > input.date_to) {
      throw new FinanceValidationError('date_from no puede ser posterior a date_to');
    }

    const typeFilter = input.type && input.type !== 'todos' ? input.type : undefined;
    if (typeFilter && !ALLOWED_TRANSACTION_TYPES.includes(typeFilter)) {
      throw new FinanceValidationError('Tipo de movimiento no permitido');
    }

    if (input.currency && !ALLOWED_CURRENCIES.includes(input.currency)) {
      throw new FinanceValidationError('Moneda permitida: CNY, USD o ARS');
    }

    if (input.account_id) {
      const owned = await this.repo.findAccountById(userId, input.account_id);
      if (!owned) {
        throw new FinanceValidationError('La cuenta indicada no pertenece a tu usuario', 403);
      }
    }

    const normalizedGroup = input.category_group
      ? normalizeCategoryGroup(input.category_group)
      : undefined;

    const rows = await this.repo.listTransactions(userId, {
      limit,
      type: typeFilter,
      currency: input.currency,
      date_from: input.date_from,
      date_to: input.date_to,
      category_group: normalizedGroup,
      account_id: input.account_id,
    });

    const movimientos = rows.map(normalizeTransactionOutput);
    const totalCny =
      Math.round(movimientos.reduce((sum, item) => sum + item.amount_cny, 0) * 100) / 100;

    return {
      count: movimientos.length,
      total_cny: totalCny,
      movimientos,
    };
  }

  async registrarMovimiento(
    userId: string,
    kind: TransactionType,
    input: RegisterMovementInput
  ): Promise<{
    ok: true;
    idempotent_replay: boolean;
    duplicate_prevented: boolean;
    transaction: NormalizedTransaction;
  }> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }

    if (!ALLOWED_TRANSACTION_TYPES.includes(kind)) {
      throw new FinanceValidationError(
        'Tipo de movimiento inválido. Permitidos: gasto, ingreso, transferencia, pago_deuda, aporte_objetivo'
      );
    }

    const description = (input.description || '').trim();
    if (!description || description.length > 200) {
      throw new FinanceValidationError(
        'La descripción es obligatoria y debe tener entre 1 y 200 caracteres'
      );
    }

    const rawAmount = Number(input.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 100_000_000) {
      throw new FinanceValidationError('El importe debe ser un número positivo válido mayor a 0');
    }
    const amount = Math.round(rawAmount * 100) / 100;

    const currency = (input.currency || 'CNY').toUpperCase() as AllowedCurrency;
    if (!ALLOWED_CURRENCIES.includes(currency)) {
      throw new FinanceValidationError('Moneda inválida. Valores permitidos: CNY, USD, ARS');
    }

    const status: TransactionStatus = input.status || 'pagado';
    if (!ALLOWED_STATUSES.includes(status)) {
      throw new FinanceValidationError('Estado inválido. Valores permitidos: pagado o pendiente');
    }

    const date = (input.date || new Date().toISOString().slice(0, 10)).trim();
    if (!isValidIsoDate(date)) {
      throw new FinanceValidationError('La fecha debe tener formato YYYY-MM-DD válido');
    }

    const defaultGroup: CategoryGroup =
      kind === 'ingreso' ? 'TRABAJO' : kind === 'pago_deuda' ? 'EDUCACIÓN' : 'PERSONAL';
    const categoryGroup = normalizeCategoryGroup(input.category_group, defaultGroup);
    const defaultCategoryName =
      kind === 'ingreso'
        ? 'Otros trabajos freelance'
        : kind === 'transferencia'
        ? 'Transferencia interna'
        : kind === 'pago_deuda'
        ? 'Pago de deuda'
        : kind === 'aporte_objetivo'
        ? 'Ahorro / Objetivos'
        : 'Otros';

    const categoryName = (input.category_name || defaultCategoryName).trim().slice(0, 80);
    if (!categoryName) {
      throw new FinanceValidationError('category_name no puede quedar vacío');
    }

    const notes = input.notes ? input.notes.trim().slice(0, 500) : null;
    const idempotencyKey = input.idempotency_key?.trim() || null;
    if (idempotencyKey && idempotencyKey.length > 128) {
      throw new FinanceValidationError('idempotency_key supera el máximo de 128 caracteres');
    }

    // Check explicit idempotency key first (with consistency verification)
    if (idempotencyKey) {
      const existingByKey = await this.repo.findTransactionByIdempotencyKey(userId, idempotencyKey);
      if (existingByKey) {
        if (
          existingByKey.type !== kind ||
          Number(existingByKey.amount) !== amount ||
          existingByKey.currency !== currency ||
          existingByKey.description !== description
        ) {
          throw new FinanceValidationError(
            'La clave idempotency_key ya fue utilizada con datos diferentes',
            409
          );
        }
        return {
          ok: true,
          idempotent_replay: true,
          duplicate_prevented: false,
          transaction: normalizeTransactionOutput(existingByKey),
        };
      }
    }

    // Verify primary account belongs to authenticated user
    let resolvedAccount: AccountRecord | null = null;
    if (input.account_id && input.account_id.trim()) {
      resolvedAccount = await this.repo.findAccountById(userId, input.account_id.trim());
      if (!resolvedAccount) {
        const userAccounts = await this.repo.listAccounts(userId);
        const optionsText =
          userAccounts.length > 0
            ? `Cuentas válidas: ${userAccounts
                .map((a) => `${a.id} (${a.name} · ${a.currency})`)
                .join(', ')}`
            : 'No se encontró esa cuenta para tu usuario.';
        throw new FinanceValidationError(`Cuenta inválida (${input.account_id}). ${optionsText}`, 403);
      }
    } else {
      const userAccounts = await this.repo.listAccounts(userId);
      if (userAccounts.length > 0) {
        resolvedAccount =
          userAccounts.find((a) => a.is_liquid && a.currency === currency) ||
          userAccounts.find((a) => a.is_liquid) ||
          userAccounts[0];
      } else {
        resolvedAccount = await this.repo.createDefaultAccount(userId);
      }
    }

    // Verify target_account_id for transferencias (strict user ownership + non-self transfer)
    let resolvedTargetAccountId: string | null = null;
    if (kind === 'transferencia') {
      const rawTarget = input.target_account_id?.trim();
      if (!rawTarget) {
        throw new FinanceValidationError(
          'target_account_id es obligatorio para movimientos de tipo transferencia'
        );
      }
      if (rawTarget === resolvedAccount.id) {
        throw new FinanceValidationError('La cuenta de destino no puede ser igual a la de origen');
      }
      const targetAcc = await this.repo.findAccountById(userId, rawTarget);
      if (!targetAcc) {
        throw new FinanceValidationError(
          `La cuenta destino (${rawTarget}) no existe o no pertenece a tu usuario`,
          403
        );
      }
      resolvedTargetAccountId = targetAcc.id;
    }

    // Verify optional related entity IDs strictly belong to userId (prevents IDOR manipulation)
    const relatedGoalId = input.related_goal_id?.trim() || null;
    if (relatedGoalId) {
      const check = await this.repo.findGoalById(userId, relatedGoalId);
      if (check.exists && !check.owned) {
        throw new FinanceValidationError(
          'El objetivo indicado no existe o no pertenece a tu usuario',
          403
        );
      }
    }

    const relatedDebtId = input.related_debt_id?.trim() || null;
    if (relatedDebtId) {
      const check = await this.repo.findDebtById(userId, relatedDebtId);
      if (check.exists && !check.owned) {
        throw new FinanceValidationError(
          'La deuda indicada no existe o no pertenece a tu usuario',
          403
        );
      }
    }

    const relatedProjectId = input.related_project_id?.trim() || null;
    if (relatedProjectId) {
      const check = await this.repo.findProjectById(userId, relatedProjectId);
      if (check.exists && !check.owned) {
        throw new FinanceValidationError(
          'El proyecto freelance indicado no existe o no pertenece a tu usuario',
          403
        );
      }
    }

    // Duplicate protection (within 120 seconds when explicit idempotency_key is omitted)
    if (!idempotencyKey) {
      const twoMinutesAgoIso = new Date(Date.now() - 120_000).toISOString();
      const recentDuplicate = await this.repo.findRecentDuplicate(userId, {
        type: kind,
        amount,
        currency,
        description,
        date,
        account_id: resolvedAccount.id,
        target_account_id: resolvedTargetAccountId,
        sinceIso: twoMinutesAgoIso,
      });
      if (recentDuplicate) {
        return {
          ok: true,
          idempotent_replay: false,
          duplicate_prevented: true,
          transaction: normalizeTransactionOutput(recentDuplicate),
        };
      }
    }

    let rateToCny = 1;
    if (input.exchange_rate_to_cny !== undefined) {
      const explicitRate = Number(input.exchange_rate_to_cny);
      if (!Number.isFinite(explicitRate) || explicitRate <= 0) {
        throw new FinanceValidationError('exchange_rate_to_cny debe ser un número positivo');
      }
      rateToCny = explicitRate;
    } else if (currency === 'USD') {
      rateToCny = this.defaultUsdToCny;
    } else if (currency === 'ARS') {
      rateToCny = 1 / this.defaultCnyToArs;
    }

    const amountCny = Math.round(amount * rateToCny * 100) / 100;

    const inserted = await this.repo.insertTransaction({
      user_id: userId,
      description,
      amount,
      currency,
      category_group: categoryGroup,
      category_name: categoryName,
      date,
      account_id: resolvedAccount.id,
      target_account_id: resolvedTargetAccountId,
      type: kind,
      status,
      notes,
      exchange_rate_to_cny: Number(rateToCny.toFixed(6)),
      amount_cny: amountCny,
      related_goal_id: relatedGoalId,
      related_debt_id: relatedDebtId,
      related_project_id: relatedProjectId,
      source: input.source || 'chatgpt_mcp',
      idempotency_key: idempotencyKey,
    });

    return {
      ok: true,
      idempotent_replay: false,
      duplicate_prevented: false,
      transaction: normalizeTransactionOutput(inserted),
    };
  }

  /**
   * Sincronización idempotente desde localStorage hacia Supabase para el usuario autenticado.
   * No borra ni sobrescribe datos existentes y evita duplicados usando clave determinística `local-sync:<localTxId>`.
   */
  async syncLocalData(
    userId: string,
    payload: {
      accounts?: LocalSyncAccountInput[];
      transactions?: LocalSyncTransactionInput[];
    }
  ): Promise<{
    ok: true;
    accounts_synced: number;
    transactions_created: number;
    transactions_already_synced: number;
  }> {
    if (!userId) {
      throw new FinanceValidationError('Identidad de usuario no verificada', 401);
    }

    const userPrefix = userId.slice(0, 8);
    const localToScopedAccountId = new Map<string, string>();
    const inputAccounts = Array.isArray(payload.accounts) ? payload.accounts.slice(0, 50) : [];
    const inputTransactions = Array.isArray(payload.transactions)
      ? payload.transactions.slice(0, 500)
      : [];

    let accountsSynced = 0;
    for (const acc of inputAccounts) {
      if (!acc.id || !acc.name) continue;
      const scopedId = acc.id.startsWith(`acc-${userPrefix}-`)
        ? acc.id
        : `acc-${userPrefix}-${acc.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
      const currency: AllowedCurrency = ALLOWED_CURRENCIES.includes(
        (acc.currency || 'CNY') as AllowedCurrency
      )
        ? (acc.currency as AllowedCurrency)
        : 'CNY';

      await this.repo.upsertUserAccount({
        id: scopedId,
        user_id: userId,
        name: acc.name.trim().slice(0, 100),
        type: ['digital_wallet', 'bank', 'cash', 'savings'].includes(acc.type || '')
          ? (acc.type as string)
          : 'bank',
        currency,
        balance: Number.isFinite(Number(acc.balance)) ? Number(acc.balance) : 0,
        is_liquid: acc.isLiquid !== false,
        institution: acc.institution?.trim().slice(0, 100) || null,
      });
      localToScopedAccountId.set(acc.id, scopedId);
      accountsSynced += 1;
    }

    let created = 0;
    let alreadySynced = 0;
    for (const tx of inputTransactions) {
      if (!tx.id) continue;
      let mappedAccountId = localToScopedAccountId.get(tx.accountId);
      if (!mappedAccountId && tx.accountId) {
        const cleanAcc = tx.accountId.replace(/[^a-zA-Z0-9_-]/g, '');
        const candidateAccId = tx.accountId.startsWith(`acc-${userPrefix}-`)
          ? tx.accountId
          : `acc-${userPrefix}-${cleanAcc}`;
        const existingAcc = await this.repo.findAccountById(userId, candidateAccId);
        if (existingAcc) {
          mappedAccountId = existingAcc.id;
        }
      }

      let mappedTargetAccountId = tx.targetAccountId
        ? localToScopedAccountId.get(tx.targetAccountId)
        : undefined;
      if (!mappedTargetAccountId && tx.targetAccountId) {
        const cleanTarget = tx.targetAccountId.replace(/[^a-zA-Z0-9_-]/g, '');
        mappedTargetAccountId = tx.targetAccountId.startsWith(`acc-${userPrefix}-`)
          ? tx.targetAccountId
          : `acc-${userPrefix}-${cleanTarget}`;
      }

      const res = await this.registrarMovimiento(userId, tx.type, {
        description: tx.description,
        amount: tx.amount,
        currency: tx.currency,
        category_group: tx.categoryGroup,
        category_name: tx.categoryName,
        date: tx.date,
        account_id: mappedAccountId,
        target_account_id: mappedTargetAccountId,
        status: tx.status,
        notes: tx.notes,
        exchange_rate_to_cny: tx.exchangeRateToCNY,
        related_goal_id: tx.relatedGoalId,
        related_debt_id: tx.relatedDebtId,
        related_project_id: tx.relatedProjectId,
        idempotency_key: `local-sync:${tx.id}`,
        source: 'local_sync',
      });

      if (res.idempotent_replay) {
        alreadySynced += 1;
      } else {
        created += 1;
      }
    }

    return {
      ok: true,
      accounts_synced: accountsSynced,
      transactions_created: created,
      transactions_already_synced: alreadySynced,
    };
  }
}
