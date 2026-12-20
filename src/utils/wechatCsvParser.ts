import type { Transaction, TransactionType } from '../types/finance';

export interface WeChatParsedRow {
  rowIndex: number;
  transactionId: string;
  date: string; // YYYY-MM-DD
  rawTime: string;
  type: TransactionType;
  rawDirection: string;
  amount: number;
  counterparty: string;
  product: string;
  description: string;
  paymentMethod?: string;
  status?: string;
  categoryGroup: string;
  categoryName: string;
  isDuplicate: boolean;
  skipReason?: 'duplicate' | 'neutral_or_invalid';
}

export interface WeChatCsvParseResult {
  ok: boolean;
  error?: string;
  headerRowIndex: number;
  detectedHeaders: string[];
  rows: WeChatParsedRow[];
  totalDetected: number;
  newCount: number;
  duplicateCount: number;
  ignoredCount: number;
}

export interface CategoryPreset {
  group: string;
  name: string;
  label: string;
}

export const WECHAT_CATEGORY_PRESETS: CategoryPreset[] = [
  { group: 'PERSONAL', name: 'Alimentación', label: 'PERSONAL · Alimentación' },
  { group: 'PERSONAL', name: 'Transporte', label: 'PERSONAL · Transporte' },
  { group: 'PERSONAL', name: 'Compras personales', label: 'PERSONAL · Compras personales' },
  { group: 'PERSONAL', name: 'Entretenimiento', label: 'PERSONAL · Entretenimiento' },
  { group: 'PERSONAL', name: 'Salud', label: 'PERSONAL · Salud' },
  { group: 'PERSONAL', name: 'Otros', label: 'PERSONAL · Otros' },
  { group: 'VIVIENDA', name: 'Alquiler', label: 'VIVIENDA · Alquiler' },
  { group: 'VIVIENDA', name: 'Servicios', label: 'VIVIENDA · Servicios' },
  { group: 'VIVIENDA', name: 'Internet', label: 'VIVIENDA · Internet' },
  { group: 'VIVIENDA', name: 'Teléfono', label: 'VIVIENDA · Teléfono' },
  { group: 'EDUCACIÓN', name: 'Universidad', label: 'EDUCACIÓN · Universidad' },
  { group: 'EDUCACIÓN', name: 'Documentación', label: 'EDUCACIÓN · Documentación' },
  { group: 'TRABAJO', name: 'Software', label: 'TRABAJO · Software' },
  { group: 'TRABAJO', name: 'Otros trabajos freelance', label: 'TRABAJO · Ingreso / Freelance' },
  { group: 'MASCOTA', name: 'Alimentación', label: 'MASCOTA · Alimentación' },
  { group: 'VIAJES', name: 'Transporte', label: 'VIAJES · Transporte' },
  { group: 'VIAJES', name: 'Alojamiento', label: 'VIAJES · Alojamiento' },
];

export const WECHAT_MARKER_PREFIX = 'WX:';

export function buildWeChatNote(baseNotes: string | undefined, transactionId: string): string {
  const cleanId = transactionId.trim();
  const marker = `[${WECHAT_MARKER_PREFIX}${cleanId}]`;
  const trimmed = (baseNotes || '').trim();
  if (!cleanId) return trimmed;
  if (trimmed.includes(marker)) return trimmed;
  return trimmed ? `${trimmed} ${marker}` : marker;
}

/**
 * RFC-4180 aware CSV line splitter supporting quoted fields, escaped quotes, and embedded commas.
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const sanitized = csvText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = '';
  let inQuotes = false;

  for (let i = 0; i < sanitized.length; i += 1) {
    const char = sanitized[i];
    const next = sanitized[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        currentCell += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }

    if (char === ',' && !inQuotes) {
      currentRow.push(currentCell.trim());
      currentCell = '';
      continue;
    }

    if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && next === '\n') {
        i += 1;
      }
      currentRow.push(currentCell.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentCell = '';
      continue;
    }

    currentCell += char;
  }

  currentRow.push(currentCell.trim());
  if (currentRow.some((cell) => cell.length > 0)) {
    rows.push(currentRow);
  }

  return rows;
}

/**
 * Cleans currency symbols (¥, ￥, $, 元), commas, and spaces from WeChat amounts.
 */
export function cleanWeChatAmount(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw
    .replace(/[¥￥$,元\s]/g, '')
    .replace(/^\+/, '');
  const parsed = Number(cleaned);
  if (!Number.isFinite(parsed)) return 0;
  return Math.round(Math.abs(parsed) * 100) / 100;
}

