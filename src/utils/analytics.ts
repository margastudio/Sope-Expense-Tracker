import type { Transaction } from '../types/finance';

export type AnalyticsPeriod = 'month' | 'quarter' | 'year' | 'all';

export interface PeriodOption {
  id: AnalyticsPeriod;
  label: string;
}

export const ANALYTICS_PERIOD_OPTIONS: PeriodOption[] = [
  { id: 'month', label: 'Este mes' },
  { id: 'quarter', label: 'Últimos 3 meses' },
  { id: 'year', label: 'Este año' },
  { id: 'all', label: 'Todo' },
];

export interface KpiComparison {
  currentIncomeCNY: number;
  currentExpensesCNY: number;
  currentBalanceCNY: number;
  previousIncomeCNY: number;
  previousExpensesCNY: number;
  previousBalanceCNY: number;
  incomeDeltaPercent: number | null;
  expensesDeltaPercent: number | null;
  balanceDeltaPercent: number | null;
  comparisonLabel: string;
}

export interface MonthlyComparisonDatum {
  monthKey: string; // YYYY-MM
  label: string;    // e.g. Dic 26
  income: number;
  expenses: number;
  netBalance: number;
}

export interface CategoryDonutDatum {
  key: string;
  category: string;
  group: string;
  amount: number;
  percentage: number;
  color: string;
}

export interface DailyCumulativeDatum {
  day: number;
  date: string;
  label: string;
  dailyExpense: number;
  cumulativeExpense: number;
}

// High-contrast, harmonious warm financial palette aligned with Sope's espresso & cream identity
export const CATEGORY_CHART_COLORS = [
  '#46261A', // Espresso dark
  '#B96B74', // Dusty rose
  '#2F6B4F', // Deep sage green
  '#C78A3B', // Ochre amber
  '#5F7A8A', // Muted slate blue
  '#8E6554', // Warm cocoa
  '#9E583B', // Burnt sienna
  '#7D8F69', // Olive moss
];

const SHORT_MONTHS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function getYearMonthKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function parseIsoDateParts(dateStr: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function monthDiff(refYear: number, refMonth: number, targetYear: number, targetMonth: number): number {
  return (refYear - targetYear) * 12 + (refMonth - targetMonth);
}

export function formatShortMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const mIdx = Number(mStr) - 1;
  const shortYear = yStr ? yStr.slice(-2) : '';
  return `${SHORT_MONTHS_ES[mIdx] || mStr} ${shortYear}`.trim();
}

export function isConfirmedFlow(tx: Transaction): boolean {
  return tx.status === 'pagado' && (tx.type === 'ingreso' || tx.type === 'gasto' || tx.type === 'pago_deuda');
}

export function isExpenseFlow(tx: Transaction): boolean {
  return tx.status === 'pagado' && (tx.type === 'gasto' || tx.type === 'pago_deuda');
}

/**
 * Filters transactions strictly by the selected analytics period relative to refDate.
 */
export function filterTransactionsByPeriod(
  transactions: Transaction[],
  period: AnalyticsPeriod,
  refDate: Date = new Date()
): Transaction[] {
  if (period === 'all') return transactions;

  const refYear = refDate.getFullYear();
  const refMonth = refDate.getMonth() + 1;

  return transactions.filter((tx) => {
    const parts = parseIsoDateParts(tx.date);
    if (!parts) return false;

    if (period === 'month') {
      return parts.year === refYear && parts.month === refMonth;
    }
    if (period === 'year') {
      return parts.year === refYear;
    }
    // quarter = last 3 months including current month
    const diff = monthDiff(refYear, refMonth, parts.year, parts.month);
    return diff >= 0 && diff <= 2;
  });
}

