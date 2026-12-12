import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapAppAccountToDb,
  mapAppTransactionToDb,
  mapDbAccountToApp,
  mapDbTransactionToApp,
  mergeTransactionsUnique,
  scopeUserRecordId,
} from './supabaseFinanceSync';
import type { ExchangeRates } from '../types/finance';

const RATES: ExchangeRates = {
  USD_TO_CNY: 7.24,
  CNY_TO_ARS: 145,
  ARS_TO_CNY: 1 / 145,
};

test('Supabase mappers preserve account and transaction fields accurately', () => {
  const userId = '11111111-1111-4111-8111-111111111111';
  const appAcc = mapDbAccountToApp({
    id: 'acc-11111111-alipay',
    name: 'Alipay',
    type: 'digital_wallet',
    currency: 'CNY',
    balance: '10000.50',
    is_liquid: true,
    institution: 'Ant Group',
  });

  assert.equal(appAcc.balance, 10000.5);
  assert.equal(appAcc.isLiquid, true);
  assert.equal(appAcc.institution, 'Ant Group');

  const dbAcc = mapAppAccountToDb(userId, appAcc);
  assert.equal(dbAcc.user_id, userId);
  assert.equal(dbAcc.is_liquid, true);

  const tx = mapDbTransactionToApp(
    {
      id: 'tx-1',
      description: 'Compra en supermercado',
      amount: '500',
      currency: 'CNY',
      category_group: 'PERSONAL',
      category_name: 'Alimentación',
      date: '2026-12-12',
      account_id: 'acc-11111111-alipay',
      type: 'gasto',
      status: 'pagado',
    },
    RATES
  );

  assert.equal(tx.amount, 500);
  assert.equal(tx.amountCNY, 500);
  assert.equal(tx.exchangeRateToCNY, 1);

  const dbTx = mapAppTransactionToDb(userId, tx);
  assert.equal(dbTx.user_id, userId);
  assert.equal(dbTx.idempotency_key, 'web:tx-1');
  assert.equal(dbTx.source, 'app_web');
});

test('mergeTransactionsUnique deduplicates by ID and sorts newest first', () => {
  const merged = mergeTransactionsUnique(
    [
      {
        id: 'tx-2',
        description: 'Nuevo',
        amount: 500,
        currency: 'CNY',
        categoryGroup: 'PERSONAL',
        categoryName: 'Alimentación',
        date: '2026-12-12',
        accountId: 'acc-1',
        type: 'gasto',
        status: 'pagado',
        exchangeRateToCNY: 1,
        amountCNY: 500,
      },
    ],
    [
      {
        id: 'tx-2',
        description: 'Viejo duplicado',
        amount: 500,
        currency: 'CNY',
        categoryGroup: 'PERSONAL',
        categoryName: 'Alimentación',
        date: '2026-12-12',
        accountId: 'acc-1',
        type: 'gasto',
        status: 'pagado',
        exchangeRateToCNY: 1,
        amountCNY: 500,
      },
      {
        id: 'tx-1',
        description: 'Anterior',
        amount: 100,
        currency: 'CNY',
        categoryGroup: 'PERSONAL',
        categoryName: 'Otros',
        date: '2026-12-01',
        accountId: 'acc-1',
        type: 'gasto',
        status: 'pagado',
        exchangeRateToCNY: 1,
        amountCNY: 100,
      },
    ]
  );

  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 'tx-2');
  assert.equal(merged[0].description, 'Nuevo');
  assert.equal(scopeUserRecordId('11111111-aaaa', 'acc-alipay'), 'acc-11111111-acc-alipay');
});