/**
 * Extracts YYYY-MM-DD from WeChat timestamp formats (e.g. "2026-12-03 14:22:10" or "2026/12/03 14:22").
 */
export function normalizeWeChatDate(raw: string): string | null {
  const trimmed = raw.trim();
  const match = /(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(trimmed);
  if (!match) return null;
  const year = match[1];
  const month = match[2].padStart(2, '0');
  const day = match[3].padStart(2, '0');
  const mNum = Number(month);
  const dNum = Number(day);
  if (mNum < 1 || mNum > 12 || dNum < 1 || dNum > 31) return null;
  return `${year}-${month}-${day}`;
}

/**
 * Maps WeChat Pay Income/Expense direction values (Chinese & English) to Sope TransactionType.
 */
export function mapWeChatDirection(raw: string): { type: TransactionType; shouldIgnore: boolean } {
  const normalized = raw.trim().toLowerCase();
  if (
    normalized.includes('支出') ||
    normalized === 'expense' ||
    normalized === 'out' ||
    normalized === 'debit'
  ) {
    return { type: 'gasto', shouldIgnore: false };
  }
  if (
    normalized.includes('收入') ||
    normalized === 'income' ||
    normalized === 'in' ||
    normalized === 'credit'
  ) {
    return { type: 'ingreso', shouldIgnore: false };
  }
  if (
    normalized.includes('中性') ||
    normalized === '/' ||
    normalized === 'other' ||
    normalized === 'transfer' ||
    normalized.includes('转账')
  ) {
    return { type: 'transferencia', shouldIgnore: true };
  }
  return { type: 'gasto', shouldIgnore: true };
}

/**
 * Keyword-based auto-categorization for common China / international merchants.
 */
export function categorizeWeChatTransaction(
  counterparty: string,
  product: string,
  type: TransactionType
): { categoryGroup: string; categoryName: string } {
  if (type === 'ingreso') {
    return { categoryGroup: 'TRABAJO', categoryName: 'Otros trabajos freelance' };
  }

  const haystack = `${counterparty} ${product}`.toLowerCase();

  // Alimentación / Comida
  if (
    /meituan|美团|ele\.?me|饿了么|starbucks|星巴克|luckin|瑞幸|heytea|喜茶|nayuki|奈雪|kfc|肯德基|mcdonald|麦当劳|burger|cafe|coffee|咖啡|奶茶|餐厅|餐饮|食堂|面馆|火锅|烧烤|ole|hema|盒马|aldi|costco|sam'?s|山姆|carrefour|walmart|沃尔玛|7-?eleven|familymart|全家|lawson|罗森|超市|便利店|生鲜|菜市场|叮咚|买菜|grocery|supermarket|food/.test(
      haystack
    )
  ) {
    return { categoryGroup: 'PERSONAL', categoryName: 'Alimentación' };
  }

  // Transporte
  if (
    /didi|滴滴|metro|地铁|公交|bus|taxi|出租|gaode|高德打车|铁路|12306|高铁|train|hellobike|哈啰|青桔|共享单车|airport|parking|停车|加油|transport|cab|uber/.test(
      haystack
    )
  ) {
    return { categoryGroup: 'PERSONAL', categoryName: 'Transporte' };
  }

  // Compras personales
  if (
    /taobao|淘宝|tmall|天猫|jd\.?com|京东|pinduoduo|拼多多|pdd|uniqlo|优衣库|zara|h&m|ikea|宜家|xiaomi|小米|apple|muji|无印良品|miniso|名创优品|dewu|得物|vipshop|唯品会|shop|store|mall|百货|购物/.test(
      haystack
    )
  ) {
    return { categoryGroup: 'PERSONAL', categoryName: 'Compras personales' };
  }

  // Salud
  if (
    /hospital|医院|药房|药店|pharmacy|clinic|诊所|体检|牙科|dental|医疗|保健|health|medicine/.test(
      haystack
    )
  ) {
    return { categoryGroup: 'PERSONAL', categoryName: 'Salud' };
  }

  // Vivienda / Servicios
  if (
    /rent|房租|自如|ziroom|链家|水电|燃气|电费|水费|物业|broadband|宽带|电信|联通|移动|wifi|wi-fi|internet/.test(
      haystack
    )
  ) {
    if (/rent|房租|自如|链家/.test(haystack)) {
      return { categoryGroup: 'VIVIENDA', categoryName: 'Alquiler' };
    }
    if (/broadband|宽带|wifi|wi-fi|internet/.test(haystack)) {
      return { categoryGroup: 'VIVIENDA', categoryName: 'Internet' };
    }
    if (/电信|联通|移动|phone|话费/.test(haystack)) {
      return { categoryGroup: 'VIVIENDA', categoryName: 'Teléfono' };
    }
    return { categoryGroup: 'VIVIENDA', categoryName: 'Servicios' };
  }

  // Mascota
  if (/宠物|pet|vet|兽医|狗粮|猫粮|犬|猫/.test(haystack)) {
    return { categoryGroup: 'MASCOTA', categoryName: 'Alimentación' };
  }

  // Viajes
  if (/trip\.com|ctrip|携程|fliggy|飞猪|qunar|去哪儿|hotel|酒店|民宿|airbnb|flight|机票|visa|签证/.test(haystack)) {
    if (/hotel|酒店|民宿|airbnb/.test(haystack)) {
      return { categoryGroup: 'VIAJES', categoryName: 'Alojamiento' };
    }
    return { categoryGroup: 'VIAJES', categoryName: 'Transporte' };
  }

  // Entretenimiento
  if (/cinema|电影|猫眼|淘票票|bilibili|哔哩|netease|网易云|spotify|netflix|game|游戏|steam|ktv|bar|酒馆|酒吧/.test(haystack)) {
    return { categoryGroup: 'PERSONAL', categoryName: 'Entretenimiento' };
  }

  // Software / Trabajo
  if (/figma|adobe|openai|chatgpt|github|vercel|notion|icloud|aws|domain|hosting|software/.test(haystack)) {
    return { categoryGroup: 'TRABAJO', categoryName: 'Software' };
  }

  return { categoryGroup: 'PERSONAL', categoryName: 'Otros' };
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  const normalizedHeaders = headers.map((h) => h.replace(/\s+/g, '').toLowerCase());
  for (const candidate of candidates) {
    const normCand = candidate.replace(/\s+/g, '').toLowerCase();
    const exactIdx = normalizedHeaders.findIndex((h) => h === normCand);
    if (exactIdx !== -1) return exactIdx;
  }
  for (const candidate of candidates) {
    const normCand = candidate.replace(/\s+/g, '').toLowerCase();
    const partialIdx = normalizedHeaders.findIndex((h) => h.includes(normCand));
    if (partialIdx !== -1) return partialIdx;
  }
  return -1;
}

