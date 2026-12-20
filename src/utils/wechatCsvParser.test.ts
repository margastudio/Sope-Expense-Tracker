import test from 'node:test';
import assert from 'node:assert/strict';
import type { Transaction } from '../types/finance';
import {
  categorizeWeChatTransaction,
  cleanWeChatAmount,
  parseWeChatPayCsv,
} from './wechatCsvParser';

const CHINESE_WECHAT_CSV = `\uFEFF微信支付账单明细
微信昵称：[Marga]
起始时间：[2026-12-01 00:00:00] 终止时间：[2026-12-20 23:59:59]
导出类型：[全部]
----------------------微信支付账单明细列表--------------------
交易时间,交易类型,交易对方,商品,收/支,金额(元),支付方式,当前状态,交易单号,商户单号,备注
2026-12-18 12:30:05,商户消费,美团外卖,午餐外卖,支出,¥48.50,零钱,支付成功,4200001001,M1001,/
2026-12-17 09:15:20,商户消费,滴滴出行,快车行程,支出,"¥1,025.00",招商银行,支付成功,4200001002,M1002,/
2026-12-16 20:00:00,商户消费,淘宝网,设计书籍,支出,¥120.00,零钱,支付成功,4200001003,M1003,/
2026-12-15 15:00:00,转账,EcoBeauty Studio,设计尾款,收入,¥3200.00,/,已收钱,4200001004,M1004,/
2026-12-14 10:00:00,零钱提现,零钱通,转入,/,¥500.00,零钱,支付成功,4200001005,M1005,/
`;

const ENGLISH_WECHAT_CSV = `WeChat Pay Statement
Export range: 2026-12-01 to 2026-12-20
Transaction Time,Type,Counterparty,Product,Income/Expense,Amount,Payment Method,Status,Transaction ID
2026-12-19 18:10:00,Payment,Meituan,Dinner order,Expense,$65.20,Balance,Paid,EN-9001
2026-12-19 08:40:00,Payment,Shanghai Metro,Subway ride,Expense,¥4.00,Balance,Paid,EN-9002
2026-12-18 22:00:00,Payment,Pinduoduo,Desk lamp,Expense,¥89.00,Balance,Paid,EN-9003
`;

test('cleanWeChatAmount strips currency symbols, commas, and whitespace', () => {
  assert.equal(cleanWeChatAmount('¥1,250.50'), 1250.5);
  assert.equal(cleanWeChatAmount('  $ 42.3元 '), 42.3);
  assert.equal(cleanWeChatAmount('￥99'), 99);
});

test('categorizeWeChatTransaction maps common merchants accurately', () => {
  assert.deepEqual(categorizeWeChatTransaction('Meituan', 'Lunch', 'gasto'), {
    categoryGroup: 'PERSONAL',
    categoryName: 'Alimentación',
  });
  assert.deepEqual(categorizeWeChatTransaction('Didi Chuxing', 'Ride', 'gasto'), {
    categoryGroup: 'PERSONAL',
    categoryName: 'Transporte',
  });
  assert.deepEqual(categorizeWeChatTransaction('Taobao', 'Jacket', 'gasto'), {
    categoryGroup: 'PERSONAL',
    categoryName: 'Compras personales',
  });
});

test('parseWeChatPayCsv skips Chinese banner rows, parses amounts, ignores neutral rows, and detects duplicates', () => {
  const existing: Transaction[] = [
    {
      id: 'tx-prev',
      description: 'Prev Didi',
      amount: 1025,
      currency: 'CNY',
      categoryGroup: 'PERSONAL',
      categoryName: 'Transporte',
      date: '2026-12-17',
      accountId: 'acc-alipay',
      type: 'gasto',
      status: 'pagado',
      exchangeRateToCNY: 1,
      amountCNY: 1025,
      externalId: '4200001002',
    },
  ];

  const result = parseWeChatPayCsv(CHINESE_WECHAT_CSV, existing);
  assert.equal(result.ok, true);
  assert.equal(result.totalDetected, 5);
  assert.equal(result.newCount, 3);
  assert.equal(result.duplicateCount, 1);
  assert.equal(result.ignoredCount, 1);

  const meituan = result.rows.find((r) => r.transactionId === '4200001001');
  assert.ok(meituan);
  assert.equal(meituan.amount, 48.5);
  assert.equal(meituan.categoryName, 'Alimentación');
  assert.equal(meituan.isDuplicate, false);

  const didi = result.rows.find((r) => r.transactionId === '4200001002');
  assert.ok(didi);
  assert.equal(didi.amount, 1025);
  assert.equal(didi.isDuplicate, true);

  const income = result.rows.find((r) => r.transactionId === '4200001004');
  assert.ok(income);
  assert.equal(income.type, 'ingreso');
  assert.equal(income.amount, 3200);
});

test('parseWeChatPayCsv supports English headers and detects duplicates via notes marker', () => {
  const existing: Transaction[] = [
    {
      id: 'tx-old-note',
      description: 'Old Metro',
      amount: 4,
      currency: 'CNY',
      categoryGroup: 'PERSONAL',
      categoryName: 'Transporte',
      date: '2026-12-19',
      accountId: 'acc-alipay',
      type: 'gasto',
      status: 'pagado',
      exchangeRateToCNY: 1,
      amountCNY: 4,
      notes: 'Importado [WX:EN-9002]',
    },
  ];

  const result = parseWeChatPayCsv(ENGLISH_WECHAT_CSV, existing);
  assert.equal(result.ok, true);
  assert.equal(result.newCount, 2);
  assert.equal(result.duplicateCount, 1);
  const pdd = result.rows.find((r) => r.transactionId === 'EN-9003');
  assert.ok(pdd);
  assert.equal(pdd.categoryName, 'Compras personales');
});
