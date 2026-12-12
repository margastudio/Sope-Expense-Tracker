import { GoogleGenAI, Type, type FunctionDeclaration } from '@google/genai';
import {
  ALLOWED_CATEGORY_GROUPS,
  ALLOWED_CURRENCIES,
  ALLOWED_TRANSACTION_TYPES,
  type AllowedCurrency,
  type CategoryGroup,
  type RegisterMovementInput,
  type TransactionStatus,
  type TransactionType,
} from './financeService.js';

export const GEMINI_MODEL = 'gemini-4-hydrogen';

export class GeminiServiceError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'GeminiServiceError';
    this.statusCode = statusCode;
  }
}

export interface GeminiContextAccount {
  id: string;
  name: string;
  currency: string;
  type?: string;
}

export interface GeminiContextCategory {
  group: string;
  name: string;
  subcategories?: string[];
}

export interface GeminiContextEntity {
  id: string;
  name: string;
  currency?: string;
}

export interface GeminiCommandRequest {
  message: string;
  todayDate?: string;
  accounts?: GeminiContextAccount[];
  categories?: GeminiContextCategory[];
  debts?: GeminiContextEntity[];
  goals?: GeminiContextEntity[];
}

export interface ParsedGeminiMovement {
  kind: TransactionType;
  input: RegisterMovementInput;
}

export interface GeminiParseResult {
  reply: string;
  movements: ParsedGeminiMovement[];
}

export interface GeminiGenerator {
  generate(params: {
    systemInstruction: string;
    prompt: string;
  }): Promise<{
    text?: string;
    functionCalls?: Array<{
      name?: string;
      args?: Record<string, unknown>;
    }>;
  }>;
}

const registrarMovimientoDeclaration: FunctionDeclaration = {
  name: 'registrarMovimiento',
  description:
    'Registra un movimiento financiero real (gasto, ingreso, transferencia, pago de deuda o aporte a objetivo) en Sope a partir del mensaje de la usuaria.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      type: {
        type: Type.STRING,
        description:
          'Tipo exacto: gasto, ingreso, transferencia, pago_deuda o aporte_objetivo.',
      },
      description: {
        type: Type.STRING,
        description:
          'Descripción breve y clara en español del movimiento (ej: "Compra en supermercado", "Café", "Cobro diseño web").',
      },
      amount: {
        type: Type.NUMBER,
        description: 'Importe numérico positivo mayor a 0.',
      },
      currency: {
        type: Type.STRING,
        description:
          'Moneda: CNY, USD o ARS. Si la usuaria no menciona moneda explícitamente, usar CNY.',
      },
      category_group: {
        type: Type.STRING,
        description:
          'Uno de: PERSONAL, VIVIENDA, EDUCACIÓN, TRABAJO, MASCOTA, VIAJES.',
      },
      category_name: {
        type: Type.STRING,
        description:
          'Nombre de la categoría dentro del grupo (ej: Alimentación, Transporte, Compras personales, Entretenimiento, Salud, Alquiler, Servicios, Internet, Universidad, Software, Suscripciones, Diseño UX/UI, Diseño web, Otros trabajos freelance, Otros).',
      },
      account_id: {
        type: Type.STRING,
        description:
          'ID exacto de la cuenta mencionada o la cuenta líquida CNY más adecuada del listado disponible.',
      },
      target_account_id: {
        type: Type.STRING,
        description: 'Solo para transferencias: ID de la cuenta destino.',
      },
      related_debt_id: {
        type: Type.STRING,
        description: 'Solo para pago_deuda: ID de la deuda vinculada si aplica.',
      },
      related_goal_id: {
        type: Type.STRING,
        description: 'Solo para aporte_objetivo: ID del objetivo vinculado si aplica.',
      },
      date: {
        type: Type.STRING,
        description: 'Fecha en formato YYYY-MM-DD (usar la fecha actual si dice "hoy" o si no se indica fecha).',
      },
      status: {
        type: Type.STRING,
        description: 'pagado (por defecto) o pendiente.',
      },
      notes: {
        type: Type.STRING,
        description: 'Nota corta opcional con detalle adicional.',
      },
    },
    required: ['type', 'description', 'amount', 'currency', 'category_group', 'category_name', 'date'],
  },
};

