import {
  Currency,
  ExchangeRates,
  FreelanceProject,
  PlannedCommitment,
  SavingVault,
} from '../types/finance';

export const DEFAULT_EXCHANGE_RATES: ExchangeRates = {
  USD_TO_CNY: 7.24,
  CNY_TO_ARS: 145.0,
  ARS_TO_CNY: 1 / 145.0,
};

/**
 * Convierte cualquier importe entre CNY, USD y ARS.
 */
export function convertCurrency(
  amount: number,
  from: Currency,
  to: Currency,
  rates: ExchangeRates = DEFAULT_EXCHANGE_RATES
): number {
  if (amount === 0 || from === to) return amount;

  // 1. Convertir primero a CNY (moneda base del sistema)
  let amountInCNY = amount;
  if (from === 'USD') {
    amountInCNY = amount * rates.USD_TO_CNY;
  } else if (from === 'ARS') {
    amountInCNY = amount * rates.ARS_TO_CNY;
  }

  // 2. Si el destino es CNY, devolver redondeado a 2 decimales
  if (to === 'CNY') {
    return Math.round(amountInCNY * 100) / 100;
  }

  // 3. Convertir de CNY al destino
  let result = amountInCNY;
  if (to === 'USD') {
    result = amountInCNY / rates.USD_TO_CNY;
  } else if (to === 'ARS') {
    result = amountInCNY * rates.CNY_TO_ARS;
  }

  return Math.round(result * 100) / 100;
}

export interface SafeToSpendResult {
  safeToSpend: number;
  totalLiquidAvailable: number;
  totalCommitted: number;
  dailyAllowance: number;
  weeklyAllowance: number;
  isDeficit: boolean;
  statusLevel: 'healthy' | 'caution' | 'critical';
  percentageCommitted: number;
}

/**
 * Calcula SAFE TO SPEND de manera estricta y transparente.
 * No confunde saldo bancario con dinero disponible para gastar.
 */
export function calculateSafeToSpend(
  liquidBalanceCNY: number,
  commitments: PlannedCommitment[],
  activePendingTransactionsCNY: number = 0
): SafeToSpendResult {
  // Suma de obligaciones pendientes y previstas (excluye pagadas)
  const totalCommitted = commitments.reduce((sum, item) => {
    if (item.status === 'Pagado') return sum;
    return sum + item.amountCNY;
  }, 0) + activePendingTransactionsCNY;

  const safeToSpend = Math.round((liquidBalanceCNY - totalCommitted) * 100) / 100;
  const isDeficit = safeToSpend < 0;

  // Tasas de gasto diario y semanal basadas en el dinero realmente libre
  const dailyAllowance = safeToSpend > 0 ? Math.round((safeToSpend / 30) * 100) / 100 : 0;
  const weeklyAllowance = safeToSpend > 0 ? Math.round((safeToSpend / 4.3) * 100) / 100 : 0;

  const percentageCommitted = liquidBalanceCNY > 0
    ? Math.min(100, Math.round((totalCommitted / liquidBalanceCNY) * 100))
    : 100;

  let statusLevel: 'healthy' | 'caution' | 'critical' = 'healthy';
  if (isDeficit || safeToSpend < 500) {
    statusLevel = 'critical';
  } else if (percentageCommitted > 75 || safeToSpend < 1500) {
    statusLevel = 'caution';
  }

  return {
    safeToSpend,
    totalLiquidAvailable: Math.round(liquidBalanceCNY * 100) / 100,
    totalCommitted: Math.round(totalCommitted * 100) / 100,
    dailyAllowance,
    weeklyAllowance,
    isDeficit,
    statusLevel,
    percentageCommitted,
  };
}

/**
 * Simulación de Runway: ¿cuántos días / meses puedo vivir con mi dinero actual?
 */
export function calculateRunway(
  liquidBalanceCNY: number,
  monthlyBurnRateCNY: number
): { days: number; months: number } {
  if (monthlyBurnRateCNY <= 0) return { days: 999, months: 36 };
  if (liquidBalanceCNY <= 0) return { days: 0, months: 0 };

  const months = Math.round((liquidBalanceCNY / monthlyBurnRateCNY) * 10) / 10;
  const days = Math.round((liquidBalanceCNY / (monthlyBurnRateCNY / 30)));
  return { days, months };
}

/**
 * Escenarios para simulación financiera con proyectos freelance
 */
