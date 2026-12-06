import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";

const API_TOKEN = process.env.CHAT_GPT_API_TOKEN;

const transactionInput = {
  description: z.string().trim().min(1).describe("Descripción breve y concreta del movimiento"),
  amount: z.number().positive().describe("Importe positivo"),
  currency: z.enum(["CNY", "USD", "ARS"]).default("CNY"),
  category_name: z.string().trim().min(1).default("Sin categoría"),
  category_group: z.string().trim().min(1).default("PERSONAL"),
  account_id: z.string().trim().min(1).default("acc-alipay"),
  date: z.string().optional().describe("Fecha YYYY-MM-DD; si se omite, se usa la fecha actual de China"),
  notes: z.string().optional(),
  exchange_rate_to_cny: z.number().positive().optional(),
};

const baseUrl = () => {
  if (process.env.APP_BASE_URL) return process.env.APP_BASE_URL.replace(/\/$/, "");
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "https://money-tracking-gemini-ia.vercel.app";
};

async function callExpensesApi(method, payload, query = "") {
  const response = await fetch(`${baseUrl()}/api/expenses${query}`, {
    method,
    headers: {
      Authorization: `Bearer ${API_TOKEN}`,
      ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
    },
    ...(method === "POST" ? { body: JSON.stringify(payload) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || result.ok !== true) {
    throw new Error(`Sope API HTTP ${response.status}: ${result.error || "No se confirmó el registro"}`);
  }
  return result;
}

const handler = createMcpHandler((server) => {
  server.registerTool(
    "registrarGasto",
    {
      description: "Registra en Sope un gasto real que la usuaria afirma haber realizado. No registres compras hipotéticas ni inventes importe, moneda o fecha.",
      inputSchema: z.object(transactionInput),
    },
    async (input) => {
      if (!API_TOKEN) return { isError: true, content: [{ type: "text", text: "Falta CHAT_GPT_API_TOKEN en Vercel." }] };
      try {
        const result = await callExpensesApi("POST", { ...input, type: "gasto", status: "pagado" });
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, message: result.message, transaction: result.transaction }) }] };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: error.message }] };
      }
    },
  );

  server.registerTool(
    "registrarIngreso",
    {
      description: "Registra en Sope un ingreso real recibido por la usuaria. No registres ingresos esperados, presupuestos ni pagos aún no recibidos.",
      inputSchema: z.object({
        ...transactionInput,
        category_name: z.string().trim().min(1).default("Ingresos freelance"),
        category_group: z.string().trim().min(1).default("TRABAJO"),
      }),
    },
    async (input) => {
      if (!API_TOKEN) return { isError: true, content: [{ type: "text", text: "Falta CHAT_GPT_API_TOKEN en Vercel." }] };
      try {
        const result = await callExpensesApi("POST", { ...input, type: "ingreso", status: "pagado" });
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, message: result.message, transaction: result.transaction }) }] };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: error.message }] };
      }
    },
  );

  server.registerTool(
    "listarMovimientos",
    {
      description: "Consulta los movimientos más recientes ya guardados en Sope. Es una herramienta de solo lectura.",
      inputSchema: z.object({
        limit: z.number().int().min(1).max(50).default(10),
        type: z.enum(["gasto", "ingreso", "transferencia", "pago_deuda", "aporte_objetivo"]).optional(),
      }),
    },
    async (input) => {
      if (!API_TOKEN) return { isError: true, content: [{ type: "text", text: "Falta CHAT_GPT_API_TOKEN en Vercel." }] };
      try {
        const query = new URLSearchParams({ limit: String(input.limit) });
        if (input.type) query.set("type", input.type);
        const result = await callExpensesApi("GET", null, `?${query.toString()}`);
        return { content: [{ type: "text", text: JSON.stringify({ ok: true, transactions: result.transactions }) }] };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: error.message }] };
      }
    },
  );
});

const verifyToken = async (_request, bearerToken) => {
  if (!API_TOKEN || !bearerToken || bearerToken !== API_TOKEN) return undefined;
  return {
    token: bearerToken,
    scopes: ["expenses:write", "expenses:read"],
    clientId: "sope-private-user",
  };
};

const authHandler = withMcpAuth(handler, verifyToken, {
  required: true,
  requiredScopes: ["expenses:write"],
});

export default async function mcp(req, res) {
  if (req.method === "OPTIONS") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(204).end();
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST, OPTIONS");
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const host = req.headers.host || "money-tracking-gemini-ia.vercel.app";
    const url = `https://${host}${req.url || "/api/mcp"}`;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers || {})) {
      if (Array.isArray(value)) headers.set(key, value.join(", "));
      else if (value !== undefined) headers.set(key, String(value));
    }

    const body = typeof req.body === "string" ? req.body : JSON.stringify(req.body ?? {});
    const webRequest = new Request(url, { method: "POST", headers, body });
    const webResponse = await authHandler(webRequest);

    res.status(webResponse.status);
    webResponse.headers.forEach((value, key) => res.setHeader(key, value));
    return res.end(Buffer.from(await webResponse.arrayBuffer()));
  } catch (error) {
    console.error("Sope MCP HTTP adapter error:", error);
    return res.status(500).json({ error: "MCP server error" });
  }
}