export function createDefaultGeminiClient(): GeminiGenerator {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiServiceError(
      'GEMINI_API_KEY no está configurada en el servidor.',
      503
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  return {
    async generate({ systemInstruction, prompt }) {
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: [registrarMovimientoDeclaration] }],
        },
      });
      return {
        text: response.text,
        functionCalls: response.functionCalls,
      };
    },
  };
}

function normalizeCurrency(raw: unknown): AllowedCurrency {
  if (typeof raw === 'string') {
    const upper = raw.trim().toUpperCase() as AllowedCurrency;
    if (ALLOWED_CURRENCIES.includes(upper)) return upper;
  }
  return 'CNY';
}

function normalizeType(raw: unknown): TransactionType {
  if (typeof raw === 'string') {
    const clean = raw.trim().toLowerCase() as TransactionType;
    if (ALLOWED_TRANSACTION_TYPES.includes(clean)) return clean;
  }
  return 'gasto';
}

function normalizeGroup(raw: unknown, kind: TransactionType): CategoryGroup {
  if (typeof raw === 'string') {
    const upper = raw
      .trim()
      .toUpperCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const map: Record<string, CategoryGroup> = {
      PERSONAL: 'PERSONAL',
      VIVIENDA: 'VIVIENDA',
      EDUCACION: 'EDUCACIÓN',
      TRABAJO: 'TRABAJO',
      MASCOTA: 'MASCOTA',
      VIAJES: 'VIAJES',
    };
    if (map[upper] && ALLOWED_CATEGORY_GROUPS.includes(map[upper])) {
      return map[upper];
    }
  }
  if (kind === 'ingreso') return 'TRABAJO';
  if (kind === 'pago_deuda') return 'EDUCACIÓN';
  return 'PERSONAL';
}

function normalizeStatus(raw: unknown): TransactionStatus {
  return raw === 'pendiente' ? 'pendiente' : 'pagado';
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

function mapGeminiError(error: unknown): GeminiServiceError {
  if (error instanceof GeminiServiceError) return error;
  const errObj = error as { status?: number; message?: string };
  const message = errObj?.message || 'Error al comunicarse con Gemini';
  const status = typeof errObj?.status === 'number' ? errObj.status : 502;

  if (status === 400 || message.includes('API_KEY_INVALID')) {
    return new GeminiServiceError('La clave de Gemini API no es válida o la solicitud fue rechazada.', 400);
  }
  if (status === 403 || message.includes('PERMISSION_DENIED')) {
    return new GeminiServiceError('Permiso denegado en Gemini API. Verifica GEMINI_API_KEY.', 403);
  }
  if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
    return new GeminiServiceError('Límite de cuota de Gemini alcanzado temporalmente. Intenta nuevamente en unos segundos.', 429);
  }
  return new GeminiServiceError(`No se pudo procesar con Gemini: ${message}`, 502);
}

