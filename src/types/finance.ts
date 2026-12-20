export type Currency = 'CNY' | 'USD' | 'ARS';

export interface ExchangeRates {
  USD_TO_CNY: number; // e.g. 7.24
  CNY_TO_ARS: number; // e.g. 145.0
  ARS_TO_CNY: number; // 1 / 145.0
}

export type AccountType = 'digital_wallet' | 'bank' | 'cash' | 'savings';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  currency: Currency;
  balance: number;
  isLiquid: boolean; // Counts towards immediate liquid funds
  institution?: string;
  accountNumber?: string;
}

export type TransactionType = 'gasto' | 'ingreso' | 'transferencia' | 'pago_deuda' | 'aporte_objetivo';
export type TransactionStatus = 'pendiente' | 'pagado';

export interface Transaction {
  id: string;
  description: string;
  amount: number;
  currency: Currency;
  categoryGroup: string; // 'PERSONAL', 'VIVIENDA', etc.
  categoryName: string;  // 'Alimentación', 'Alquiler', etc.
  date: string; // YYYY-MM-DD
  accountId: string;
  targetAccountId?: string; // Solo para transferencias
  type: TransactionType;
  status: TransactionStatus;
  notes?: string;
  exchangeRateToCNY: number;
  amountCNY: number;
  relatedGoalId?: string;
  relatedDebtId?: string;
  relatedProjectId?: string;
  externalId?: string;
  source?: 'manual' | 'gemini' | 'wechat_csv';
}

export interface BudgetCategory {
  id: string;
  group: 'PERSONAL' | 'VIVIENDA' | 'EDUCACIÓN' | 'TRABAJO' | 'MASCOTA' | 'VIAJES';
  name: string;
  monthlyBudgetCNY: number;
  subcategories: string[];
}

export interface Debt {
  id: string;
  creditor: string;
  totalAmount: number;
  currency: Currency;
  dueDate: string;
  installmentsTotal: number;
  installmentsPaid: number;
  installmentAmount: number;
  pendingBalance: number;
  status: 'pendiente' | 'al_dia' | 'pagado';
  notes?: string;
  exchangeRateToCNY: number;
  pendingBalanceCNY: number;
}

export interface Goal {
  id: string;
  name: string;
  targetAmount: number;
  accumulatedAmount: number;
  currency: Currency;
  estimatedDate: string;
  priority: 'alta' | 'media' | 'baja';
  notes?: string;
}

export type ProjectStatus = 'potencial' | 'confirmado' | 'en_proceso' | 'entregado' | 'cobrado';
export type FreelanceService =
  | 'Diseño UX/UI'
  | 'Diseño web'
  | 'Proyectos de Marga Studio'
  | 'Trabajos de modelaje'
  | 'Otros trabajos freelance';

export interface FreelanceProject {
  id: string;
  client: string;
  service: FreelanceService;
  agreedAmount: number;
  currency: Currency;
  deliveryDate: string;
  paymentDate: string;
  status: ProjectStatus;
  associatedExpenses: number;
  notes?: string;
  exchangeRateToCNY: number;
}

export interface PlannedCommitment {
  id: string;
  concept: string;
  amountCNY: number;
  status: 'Pendiente de pago' | 'Previsto' | 'Pagado';
  categoryGroup: string;
  dueDate?: string;
  canPostpone?: boolean;
}

export interface FinancialAlert {
  id: string;
  type: 'danger' | 'warning' | 'info';
  title: string;
  message: string;
  date?: string;
}

export type SavingCategory = 'emergencia' | 'objetivo' | 'inversion' | 'largo_plazo' | 'general';

export interface SavingVault {
  id: string;
  name: string;
  category: SavingCategory;
  currency: Currency;
  balance: number;
  targetAmount?: number;
  annualYieldRate?: number;
  location: string;
  notes?: string;
  updatedAt: string;
}