function collectExistingTransactionIds(existing: Transaction[]): Set<string> {
  const ids = new Set<string>();
  const markerRegex = /\[WX:([^\]]+)\]/g;
  for (const tx of existing) {
    if (tx.externalId) {
      ids.add(tx.externalId.trim());
    }
    if (tx.id.startsWith('wx-')) {
      ids.add(tx.id.slice(3).trim());
    }
    if (tx.notes) {
      let match: RegExpExecArray | null;
      while ((match = markerRegex.exec(tx.notes)) !== null) {
        if (match[1]) ids.add(match[1].trim());
      }
      markerRegex.lastIndex = 0;
    }
  }
  return ids;
}

/**
 * Parses a WeChat Pay CSV export (Chinese or English headers), ignoring banner/summary rows
 * above the real header line, cleaning amounts, auto-categorizing, and flagging duplicates.
 */
export function parseWeChatPayCsv(
  csvText: string,
  existingTransactions: Transaction[] = []
): WeChatCsvParseResult {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length === 0) {
    return {
      ok: false,
      error: 'El archivo CSV está vacío.',
      headerRowIndex: -1,
      detectedHeaders: [],
      rows: [],
      totalDetected: 0,
      newCount: 0,
      duplicateCount: 0,
      ignoredCount: 0,
    };
  }

  // Locate real header row containing 交易时间 or Transaction Time
  const headerRowIndex = matrix.findIndex((row) =>
    row.some((cell) => {
      const normalized = cell.trim().toLowerCase();
      return normalized.includes('交易时间') || normalized.includes('transaction time');
    })
  );

  if (headerRowIndex === -1) {
    return {
      ok: false,
      error:
        'No se encontró la fila de encabezados de WeChat Pay ("交易时间" o "Transaction Time"). Verificá que el archivo sea un estado de cuenta exportado desde WeChat Pay.',
      headerRowIndex: -1,
      detectedHeaders: [],
      rows: [],
      totalDetected: 0,
      newCount: 0,
      duplicateCount: 0,
      ignoredCount: 0,
    };
  }

  const headers = matrix[headerRowIndex];
  const timeIdx = findColumnIndex(headers, ['交易时间', 'transaction time']);
  const dirIdx = findColumnIndex(headers, ['收/支', 'income/expense', 'in/out', 'direction']);
  const amountIdx = findColumnIndex(headers, ['金额(元)', '金额（元）', '金额', 'amount(yuan)', 'amount']);
  const counterpartyIdx = findColumnIndex(headers, ['交易对方', 'counterparty', 'merchant']);
  const productIdx = findColumnIndex(headers, ['商品', 'product', 'goods', 'description']);
  const txIdIdx = findColumnIndex(headers, ['交易单号', 'transaction id', 'transactionid']);
  const paymentIdx = findColumnIndex(headers, ['支付方式', 'payment method', 'method']);
  const statusIdx = findColumnIndex(headers, ['当前状态', 'status']);

  if (timeIdx === -1 || amountIdx === -1) {
    return {
      ok: false,
      error:
        'Faltan columnas obligatorias en el CSV (se requieren fecha/hora y monto).',
      headerRowIndex,
      detectedHeaders: headers,
      rows: [],
      totalDetected: 0,
      newCount: 0,
      duplicateCount: 0,
      ignoredCount: 0,
    };
  }

  const existingIds = collectExistingTransactionIds(existingTransactions);
  const seenInFile = new Set<string>();
  const rows: WeChatParsedRow[] = [];
  let newCount = 0;
  let duplicateCount = 0;
  let ignoredCount = 0;

  for (let i = headerRowIndex + 1; i < matrix.length; i += 1) {
    const rawRow = matrix[i];
    const rawTime = rawRow[timeIdx] || '';
    const date = normalizeWeChatDate(rawTime);
    if (!date) continue;

    const amount = cleanWeChatAmount(rawRow[amountIdx] || '');
    if (amount <= 0) continue;

    const rawDirection = dirIdx !== -1 ? rawRow[dirIdx] || '' : '支出';
    const { type, shouldIgnore } = mapWeChatDirection(rawDirection);

    const counterparty = (counterpartyIdx !== -1 ? rawRow[counterpartyIdx] || '' : '').trim();
    const product = (productIdx !== -1 ? rawRow[productIdx] || '' : '').trim();
    const rawTxId = (txIdIdx !== -1 ? rawRow[txIdIdx] || '' : '').replace(/\s+/g, '').trim();
    const fallbackId = `${date}_${amount}_${counterparty.slice(0, 24)}_${product.slice(0, 16)}`;
    const transactionId = rawTxId || fallbackId;
    const paymentMethod = paymentIdx !== -1 ? (rawRow[paymentIdx] || '').trim() : undefined;
    const status = statusIdx !== -1 ? (rawRow[statusIdx] || '').trim() : undefined;

    const cleanProduct = product && product !== '/' ? product : '';
    const description =
      counterparty && cleanProduct
        ? `${counterparty} — ${cleanProduct}`
        : counterparty || cleanProduct || 'Movimiento WeChat Pay';

    const autoCat = categorizeWeChatTransaction(counterparty, cleanProduct, type);

    const isRefunded = Boolean(status && /已全额退款|refunded/i.test(status));
    if (shouldIgnore || isRefunded) {
      ignoredCount += 1;
      rows.push({
        rowIndex: i + 1,
        transactionId,
        date,
        rawTime,
        type,
        rawDirection,
        amount,
        counterparty,
        product: cleanProduct,
        description,
        paymentMethod,
        status,
        categoryGroup: autoCat.categoryGroup,
        categoryName: autoCat.categoryName,
        isDuplicate: false,
        skipReason: 'neutral_or_invalid',
      });
      continue;
    }

    const isDuplicate = existingIds.has(transactionId) || seenInFile.has(transactionId);
    seenInFile.add(transactionId);

    if (isDuplicate) {
      duplicateCount += 1;
    } else {
      newCount += 1;
    }

    rows.push({
      rowIndex: i + 1,
      transactionId,
      date,
      rawTime,
      type,
      rawDirection,
      amount,
      counterparty,
      product: cleanProduct,
      description,
      paymentMethod,
      status,
      categoryGroup: autoCat.categoryGroup,
      categoryName: autoCat.categoryName,
      isDuplicate,
      skipReason: isDuplicate ? 'duplicate' : undefined,
    });
  }

  return {
    ok: true,
    headerRowIndex,
    detectedHeaders: headers,
    rows,
    totalDetected: rows.length,
    newCount,
    duplicateCount,
    ignoredCount,
  };
}
