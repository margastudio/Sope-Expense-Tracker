import { createMcpHandler, withMcpAuth } from "mcp-handler";
import { z } from "zod";

const API_TOKEN = process.env.CHAT_GPT_API_TOKEN;

const handler = createMcpHandler((server) => {
  server.registerTool(
    "registrarGasto",
    {
      description:
        "Registra un gasto confirmado por la usuaria en Sope Expense Tracker. No registra ingresos. No inventes importes ni monedas; pregunta si falta el importe.",
      inputSchema: z.object({
        description: z.string().trim().min(1).describe("Descripción breve del gasto"),
        amount: z.number().positive().describe("Importe positivo del gasto"),
        currency: z.enum(["CNY", "USD", "ARS"]).default("CNY"),
        category_name: z.string().trim().min(1).default("Sin categoría"),
        category_group: z.string().trim().min(1).default("PERSONAL"),
        date: z.string().optional().describe("Fecha YYYY-MM-DD; si se omite se usa la fecha actual"),
        notes: z.string().optional(),
      }),
    },
    async (input) => {
      if (!API_TOKEN) {
        return {
          isError: true,
          content: [{ type: "text", text: "Error de configuración: falta CHAT_GPT_API_TOKEN en Vercel." }],
        };
      }

      const baseUrl = process.env.APP_BASE_URL
        ? process.env.APP_BASE_URL.replace(/\/$/, "")
        : process.env.VERCEL_URL
          ? `https://${process.env.VERCEL_URL}`
          : "https://money-tracking-gemini-ia.vercel.app";

      try {
        const response = await fetch(`${baseUrl}/api/expenses`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${API_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            ...input,
            source: "sope-mcp",
          }),
        });

        const payload = await response.json().catch(() => ({}));
        if (!response.ok || payload.ok !== true) {
          return {
            isError: true,
            content: [{
              type: "text",
              text: `No se pudo registrar el gasto (HTTP ${response.status}). ${payload.error || "La API no confirmó el registro."}`,
            }],
          };
        }

        return {
          content: [{
            type: "text",
            text: JSON.stringify({
              ok: true,
              message: payload.message || "Gasto registrado",
              transaction: payload.transaction || null,
            }),
          }],
        };
      } catch (error) {
        console.error("Sope MCP registrarGasto error:", error);
        return {
          isError: true,
          content: [{ type: "text", text: "No se pudo conectar con la API de gastos. El registro no fue confirmado." }],
        };
      }
    },
  );
});

const verifyToken = async (_request, bearerToken) => {
  if (!API_TOKEN || !bearerToken || bearerToken !== API_TOKEN) return undefined;
  return {
    token: bearerToken,
    scopes: ["expenses:write"],
    clientId: "sope-private-user",
  };
};

const authHandler = withMcpAuth(handler, verifyToken, {
  required: true,
  requiredScopes: ["expenses:write"],
});

module.exports = async function mcp(req, res) {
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

    const body = typeof req.body === "string"
      ? req.body
      : JSON.stringify(req.body ?? {});

    const webRequest = new Request(url, {
      method: "POST",
      headers,
      body,
    });
    const webResponse = await authHandler(webRequest);

    res.status(webResponse.status);
    webResponse.headers.forEach((value, key) => res.setHeader(key, value));
    const responseBody = Buffer.from(await webResponse.arrayBuffer());
    return res.end(responseBody);
  } catch (error) {
    console.error("Sope MCP HTTP adapter error:", error);
    return res.status(500).json({ error: "MCP server error" });
  }
};