export function calculateFreelanceScenarios(
  liquidBalanceCNY: number,
  monthlyExpensesCNY: number,
  projects: FreelanceProject[],
  rates: ExchangeRates = DEFAULT_EXCHANGE_RATES
) {
  // Solo los efectivamente cobrados ya están reflejados en cuentas líquidas
  // Calculamos los ingresos por entrar según escenario:
  let confirmedIncomingCNY = 0;
  let inProgressIncomingCNY = 0;
  let potentialIncomingCNY = 0;

  for (const p of projects) {
    const netAmount = p.agreedAmount - p.associatedExpenses;
    const netCNY = convertCurrency(netAmount, p.currency, 'CNY', rates);

    if (p.status === 'cobrado') {
      // Ya cobrado
      continue;
    } else if (p.status === 'entregado' || p.status === 'en_proceso' || p.status === 'confirmado') {
      inProgressIncomingCNY += netCNY;
    } else if (p.status === 'potencial') {
      potentialIncomingCNY += netCNY;
    }
  }

  // Escenario Conservador: No entra ningún freelance nuevo, solo lo que ya hay en mano
  const conservador = {
    incoming: 0,
    projectedLiquidity: Math.round((liquidBalanceCNY - monthlyExpensesCNY) * 100) / 100,
    runwayDays: calculateRunway(liquidBalanceCNY, monthlyExpensesCNY).days,
  };

  // Escenario Realista: Entran los proyectos confirmados y en proceso
  const realistaTotal = liquidBalanceCNY + inProgressIncomingCNY;
  const realista = {
    incoming: Math.round(inProgressIncomingCNY * 100) / 100,
    projectedLiquidity: Math.round((realistaTotal - monthlyExpensesCNY) * 100) / 100,
    runwayDays: calculateRunway(realistaTotal, monthlyExpensesCNY).days,
  };

  // Escenario Optimista: Entran confirmados + en proceso + potenciales
  const optimistaTotal = liquidBalanceCNY + inProgressIncomingCNY + potentialIncomingCNY;
  const optimista = {
    incoming: Math.round((inProgressIncomingCNY + potentialIncomingCNY) * 100) / 100,
    projectedLiquidity: Math.round((optimistaTotal - monthlyExpensesCNY) * 100) / 100,
    runwayDays: calculateRunway(optimistaTotal, monthlyExpensesCNY).days,
  };

  return { conservador, realista, optimista };
}

export interface NetWorthBreakdown {
  liquidAssetsCNY: number;
  savingsTotalCNY: number;
  grossAssetsCNY: number;
  totalDebtsCNY: number;
  netWorthCNY: number;
  savingsRatioPercent: number;
}

/**
 * Calcula el Patrimonio Neto consolidado en CNY separando liquidez operativa,
 * reservas de ahorro y pasivos/deudas pendientes.
 */
export function calculateNetWorthBreakdown(
  liquidAssetsCNY: number,
  savings: SavingVault[],
  totalDebtsCNY: number,
  rates: ExchangeRates = DEFAULT_EXCHANGE_RATES
): NetWorthBreakdown {
  const savingsTotalCNY = savings.reduce((sum, vault) => {
    return sum + convertCurrency(vault.balance, vault.currency, 'CNY', rates);
  }, 0);

  const roundedLiquid = Math.round(liquidAssetsCNY * 100) / 100;
  const roundedSavings = Math.round(savingsTotalCNY * 100) / 100;
  const grossAssetsCNY = Math.round((roundedLiquid + roundedSavings) * 100) / 100;
  const roundedDebts = Math.round(totalDebtsCNY * 100) / 100;
  const netWorthCNY = Math.round((grossAssetsCNY - roundedDebts) * 100) / 100;
  const savingsRatioPercent =
    grossAssetsCNY > 0 ? Math.round((roundedSavings / grossAssetsCNY) * 100) : 0;

  return {
    liquidAssetsCNY: roundedLiquid,
    savingsTotalCNY: roundedSavings,
    grossAssetsCNY,
    totalDebtsCNY: roundedDebts,
    netWorthCNY,
    savingsRatioPercent,
  };
}

/**
 * Formateo monetario elegante y legible
 */
export function formatMoney(amount: number, currency: Currency = 'CNY'): string {
  const symbol = currency === 'CNY' ? '¥' : currency === 'USD' ? '$' : 'ARS $';
  const formatted = Math.abs(amount).toLocaleString('es-ES', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}
