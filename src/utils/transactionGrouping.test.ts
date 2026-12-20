import test from 'node:test';
import assert from 'node:assert/strict';
import type { Transaction } from '../types/finance';
import {
  formatCompactMonthLabel,
  formatFullMonthLabel,
  getAvailableMonthOptions,
  getTransactionMonthKey,
  groupTransactionsByMonth,
  parseCollapsedMonths,
  UNKNOWN_MONTH_KEY,
} from './transactionGrouping';

function makeTx(overrides: Partial<Transaction> & { id: string; date: string }): Transaction {
  return {
    description: 'Movimiento',
    amount: 100,
    currency: 'CNY',
    categoryGroup: 'PERSONAL',
    categoryName: 'Alimentación',
    accountId: 'acc-alipay',
    type: 'gasto',
    status: 'pagado',
    exchangeRateToCNY: 1,
    amountCNY: overrides.amount ?? 100,
    ...overrides,
  };
}

test('getTransactionMonthKey normalizes valid dates and handles invalid dates', () => {
  assert.equal(getTransactionMonthKey('2026-12-03'), '2026-12');
  assert.equal(getTransactionMonthKey('2026-01-31 14:20:00'), '2026-01');
  assert.equal(getTransactionMonthKey('not-a-date'), UNKNOWN_MONTH_KEY);
  assert.equal(getTransactionMonthKey('2026-13-01'), UNKNOWN_MONTH_KEY);
});

test('groupTransactionsByMonth sorts months and transactions newest-first with accurate totals', () => {
  const sample: Transaction[] = [
    makeTx({ id: 'tx-1', date: '2026-11-05', amount: 200, type: 'gasto', status: 'pagado' }),
    makeTx({ id: 'tx-2', date: '2026-12-01', amount: 3000, type: 'ingreso', status: 'pagado' }),
    makeTx({ id: 'tx-3', date: '2026-12-15', amount: 450, type: 'gasto', status: 'pagado' }),
    makeTx({ id: 'tx-4', date: '2026-12-15', amount: 90, type: 'gasto', status: 'pendiente' }),
    makeTx({ id: 'tx-5', date: '2026-12-10', amount: 500, type: 'transferencia', status: 'pagado' }),
    makeTx({ id: 'tx-6', date: '2026-10-20', amount: 1000, type: 'pago_deuda', status: 'pagado' }),
    makeTx({ id: 'tx-7', date: 'invalid', amount: 50, type: 'gasto', status: 'pagado' }),
  ];

  const groups = groupTransactionsByMonth(sample);
  assert.deepEqual(
    groups.map((g) => g.monthKey),
    ['2026-12', '2026-11', '2026-10', UNKNOWN_MONTH_KEY]
  );

  // December ordering: Dec 15 before Dec 10 before Dec 1
  const dec = groups[0];
  assert.equal(dec.label, 'Diciembre 2026');
  assert.equal(dec.shortLabel, 'Dic 26');
  assert.equal(dec.count, 4);
  assert.equal(dec.pendingCount, 1);
  assert.equal(dec.incomeCNY, 3000);
  assert.equal(dec.expensesCNY, 450); // excludes pending & transferencia
  assert.equal(dec.netBalanceCNY, 2550);
  assert.deepEqual(
    dec.transactions.map((t) => t.date),
    ['2026-12-15', '2026-12-15', '2026-12-10', '2026-12-01']
  );

  // October debt payment counts as expense
  const oct = groups[2];
  assert.equal(oct.expensesCNY, 1000);
  assert.equal(oct.netBalanceCNY, -1000);
});

test('groupTransactionsByMonth filters strictly by monthFilter and lists month options', () => {
  const sample: Transaction[] = [
    makeTx({ id: 'tx-a', date: '2026-12-02', amount: 120 }),
    makeTx({ id: 'tx-b', date: '2026-11-18', amount: 300 }),
    makeTx({ id: 'tx-c', date: '2026-11-03', amount: 80 }),
  ];

  const filtered = groupTransactionsByMonth(sample, '2026-11');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].monthKey, '2026-11');
  assert.equal(filtered[0].count, 2);

  const options = getAvailableMonthOptions(sample);
  assert.deepEqual(options, [
    { monthKey: '2026-12', label: 'Diciembre 2026', shortLabel: 'Dic 26', count: 1 },
    { monthKey: '2026-11', label: 'Noviembre 2026', shortLabel: 'Nov 26', count: 2 },
  ]);

  assert.equal(formatFullMonthLabel('2026-03'), 'Marzo 2026');
  assert.equal(formatCompactMonthLabel('2026-03'), 'Mar 26');
});

test('parseCollapsedMonths handles corrupt or non-array localStorage payloads', () => {
  assert.deepEqual(parseCollapsedMonths(null), []);
  assert.deepEqual(parseCollapsedMonths('not json'), []);
  assert.deepEqual(parseCollapsedMonths('{"a":1}'), []);
  assert.deepEqual(parseCollapsedMonths('["2026-11", 42, "2026-10"]'), ['2026-11', '2026-10']);
});
