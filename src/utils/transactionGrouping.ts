import type { Transaction } from '../types/finance';

export interface MonthlyTransactionGroup {
  monthKey: string; // 'YYYY-MM' or 'sin-fecha'
  label: string; // e.g. 'Diciembre 2026'
  shortLabel: string; // e.g. 'Dic 26'
  transactions: Transaction[];
  count: number;
  pendingCount: number;
  incomeCNY: number;
  expensesCNY: number;
  netBalanceCNY: number;
}

export interface MonthOption {
  monthKey: string;
  label: string;
  shortLabel: string;
  count: number;
}

const FULL_MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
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

export const UNKNOWN_MONTH_KEY = 'sin-fecha';

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Extracts a normalized YYYY-MM month key from a transaction date string.
 * Falls back to 'sin-fecha' if the date does not match YYYY-MM.
 */
export function getTransactionMonthKey(dateStr: string): string {
  const match = /^(\d{4})-(\d{2})/.exec((dateStr || '').trim());
  if (!match) return UNKNOWN_MONTH_KEY;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!year || month < 1 || month > 12) return UNKNOWN_MONTH_KEY;
  return `${match[1]}-${match[2]}`;
}

/**
 * Formats YYYY-MM as a Spanish full label (e.g. 'Diciembre 2026').
 */
export function formatFullMonthLabel(monthKey: string): string {
  if (monthKey === UNKNOWN_MONTH_KEY) return 'Sin fecha';
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const monthIndex = Number(match[2]) - 1;
  const name = FULL_MONTHS_ES[monthIndex] || match[2];
  return `${name} ${match[1]}`;
}

/**
 * Formats YYYY-MM as a compact Spanish label (e.g. 'Dic 26').
 */
export function formatCompactMonthLabel(monthKey: string): string {
  if (monthKey === UNKNOWN_MONTH_KEY) return 'S/F';
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const monthIndex = Number(match[2]) - 1;
  const name = SHORT_MONTHS_ES[monthIndex] || match[2];
  return `${name} ${match[1].slice(-2)}`;
}

/**
 * Compares two transactions newest-date-first, with deterministic ID tie-breaking.
 */
export function compareTransactionsByDateDesc(a: Transaction, b: Transaction): number {
  const dateA = (a.date || '').trim();
  const dateB = (b.date || '').trim();
  if (dateA !== dateB) {
    return dateB.localeCompare(dateA);
  }
  return (b.id || '').localeCompare(a.id || '');
}

/**
 * Groups transactions by calendar month (newest month first, newest transaction first).
 * Confirmed income, expenses, and debt payments feed the monthly summary totals.
 */
export function groupTransactionsByMonth(
  transactions: Transaction[],
  monthFilter: string = 'all'
): MonthlyTransactionGroup[] {
  const buckets = new Map<string, Transaction[]>();

  for (const tx of transactions) {
    const key = getTransactionMonthKey(tx.date);
    if (monthFilter !== 'all' && key !== monthFilter) {
      continue;
    }
    const existing = buckets.get(key);
    if (existing) {
      existing.push(tx);
    } else {
      buckets.set(key, [tx]);
    }
  }

  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => {
    if (a === UNKNOWN_MONTH_KEY) return 1;
    if (b === UNKNOWN_MONTH_KEY) return -1;
    return b.localeCompare(a);
  });

  return sortedKeys.map((monthKey) => {
    const items = (buckets.get(monthKey) || []).slice().sort(compareTransactionsByDateDesc);
    let income = 0;
    let expenses = 0;
    let pendingCount = 0;

    for (const tx of items) {
      if (tx.status === 'pendiente') {
        pendingCount += 1;
        continue;
      }
      if (tx.type === 'ingreso') {
        income += tx.amountCNY;
      } else if (tx.type === 'gasto' || tx.type === 'pago_deuda') {
        expenses += tx.amountCNY;
      }
    }

    const incomeCNY = round2(income);
    const expensesCNY = round2(expenses);

    return {
      monthKey,
      label: formatFullMonthLabel(monthKey),
      shortLabel: formatCompactMonthLabel(monthKey),
      transactions: items,
      count: items.length,
      pendingCount,
      incomeCNY,
      expensesCNY,
      netBalanceCNY: round2(incomeCNY - expensesCNY),
    };
  });
}

/**
 * Lists distinct months present in a transaction collection (newest first) for quick filtering.
 */
export function getAvailableMonthOptions(transactions: Transaction[]): MonthOption[] {
  const counts = new Map<string, number>();
  for (const tx of transactions) {
    const key = getTransactionMonthKey(tx.date);
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  return Array.from(counts.entries())
    .sort(([a], [b]) => {
      if (a === UNKNOWN_MONTH_KEY) return 1;
      if (b === UNKNOWN_MONTH_KEY) return -1;
      return b.localeCompare(a);
    })
    .map(([monthKey, count]) => ({
      monthKey,
      label: formatFullMonthLabel(monthKey),
      shortLabel: formatCompactMonthLabel(monthKey),
      count,
    }));
}

/**
 * Safely parses persisted collapsed month keys from localStorage.
 */
export function parseCollapsedMonths(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}
