import test from 'node:test';
import assert from 'node:assert/strict';
import type { Transaction } from '../types/finance';
import {
  computeCategoryDonutData,
  computeDailyCumulativeExpenses,
  computeKpiComparison,
  computeMonthlyComparisonData,
  filterTransactionsByPeriod,
} from './analytics';

function makeTx(overrides: Partial<Transaction>): Transaction {
  return {
    id: 'tx-default',
    description: 'Mov',
    amount: 100,
    currency: 'CNY',
    categoryGroup: 'PERSONAL',
    categoryName: 'Alimentación',
    date: '2026-12-10',
    accountId: 'acc-alipay',
    type: 'gasto',
    status: 'pagado',
    exchangeRateToCNY: 1,
    amountCNY: 100,
    ...overrides,
  };
}

const SAMPLE_TXS: Transaction[] = [
  makeTx({ id: '1', date: '2026-12-02', type: 'ingreso', amountCNY: 4000, categoryGroup: 'TRABAJO', categoryName: 'Diseño web' }),
  makeTx({ id: '2', date: '2026-12-05', type: 'gasto', amountCNY: 300, categoryGroup: 'PERSONAL', categoryName: 'Alimentación' }),
  makeTx({ id: '3', date: '2026-12-12', type: 'gasto', amountCNY: 100, categoryGroup: 'PERSONAL', categoryName: 'Transporte' }),
  makeTx({ id: '4', date: '2026-11-10', type: 'ingreso', amountCNY: 2000, categoryGroup: 'TRABAJO', categoryName: 'Diseño web' }),
  makeTx({ id: '5', date: '2026-11-15', type: 'gasto', amountCNY: 500, categoryGroup: 'PERSONAL', categoryName: 'Alimentación' }),
  makeTx({ id: '6', date: '2026-08-01', type: 'gasto', amountCNY: 1200, categoryGroup: 'VIVIENDA', categoryName: 'Alquiler' }),
  makeTx({ id: '7', date: '2025-12-10', type: 'ingreso', amountCNY: 1000, categoryGroup: 'TRABAJO', categoryName: 'Diseño web' }),
];

const REF = new Date('2026-12-20T12:00:00Z');

test('filterTransactionsByPeriod filters month, quarter, year, and all accurately', () => {
  assert.equal(filterTransactionsByPeriod(SAMPLE_TXS, 'month', REF).length, 3);
  assert.equal(filterTransactionsByPeriod(SAMPLE_TXS, 'quarter', REF).length, 5);
  assert.equal(filterTransactionsByPeriod(SAMPLE_TXS, 'year', REF).length, 6);
  assert.equal(filterTransactionsByPeriod(SAMPLE_TXS, 'all', REF).length, 7);
});

test('computeKpiComparison computes exact percentage deltas vs previous month', () => {
  const kpi = computeKpiComparison(SAMPLE_TXS, 'month', REF);
  assert.equal(kpi.currentIncomeCNY, 4000);
  assert.equal(kpi.currentExpensesCNY, 400);
  assert.equal(kpi.currentBalanceCNY, 3600);
  assert.equal(kpi.previousIncomeCNY, 2000);
  assert.equal(kpi.previousExpensesCNY, 500);
  assert.equal(kpi.previousBalanceCNY, 1500);
  assert.equal(kpi.incomeDeltaPercent, 100);
  assert.equal(kpi.expensesDeltaPercent, -20);
  assert.equal(kpi.balanceDeltaPercent, 140);
  assert.equal(kpi.comparisonLabel, 'vs mes pasado');
});

test('computeMonthlyComparisonData aggregates income, expenses, and netBalance per month', () => {
  const bars = computeMonthlyComparisonData(SAMPLE_TXS, 'quarter', REF);
  assert.equal(bars.length, 3);
  const dec = bars.find((b) => b.monthKey === '2026-12');
  assert.ok(dec);
  assert.equal(dec.income, 4000);
  assert.equal(dec.expenses, 400);
  assert.equal(dec.netBalance, 3600);
});

test('computeCategoryDonutData returns percentages summing near 100% sorted descending', () => {
  const { items, totalCNY } = computeCategoryDonutData(SAMPLE_TXS, 'month', REF);
  assert.equal(totalCNY, 400);
  assert.equal(items.length, 2);
  assert.equal(items[0].category, 'Alimentación');
  assert.equal(items[0].percentage, 75);
  assert.equal(items[1].category, 'Transporte');
  assert.equal(items[1].percentage, 25);
});

test('computeDailyCumulativeExpenses computes running total for current month', () => {
  const series = computeDailyCumulativeExpenses(SAMPLE_TXS, REF);
  assert.equal(series.length, 20);
  assert.equal(series[4].cumulativeExpense, 300); // Dec 5
  assert.equal(series[11].cumulativeExpense, 400); // Dec 12
  assert.equal(series[19].cumulativeExpense, 400); // Dec 20
});