export async function parseFinancialCommandWithGemini(
  req: GeminiCommandRequest,
  generator?: GeminiGenerator
): Promise<GeminiParseResult> {
  const userMessage = (req.message || '').trim();
  if (!userMessage) {
    throw new GeminiServiceError('Escribe un gasto, ingreso o movimiento para que Gemini lo anote.', 400);
  }
  if (userMessage.length > 1000) {
    throw new GeminiServiceError('El mensaje es demasiado largo (máximo 1000 caracteres).', 400);
  }

  const today = isIsoDate(req.todayDate)
    ? req.todayDate.trim()
    : new Date().toISOString().slice(0, 10);

  const accountsContext = (req.accounts || []).slice(0, 20).map((a) => ({
    id: a.id,
    name: a.name,
    currency: a.currency,
  }));

  const categoriesContext = (req.categories || []).slice(0, 40).map((c) => ({
    group: c.group,
    name: c.name,
    subcategories: (c.subcategories || []).slice(0, 6),
  }));

  const debtsContext = (req.debts || []).slice(0, 10);
  const goalsContext = (req.goals || []).slice(0, 10);

  const systemInstruction = [
    'Eres el asistente financiero automático de Sope.',
    `Fecha actual: ${today}. Moneda base por defecto: CNY (¥).`,
    'Tu tarea es interpretar mensajes naturales en español (por ejemplo: "gasté 500 en supermercado", "cobré 200 USD de diseño", "pagué 45 de taxi con WeChat", "transferí 1000 de Alipay a ICBC") y llamar inmediatamente a la herramienta `registrarMovimiento` por cada movimiento real mencionado.',
    'Reglas estrictas:',
    '- Si el usuario reporta uno o más gastos, ingresos, transferencias, pagos de deuda o aportes a objetivos, llama a `registrarMovimiento` con los datos exactos (puedes emitir múltiples llamadas si menciona varios movimientos).',
    '- No inventes importes si el usuario no indicó ninguno; en ese caso responde brevemente pidiendo el importe sin llamar a `registrarMovimiento`.',
    '- Elige la cuenta (`account_id`) más coherente de la lista disponible (si no se menciona cuenta, usa la cuenta líquida en la moneda del movimiento, por ejemplo Alipay / WeChat Pay para CNY).',
    '- Para supermercado, comida o compras del súper usa `category_group: "PERSONAL"` y `category_name: "Alimentación"`.',
    '- Si el mensaje es solo una pregunta o saludo sin movimiento para anotar, responde brevemente en español.',
    `Cuentas disponibles: ${JSON.stringify(accountsContext)}`,
    `Categorías disponibles: ${JSON.stringify(categoriesContext)}`,
    debtsContext.length > 0 ? `Deudas disponibles: ${JSON.stringify(debtsContext)}` : '',
    goalsContext.length > 0 ? `Objetivos disponibles: ${JSON.stringify(goalsContext)}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const client = generator || createDefaultGeminiClient();

  let response: Awaited<ReturnType<GeminiGenerator['generate']>>;
  try {
    response = await client.generate({
      systemInstruction,
      prompt: userMessage,
    });
  } catch (err) {
    throw mapGeminiError(err);
  }

  const calls = (response.functionCalls || []).filter(
    (fc) => fc.name === 'registrarMovimiento' && fc.args && typeof fc.args === 'object'
  );

  const movements: ParsedGeminiMovement[] = [];
  for (const call of calls) {
    const args = call.args as Record<string, unknown>;
    const rawAmount = Number(args.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      continue;
    }

    const kind = normalizeType(args.type);
    const currency = normalizeCurrency(args.currency);
    const categoryGroup = normalizeGroup(args.category_group, kind);
    const description =
      typeof args.description === 'string' && args.description.trim()
        ? args.description.trim().slice(0, 200)
        : userMessage.slice(0, 200);
    const categoryName =
      typeof args.category_name === 'string' && args.category_name.trim()
        ? args.category_name.trim().slice(0, 80)
        : kind === 'ingreso'
        ? 'Otros trabajos freelance'
        : 'Otros';

    const matchedAccount =
      typeof args.account_id === 'string'
        ? accountsContext.find((a) => a.id === args.account_id)
        : undefined;
    const fallbackAccount =
      accountsContext.find((a) => a.currency === currency) || accountsContext[0];

    const date = isIsoDate(args.date) ? args.date.trim() : today;
    const status = normalizeStatus(args.status);

    movements.push({
      kind,
      input: {
        description,
        amount: Math.round(rawAmount * 100) / 100,
        currency,
        category_group: categoryGroup,
        category_name: categoryName,
        account_id: matchedAccount?.id || fallbackAccount?.id,
        target_account_id:
          kind === 'transferencia' && typeof args.target_account_id === 'string'
            ? args.target_account_id.trim()
            : undefined,
        related_debt_id:
          kind === 'pago_deuda' && typeof args.related_debt_id === 'string'
            ? args.related_debt_id.trim()
            : undefined,
        related_goal_id:
          kind === 'aporte_objetivo' && typeof args.related_goal_id === 'string'
            ? args.related_goal_id.trim()
            : undefined,
        date,
        status,
        notes:
          typeof args.notes === 'string' && args.notes.trim()
            ? args.notes.trim().slice(0, 500)
            : `Anotado con Gemini: "${userMessage.slice(0, 120)}"`,
        source: 'gemini_assistant',
      },
    });
  }

  if (movements.length > 0) {
    const summary = movements
      .map(
        (m) =>
          `${m.kind === 'ingreso' ? '+' : '-'}${m.input.amount} ${m.input.currency} (${m.input.description})`
      )
      .join(' · ');
    return {
      reply: `Listo, anoté ${movements.length === 1 ? 'el movimiento' : `${movements.length} movimientos`}: ${summary}.`,
      movements,
    };
  }

  return {
    reply:
      response.text?.trim() ||
      'No detecté un importe y concepto claros. Probá escribiendo por ejemplo: "Gasté 500 en supermercado".',
    movements: [],
  };
}
