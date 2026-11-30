/**
 * POST /api/expenses
 * Auth: Authorization: Bearer <CHAT_GPT_API_TOKEN>
 *
 * Body example:
 * {
 *   "description": "Café Starbucks",
 *   "amount": 28,
 *   "currency": "CNY",
 *   "category_name": "Alimentación",
 *   "category_group": "PERSONAL",
 *   "date": "2026-11-30",
 *   "notes": "opcional"
 * }
 */

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
const SUPABASE_SECRET =
  process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const API_TOKEN = process.env.CHAT_GPT_API_TOKEN;

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, Authorization"
  );
}

function unauthorized(res) {
  return res.status(401).json({ error: "Unauthorized" });
}

function checkAuth(req) {
  if (!API_TOKEN) return false;
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : header;
  return token === API_TOKEN;
}

async function supabaseInsert(row) {
  const url = `${SUPABASE_URL}/rest/v1/transactions`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      apikey: SUPABASE_SECRET,
      Authorization: `Bearer ${SUPABASE_SECRET}`,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(row),
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!response.ok) {
    const err = new Error("Supabase insert failed");
    err.status = response.status;
    err.body = data;
    throw err;
  }
  return data;
}

async function supabaseList(limit = 20) {
  const url = `${SUPABASE_URL}/rest/v1/transactions?order=date.desc,created_at.desc&limit=${limit}`;
  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_SECRET,
      Authorization: `Bearer ${SUPABASE_SECRET}`,
    },
  });
  const data = await response.json();
  if (!response.ok) {
    const err = new Error("Supabase list failed");
    err.status = response.status;
    err.body = data;
    throw err;
  }
  return data;
}

module.exports = async function handler(req, res) {
  cors(res);

  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  if (!SUPABASE_URL || !SUPABASE_SECRET) {
    return res.status(500).json({
      error: "Missing SUPABASE_URL or SUPABASE_SECRET_KEY env vars",
    });
  }

  if (!checkAuth(req)) {
    return unauthorized(res);
  }

  try {
    if (req.method === "GET") {
      const rows = await supabaseList(30);
      return res.status(200).json({ transactions: rows });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body || {};

      const description = (body.description || body.concepto || "").trim();
      const amount = Number(body.amount ?? body.monto);
      const currency = (body.currency || body.moneda || "CNY").toUpperCase();
      const category_name =
        body.category_name || body.categoria || body.category || "Sin categoría";
      const category_group =
        body.category_group || body.grupo || "PERSONAL";
      const date = body.date || body.fecha || new Date().toISOString().slice(0, 10);
      const notes = body.notes || body.nota || null;
      const type = body.type || "gasto";
      const status = body.status || "pagado";
      const account_id = body.account_id || "acc-default";

      if (!description || !Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({
          error: "description and positive amount are required",
          example: {
            description: "Café",
            amount: 25,
            currency: "CNY",
            category_name: "Alimentación",
          },
        });
      }

      if (!["CNY", "USD", "ARS"].includes(currency)) {
        return res.status(400).json({ error: "currency must be CNY, USD or ARS" });
      }

      // Simple amount_cny (rates can be refined later)
      let amount_cny = amount;
      if (currency === "USD") amount_cny = amount * 7.2;
      if (currency === "ARS") amount_cny = amount / 145;

      const row = {
        description,
        amount,
        currency,
        category_group,
        category_name,
        date,
        account_id,
        type,
        status,
        notes,
        exchange_rate_to_cny: currency === "CNY" ? 1 : currency === "USD" ? 7.2 : 1 / 145,
        amount_cny: Math.round(amount_cny * 100) / 100,
        source: body.source || "chatgpt",
      };

      const inserted = await supabaseInsert(row);
      return res.status(201).json({
        ok: true,
        message: "Gasto registrado",
        transaction: Array.isArray(inserted) ? inserted[0] : inserted,
      });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (e) {
    console.error(e);
    return res.status(e.status || 500).json({
      error: e.message || "Server error",
      details: e.body || null,
    });
  }
};