function filterPreviousPeriodTransactions(
  transactions: Transaction[],
  period: AnalyticsPeriod,
  refDate: Date
): { txs: Transaction[]; label: string } {
  const refYear = refDate.getFullYear();
  const refMonth = refDate.getMonth() + 1;

  if (period === 'all') {
    return { txs: [], label: 'histórico total' };
  }

  if (period === 'month') {
    const prevDate = new Date(refYear, refMonth - 2, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonth = prevDate.getMonth() + 1;
    const txs = transactions.filter((tx) => {
      const p = parseIsoDateParts(tx.date);
      return p !== null && p.year === prevYear && p.month === prevMonth;
    });
    return { txs, label: 'vs mes pasado' };
  }

  if (period === 'quarter') {
    const txs = transactions.filter((tx) => {
      const p = parseIsoDateParts(tx.date);
      if (!p) return false;
      const diff = monthDiff(refYear, refMonth, p.year, p.month);
      return diff >= 3 && diff <= 5;
    });
    return { txs, label: 'vs trimestre ant.' };
  }

  // year
  const txs = transactions.filter((tx) => {
    const p = parseIsoDateParts(tx.date);
    return p !== null && p.year === refYear - 1;
  });
  return { txs, label: 'vs año pasado' };
}

function sumIncomeAndExpenses(transactions: Transaction[]): { income: number; expenses: number; balance: number } {
  let income = 0;
  let expenses = 0;
  for (const tx of transactions) {
    if (tx.status !== 'pagado') continue;
    if (tx.type === 'ingreso') {
      income += tx.amountCNY;
    } else if (tx.type === 'gasto' || tx.type === 'pago_deuda') {
      expenses += tx.amountCNY;
    }
  }
  const roundedIncome = round2(income);
  const roundedExpenses = round2(expenses);
  return {
    income: roundedIncome,
    expenses: roundedExpenses,
    balance: round2(roundedIncome - roundedExpenses),
  };
}

export function calculateDeltaPercent(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || Math.abs(previous) < 0.01) {
    return null;
  }
  return Math.round(((current - previous) / Math.abs(previous)) * 100);
}

/**
 * Computes current vs previous period KPI totals and percentage variations.
 */
export function computeKpiComparison(
  transactions: Transaction[],
  period: AnalyticsPeriod,
  refDate: Date = new Date()
): KpiComparison {
  const currentTxs = filterTransactionsByPeriod(transactions, period, refDate);
  const { txs: previousTxs, label } = filterPreviousPeriodTransactions(transactions, period, refDate);

  const cur = sumIncomeAndExpenses(currentTxs);
  const prev = sumIncomeAndExpenses(previousTxs);

  return {
    currentIncomeCNY: cur.income,
    currentExpensesCNY: cur.expenses,
    currentBalanceCNY: cur.balance,
    previousIncomeCNY: prev.income,
    previousExpensesCNY: prev.expenses,
    previousBalanceCNY: prev.balance,
    incomeDeltaPercent: period === 'all' ? null : calculateDeltaPercent(cur.income, prev.income),
    expensesDeltaPercent: period === 'all' ? null : calculateDeltaPercent(cur.expenses, prev.expenses),
    balanceDeltaPercent: period === 'all' ? null : calculateDeltaPercent(cur.balance, prev.balance),
    comparisonLabel: label,
  };
}

/**
 * Generates grouped bar chart data (income, expenses, netBalance) by month.
 * Ensures meaningful chronological ordering even with sparse records.
 */
