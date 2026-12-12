import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import {
  ALLOWED_CATEGORY_GROUPS,
  ALLOWED_CURRENCIES,
  ALLOWED_STATUSES,
  ALLOWED_TRANSACTION_TYPES,
  FinanceValidationError,
  SopeFinanceService,
} from './financeService.js';

function requireUserAndScope(
  authInfo: AuthInfo | undefined,
  requiredScope: 'mcp:read' | 'mcp:write'
): string {
  const userId = authInfo?.extra?.userId;
  if (typeof userId !== 'string' || !userId) {
    throw new FinanceValidationError('Sesión OAuth inválida: identidad de usuario ausente.', 401);
  }
  const scopes = authInfo?.scopes || [];
  if (!scopes.includes(requiredScope)) {
    throw new FinanceValidationError(
      `Permiso insuficiente: se requiere el scope '${requiredScope}'.`,
      403
    );
  }
  return userId;
}

function toMcpError(err: unknown) {
  const message =
    err instanceof FinanceValidationError
      ? err.message
      : err instanceof Error
      ? err.message
      : 'Error inesperado procesando la solicitud en Sope.';

  return {
    isError: true,
    content: [{ type: 'text' as const, text: `Error: ${message}` }],
  };
}

export function createSopeMcpServer(financeService: SopeFinanceService): McpServer {
  const server = new McpServer({
    name: 'sope-finance-mcp',
    version: '1.0.0',
  });

  // 1. listarMovimientos
  server.registerTool(
    'listarMovimientos',
    {
      title: 'Listar movimientos de Sope',
      description:
        'Consulta los movimientos recientes (gastos, ingresos, etc.) del usuario autenticado en Sope Finance.',
      inputSchema: {
        limit: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe('Cantidad máxima de movimientos a devolver (1 a 50, por defecto 20).'),
        type: z
          .enum([...ALLOWED_TRANSACTION_TYPES, 'todos'])
          .optional()
          .describe('Filtrar por tipo de movimiento o "todos".'),
        currency: z
          .enum(ALLOWED_CURRENCIES)
          .optional()
          .describe('Filtrar por moneda: CNY, USD o ARS.'),
        date_from: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe('Fecha inicial YYYY-MM-DD.'),
        date_to: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe('Fecha final YYYY-MM-DD.'),
        category_group: z
          .enum(ALLOWED_CATEGORY_GROUPS)
          .optional()
          .describe('Grupo de categoría: PERSONAL, VIVIENDA, EDUCACIÓN, TRABAJO, MASCOTA o VIAJES.'),
        account_id: z
          .string()
          .min(1)
          .max(100)
          .optional()
          .describe('ID de cuenta del usuario para filtrar movimientos.'),
      },
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async (args, extra) => {
      try {
        const userId = requireUserAndScope(extra.authInfo, 'mcp:read');
        const result = await financeService.listarMovimientos(userId, args);
        const summaryLines =
          result.movimientos.length === 0
            ? 'No se encontraron movimientos con los filtros indicados.'
            : result.movimientos
                .map(
                  (m) =>
                    `• [${m.date}] ${m.type.toUpperCase()} ${m.description}: ${m.amount} ${m.currency} (≈ ¥${m.amount_cny} CNY) · ${m.category_group}/${m.category_name} · ${m.status}`
                )
                .join('\n');

        return {
          content: [
            {
              type: 'text' as const,
              text: `Movimientos (${result.count}, total neto listado ¥${result.total_cny} CNY):\n${summaryLines}`,
            },
          ],
          structuredContent: result,
        };
      } catch (err) {
        return toMcpError(err);
      }
    }
  );

  // 2. registrarGasto
  server.registerTool(
    'registrarGasto',
    {
      title: 'Registrar gasto en Sope',
      description:
        'Registra un nuevo gasto para el usuario autenticado en Sope Finance con validación de moneda, cuenta e idempotencia.',
      inputSchema: {
        description: z
          .string()
          .trim()
          .min(1)
          .max(200)
          .describe('Descripción breve del gasto (ej. "Café en Shanghai").'),
        amount: z
          .number()
          .positive()
          .max(100_000_000)
          .describe('Importe positivo del gasto en su moneda original.'),
        currency: z
          .enum(ALLOWED_CURRENCIES)
          .default('CNY')
          .describe('Moneda permitida: CNY, USD o ARS.'),
        category_group: z
          .enum(ALLOWED_CATEGORY_GROUPS)
          .default('PERSONAL')
          .describe('Grupo presupuestario: PERSONAL, VIVIENDA, EDUCACIÓN, TRABAJO, MASCOTA o VIAJES.'),
        category_name: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .default('Otros')
          .describe('Subcategoría del gasto (ej. Alimentación, Transporte, Alquiler).'),
        account_id: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .optional()
          .describe('ID de cuenta propia del usuario. Si se omite, usa su cuenta líquida principal.'),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe('Fecha del gasto YYYY-MM-DD (por defecto hoy).'),
        status: z
          .enum(ALLOWED_STATUSES)
          .default('pagado')
          .describe('Estado del gasto: pagado o pendiente.'),
        notes: z.string().trim().max(500).optional().describe('Notas opcionales.'),
        exchange_rate_to_cny: z
          .number()
          .positive()
          .optional()
          .describe('Tipo de cambio explícito hacia CNY si la moneda no es CNY.'),
        idempotency_key: z
          .string()
          .trim()
          .min(1)
          .max(128)
          .optional()
          .describe('Clave única opcional para evitar registros dobles ante reintentos.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async (args, extra) => {
      try {
        const userId = requireUserAndScope(extra.authInfo, 'mcp:write');
        const result = await financeService.registrarMovimiento(userId, 'gasto', {
          ...args,
          source: 'chatgpt_mcp',
        });
        const tx = result.transaction;
        const prefix = result.idempotent_replay
          ? 'Gasto ya registrado previamente (idempotente)'
          : result.duplicate_prevented
          ? 'Se evitó un duplicado reciente y se devolvió el gasto existente'
          : 'Gasto registrado correctamente';

        return {
          content: [
            {
              type: 'text' as const,
              text: `${prefix}: ${tx.description} · ${tx.amount} ${tx.currency} (≈ ¥${tx.amount_cny} CNY, TC ${tx.exchange_rate_to_cny}) el ${tx.date} en ${tx.account_id}.`,
            },
          ],
          structuredContent: result,
        };
      } catch (err) {
        return toMcpError(err);
      }
    }
  );

  // 3. registrarIngreso
  server.registerTool(
    'registrarIngreso',
    {
      title: 'Registrar ingreso en Sope',
      description:
        'Registra un ingreso cobrado o pendiente para el usuario autenticado en Sope Finance.',
      inputSchema: {
        description: z
          .string()
          .trim()
          .min(1)
          .max(200)
          .describe('Descripción breve del ingreso (ej. "Cobro diseño UX Marga Studio").'),
        amount: z
          .number()
          .positive()
          .max(100_000_000)
          .describe('Importe positivo del ingreso en su moneda original.'),
        currency: z
          .enum(ALLOWED_CURRENCIES)
          .default('CNY')
          .describe('Moneda permitida: CNY, USD o ARS.'),
        category_group: z
          .enum(ALLOWED_CATEGORY_GROUPS)
          .default('TRABAJO')
          .describe('Grupo del ingreso (por defecto TRABAJO).'),
        category_name: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .default('Otros trabajos freelance')
          .describe('Fuente del ingreso (ej. Diseño UX/UI, Diseño web, Proyectos de Marga Studio).'),
        account_id: z
          .string()
          .trim()
          .min(1)
          .max(100)
          .optional()
          .describe('ID de cuenta propia del usuario. Si se omite, usa su cuenta líquida principal.'),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .optional()
          .describe('Fecha del ingreso YYYY-MM-DD (por defecto hoy).'),
        status: z
          .enum(ALLOWED_STATUSES)
          .default('pagado')
          .describe('Estado del cobro: pagado (cobrado) o pendiente.'),
        notes: z.string().trim().max(500).optional().describe('Notas opcionales.'),
        exchange_rate_to_cny: z
          .number()
          .positive()
          .optional()
          .describe('Tipo de cambio explícito hacia CNY si la moneda no es CNY.'),
        idempotency_key: z
          .string()
          .trim()
          .min(1)
          .max(128)
          .optional()
          .describe('Clave única opcional para evitar registros dobles ante reintentos.'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
      },
    },
    async (args, extra) => {
      try {
        const userId = requireUserAndScope(extra.authInfo, 'mcp:write');
        const result = await financeService.registrarMovimiento(userId, 'ingreso', {
          ...args,
          source: 'chatgpt_mcp',
        });
        const tx = result.transaction;
        const prefix = result.idempotent_replay
          ? 'Ingreso ya registrado previamente (idempotente)'
          : result.duplicate_prevented
          ? 'Se evitó un duplicado reciente y se devolvió el ingreso existente'
          : 'Ingreso registrado correctamente';

        return {
          content: [
            {
              type: 'text' as const,
              text: `${prefix}: ${tx.description} · +${tx.amount} ${tx.currency} (≈ ¥${tx.amount_cny} CNY, TC ${tx.exchange_rate_to_cny}) el ${tx.date} en ${tx.account_id}.`,
            },
          ],
          structuredContent: result,
        };
      } catch (err) {
        return toMcpError(err);
      }
    }
  );

  return server;
}
