import { randomUUID } from "node:crypto";

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SECRET =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const API_TOKEN = process.env.CHAT_GPT_API_TOKEN;

const ALLOWED_CURRENCIES = ["CNY", "USD", "ARS"];
const ALLOWED_TYPES = ["gasto", "ingreso", "transferencia", "pago_deuda", "aporte_objetivo"];
const ALLOWED_STATUSES = ["pendiente", "pagado"];

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
}

function checkAuth(req) {
  if (!API_TOKEN) return false;
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : header;
  return token === API_TOKEN;
}

function todayInChina() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function parseBody(req) {
  if (typeof req.body === "string") return JSON.parse(req.body);
  if (req.body && typeof req.body === "object") return req.body;
  return {};
}

function round2(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

async function supabaseRequest(path, options = {}) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: {
      apikey: SUPABASE_SECRET,
      Authorization: `Bearer ${SUPABASE_SECRET}`,
      ...(options.headers || {}),
    },
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const error = new Error(data?.message || data?.hint || "Supabase request failed");
    error.status = response.status;
    error.body = data;
    throw error;
  }

  return data;
}

async function listTransactions(query) {
  const params = new URLSearchParams({
    select: "*",
    order: "date.desc,created_at.desc",
    limit: String(query.limit),
  });
  if (query.type) params.set("type", `eq.${query.type}`);
  if (query.from) params.set("date", `gte.${query.from}`);
  if (query.to) params.append("date", `lte.${query.to}`);

  return supabaseRequest(`transactions?${params.toString()}`);
}

async function createTransaction(body) {
  const description = String(body.description || body.concepto || "").trim();
  const amount = Number(body.amount ?? body.monto);
  const currency = String(body.currency || body.moneda || "CNY").toUpperCase();
  const category_name = String(body.category_name || body.categoria || body.category || "Sin categoría").trim();
  const category_group = String(body.category_group || body.grupo || "PERSONAL").trim().toUpperCase();
  const date = String(body.date || body.fecha || todayInChina());
  const notes = body.notes ? String(body.notes) : body.nota ? String(body.nota) : null;
  const type = String(body.type || "gasto");
  const status = String(body.status || "pagado");
  const account_id = String(body.account_id || "acc-alipay");

  if (!description || !Number.isFinite(amount) || amount <= 0) {
    const error = new Error("description and positive amount are required");
    error.status = 400;
    throw error;
  }
  if (!ALLOWED_CURRENCIES.includes(currency)) {
    const error = new Error("currency must be CNY, USD or ARS");
    error.status = 400;
    throw error;
  }
  if (!ALLOWED_TYPES.includes(type)) {
    const error = new Error("Unsupported transaction type");
    error.status = 400;
    throw error;
  }
  if (!ALLOWED_STATUSES.includes(status)) {
    const error = new Error("status must be pendiente or pagado");
    error.status = 400;
    throw error;
  }
  if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)) {
    const error = new Error("date must use YYYY-MM-DD");
    error.status = 400;
    throw error;
  }

  const defaultRate = currency === "CNY" ? 1 : currency === "USD" ? 7.24 : 1 / 145;
  const exchange_rate_to_cny = Number(body.exchange_rate_to_cny || body.exchangeRateToCNY || defaultRate);
  if (!Number.isFinite(exchange_rate_to_cny) || exchange_rate_to_cny <= 0) {
    const error = new Error("exchange_rate_to_cny must be a positive number");
    error.status = 400;
    throw error;
  }

  const row = {
    id: String(body.id || `tx-${randomUUID()}`),
    description,
    amount: round2(amount),
    currency,
    category_group,
    category_name,
    date,
    account_id,
    target_account_id: body.target_account_id || body.targetAccountId || null,
    type,
    status,
    notes,
    exchange_rate_to_cny,
    amount_cny: round2(amount * exchange_rate_to_cny),
    related_goal_id: body.related_goal_id || body.relatedGoalId || null,
    related_debt_id: body.related_debt_id || body.relatedDebtId || null,
    related_project_id: body.related_project_id || body.relatedProjectId || null,
  };

  const inserted = await supabaseRequest("transactions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(row),
  });

  return Array.isArray(inserted) ? inserted[0] : inserted;
}

export default async function handler(req, res) {
  cors(res);

  if (req.method === "OPTIONS") return res.status(204).end();

  if (!SUPABASE_URL || !SUPABASE_SECRET) {
    return res.status(500).json({ error: "Server database configuration is incomplete." });
  }
  if (!checkAuth(req)) return res.status(401).json({ error: "Unauthorized" });

  try {
    if (req.method === "GET") {
      const limit = Math.min(100, Math.max(1, Number(req.query?.limit) || 20));
      const type = req.query?.type ? String(req.query.type) : undefined;
      const from = req.query?.from ? String(req.query.from) : undefined;
      const to = req.query?.to ? String(req.query.to) : undefined;
      const transactions = await listTransactions({ limit, type, from, to });
      return res.status(200).json({ ok: true, transactions });
    }

    if (req.method === "POST") {
      const body = parseBody(req);
      const transaction = await createTransaction(body);
      return res.status(201).json({
        ok: true,
        message: body.type === "ingreso" ? "Ingreso registrado en Sope" : "Movimiento registrado en Sope",
        transaction,
      });
    }

    res.setHeader("Allow", "GET, POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Sope expenses API error:", {
      status: error.status || 500,
      message: error.message,
      code: error.body?.code,
    });
    return res.status(error.status || 500).json({
      ok: false,
      error: error.message || "Server error",
      code: error.body?.code || null,
    });
  }
}
