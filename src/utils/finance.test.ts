import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSafeToSpend,
  calculateRunway,
  convertCurrency,
  calculateFreelanceScenarios,
  calculateNetWorthBreakdown,
  DEFAULT_EXCHANGE_RATES,
} from './finance.ts';
import { PlannedCommitment, FreelanceProject, SavingVault } from '../types/finance.ts';

test('convertCurrency converts accurately between CNY, USD and ARS', () => {
  // USD to CNY
  const cnyFromUsd = convertCurrency(100, 'USD', 'CNY', DEFAULT_EXCHANGE_RATES);
  assert.equal(cnyFromUsd, 724);

  // ARS to CNY
  const cnyFromArs = convertCurrency(1450, 'ARS', 'CNY', DEFAULT_EXCHANGE_RATES);
  assert.equal(cnyFromArs, 10);

  // Same currency
  assert.equal(convertCurrency(500, 'CNY', 'CNY'), 500);
});

test('calculateSafeToSpend matches exact user initial figures (¥10,000 liquid, ¥8,957 commitments => ¥1,043 safe)', () => {
  const initialCommitments: PlannedCommitment[] = [
    { id: '1', concept: 'Deuda UDE', amountCNY: 4729, status: 'Pendiente de pago', categoryGroup: 'EDUCACIÓN' },
    { id: '2', concept: 'Aplicación Tsinghua', amountCNY: 800, status: 'Previsto', categoryGroup: 'EDUCACIÓN' },
    { id: '3', concept: 'Contra anual', amountCNY: 1000, status: 'Previsto', categoryGroup: 'TRABAJO' },
    { id: '4', concept: 'Alquiler diciembre', amountCNY: 1000, status: 'Pendiente de pago', categoryGroup: 'VIVIENDA' },
    { id: '5', concept: 'Vacunas del perro', amountCNY: 258, status: 'Previsto', categoryGroup: 'MASCOTA' },
    { id: '6', concept: 'Wi-Fi y datos', amountCNY: 180, status: 'Previsto', categoryGroup: 'VIVIENDA' },
    { id: '7', concept: 'Certificado médico y estudios', amountCNY: 800, status: 'Previsto', categoryGroup: 'PERSONAL' },
    { id: '8', concept: 'Dispenser para el perro', amountCNY: 50, status: 'Previsto', categoryGroup: 'MASCOTA' },
    { id: '9', concept: 'Alimento del perro', amountCNY: 140, status: 'Previsto', categoryGroup: 'MASCOTA' },
  ];

  const result = calculateSafeToSpend(10000, initialCommitments, 0);

  assert.equal(result.totalLiquidAvailable, 10000);
  assert.equal(result.totalCommitted, 8957);
  assert.equal(result.safeToSpend, 1043);
  assert.equal(result.isDeficit, false);
  assert.ok(result.dailyAllowance > 0);
  assert.ok(result.weeklyAllowance > 0);
});

test('calculateSafeToSpend flags critical status when safe balance is under 500 or negative', () => {
  const commitments: PlannedCommitment[] = [
    { id: '1', concept: 'Gasto pesado', amountCNY: 9800, status: 'Pendiente de pago', categoryGroup: 'PERSONAL' },
  ];
  const result = calculateSafeToSpend(10000, commitments, 0);
  assert.equal(result.safeToSpend, 200);
  assert.equal(result.statusLevel, 'critical');
});

test('calculateRunway calculates days and months accurately', () => {
  const { days, months } = calculateRunway(10000, 5000);
  assert.equal(months, 2);
  assert.equal(days, 60);
});

test('calculateFreelanceScenarios does NOT add potential or uncollected projects to liquid available in conservative scenario', () => {
  const projects: FreelanceProject[] = [
    {
      id: 'p1',
      client: 'Marga Studio',
      service: 'Diseño UX/UI',
      agreedAmount: 8500,
      currency: 'CNY',
      deliveryDate: '2026-11-28',
      paymentDate: '2026-12-05',
      status: 'en_proceso',
      associatedExpenses: 300,
      exchangeRateToCNY: 1,
    },
    {
      id: 'p2',
      client: 'Tech Client',
      service: 'Diseño web',
      agreedAmount: 1000,
      currency: 'USD',
      deliveryDate: '2026-12-15',
      paymentDate: '2026-12-20',
      status: 'potencial',
      associatedExpenses: 0,
      exchangeRateToCNY: 7.24,
    },
  ];

  const { conservador, realista, optimista } = calculateFreelanceScenarios(
    10000,
    8957,
    projects,
    DEFAULT_EXCHANGE_RATES
  );

  // Conservador adds 0 incoming freelance
  assert.equal(conservador.incoming, 0);
  assert.equal(conservador.projectedLiquidity, 1043);

  // Realista adds only en_proceso (8500 - 300 = 8200)
  assert.equal(realista.incoming, 8200);
  assert.equal(realista.projectedLiquidity, 9243);

  // Optimista adds en_proceso (8200) + potencial (1000 * 7.24 = 7240) = 15440
  assert.equal(optimista.incoming, 15440);
  assert.equal(optimista.projectedLiquidity, 16483);
});

test('calculateNetWorthBreakdown consolidates liquid assets, multi-currency savings, and debts accurately', () => {
  const savings: SavingVault[] = [
    {
      id: 's1',
      name: 'Reserva CNY',
      category: 'emergencia',
      currency: 'CNY',
      balance: 2000,
      location: 'Alipay Yu\'e Bao',
      updatedAt: '2026-12-03',
    },
    {
      id: 's2',
      name: 'Reserva USD',
      category: 'largo_plazo',
      currency: 'USD',
      balance: 100,
      location: 'Wise Jar',
      updatedAt: '2026-12-03',
    },
  ];

  const breakdown = calculateNetWorthBreakdown(10000, savings, 4729, DEFAULT_EXCHANGE_RATES);
  assert.equal(breakdown.liquidAssetsCNY, 10000);
  assert.equal(breakdown.savingsTotalCNY, 2724);
  assert.equal(breakdown.grossAssetsCNY, 12724);
  assert.equal(breakdown.totalDebtsCNY, 4729);
  assert.equal(breakdown.netWorthCNY, 7995);
  assert.equal(breakdown.savingsRatioPercent, 21);
});