export function computeMonthlyComparisonData(
  transactions: Transaction[],
  period: AnalyticsPeriod,
  refDate: Date = new Date()
): MonthlyComparisonDatum[] {
  const filtered = filterTransactionsByPeriod(transactions, period, refDate).filter(isConfirmedFlow);
  if (filtered.length === 0) return [];

  const buckets = new Map<string, { income: number; expenses: number }>();

  // Pre-seed months for quarter/year/month when there is at least one flow so comparisons look grounded
  if (period === 'quarter') {
    for (let i = 2; i >= 0; i -= 1) {
      const d = new Date(refDate.getFullYear(), refDate.getMonth() - i, 1);
      buckets.set(getYearMonthKey(d), { income: 0, expenses: 0 });
    }
  } else if (period === 'month') {
    buckets.set(getYearMonthKey(refDate), { income: 0, expenses: 0 });
  }

  for (const tx of filtered) {
    const monthKey = tx.date.slice(0, 7);
    const existing = buckets.get(monthKey) || { income: 0, expenses: 0 };
    if (tx.type === 'ingreso') {
      existing.income += tx.amountCNY;
    } else if (tx.type === 'gasto' || tx.type === 'pago_deuda') {
      existing.expenses += tx.amountCNY;
    }
    buckets.set(monthKey, existing);
  }

  return Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, vals]) => {
      const income = round2(vals.income);
      const expenses = round2(vals.expenses);
      return {
        monthKey,
        label: formatShortMonthLabel(monthKey),
        income,
        expenses,
        netBalance: round2(income - expenses),
      };
    });
}

/**
 * Generates expense breakdown data for the category donut chart.
 */
export function computeCategoryDonutData(
  transactions: Transaction[],
  period: AnalyticsPeriod,
  refDate: Date = new Date()
): { items: CategoryDonutDatum[]; totalCNY: number } {
  const expenses = filterTransactionsByPeriod(transactions, period, refDate).filter(isExpenseFlow);
  if (expenses.length === 0) {
    return { items: [], totalCNY: 0 };
  }

  const map = new Map<string, { category: string; group: string; amount: number }>();
  let total = 0;

  for (const tx of expenses) {
    const category = (tx.categoryName || 'Otros').trim();
    const group = (tx.categoryGroup || 'PERSONAL').trim();
    const key = `${group}::${category}`;
    const existing = map.get(key) || { category, group, amount: 0 };
    existing.amount += tx.amountCNY;
    map.set(key, existing);
    total += tx.amountCNY;
  }

  const roundedTotal = round2(total);
  const items = Array.from(map.entries())
    .sort(([, a], [, b]) => b.amount - a.amount)
    .map(([key, val], idx) => {
      const amount = round2(val.amount);
      return {
        key,
        category: val.category,
        group: val.group,
        amount,
        percentage: roundedTotal > 0 ? Math.round((amount / roundedTotal) * 100) : 0,
        color: CATEGORY_CHART_COLORS[idx % CATEGORY_CHART_COLORS.length],
      };
    });

  return { items, totalCNY: roundedTotal };
}

/**
 * Generates day-by-day cumulative expenses for the current calendar month (refDate).
 */
export function computeDailyCumulativeExpenses(
  transactions: Transaction[],
  refDate: Date = new Date()
): DailyCumulativeDatum[] {
  const year = refDate.getFullYear();
  const month = refDate.getMonth() + 1;
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const lastDay = Math.min(daysInMonth, refDate.getDate());

  const monthExpenses = transactions.filter(
    (tx) => isExpenseFlow(tx) && tx.date.startsWith(monthKey)
  );
  if (monthExpenses.length === 0) {
    return [];
  }

  const dailyTotals = new Map<number, number>();
  let maxTxDay = lastDay;
  for (const tx of monthExpenses) {
    const parts = parseIsoDateParts(tx.date);
    if (!parts) continue;
    dailyTotals.set(parts.day, (dailyTotals.get(parts.day) || 0) + tx.amountCNY);
    if (parts.day > maxTxDay) {
      maxTxDay = Math.min(daysInMonth, parts.day);
    }
  }

  let running = 0;
  const series: DailyCumulativeDatum[] = [];
  for (let day = 1; day <= maxTxDay; day += 1) {
    const daySpend = round2(dailyTotals.get(day) || 0);
    running = round2(running + daySpend);
    series.push({
      day,
      date: `${monthKey}-${String(day).padStart(2, '0')}`,
      label: `${day} ${SHORT_MONTHS_ES[month - 1]}`,
      dailyExpense: daySpend,
      cumulativeExpense: running,
    });
  }

  return series;
}
