/**
 * Cloudflare Worker — Proxy Seguro para Tormer System y FerreTormer
 *
 * Variables Secretas (Settings -> Variables and Secrets en Cloudflare):
 * - TOR_APP_ID   : App ID de Tormer System en AppSheet
 * - TOR_API_KEY  : ApplicationAccessKey de Tormer System
 * - USR_APP_ID   : App ID de Usuarios en AppSheet
 * - USR_API_KEY  : ApplicationAccessKey de Usuarios
 */

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...CORS_HEADERS,
    },
  });
}

async function callAppSheet(appId, apiKey, table, action, rows = [], properties = {}) {
  const url = `https://api.appsheet.com/api/v2/apps/${encodeURIComponent(appId)}/tables/${encodeURIComponent(table)}/Action`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "ApplicationAccessKey": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      Action: action,
      Properties: { Locale: "en-US", ...properties },
      Rows: rows ?? [],
    }),
  });
  const txt = await res.text();
  if (!res.ok) {
    throw new Error(`AppSheet ${table} (${res.status}): ${txt || res.statusText}`);
  }
  return txt ? JSON.parse(txt) : [];
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    try {
      // 1. Verificación rápida de estado
      if (request.method === "GET" && (path === "/" || path === "/api/health")) {
        return jsonResponse({
          ok: true,
          configured: {
            tormer: Boolean(env.TOR_APP_ID && env.TOR_API_KEY),
            users: Boolean((env.USR_APP_ID || env.TOR_APP_ID) && (env.USR_API_KEY || env.TOR_API_KEY)),
          },
        });
      }

      // 2. Consulta pública de DTE para ferre-tormer.gtormer.com (sin exponer API Keys)
      if (request.method === "GET" && path === "/api/dte") {
        const txId = (url.searchParams.get("id") || "").trim();
        if (!txId) return jsonResponse({ error: "Falta parámetro id" }, 400);
        if (!env.TOR_APP_ID || !env.TOR_API_KEY) {
          return jsonResponse({ error: "Secrets TOR_APP_ID / TOR_API_KEY no configurados" }, 500);
        }

        const [preventas, detalles] = await Promise.all([
          callAppSheet(env.TOR_APP_ID, env.TOR_API_KEY, "Preventa", "Find", []),
          callAppSheet(env.TOR_APP_ID, env.TOR_API_KEY, "DETALLE_PREVENTA", "Find", []),
        ]);

        const q = txId.toLowerCase();
        const pv = (Array.isArray(preventas) ? preventas : []).find(
          (p) => String(p.IDTransacion || "").trim().toLowerCase() === q
        );
        const dets = (Array.isArray(detalles) ? detalles : []).filter(
          (d) => String(d.IDTransaccion || d.IDTransacion || "").trim().toLowerCase() === q
        );

        const isAnulado =
          String(pv?.Estado || "").trim().toLowerCase() === "anulado" ||
          /-ANUL(-\d+)?$/i.test(txId);

        if ((!pv && !dets.length) || isAnulado) {
          return jsonResponse({ found: false, anulado: isAnulado });
        }

        const facturas = [];
        dets.forEach((d) => {
          const num = String(d.NumeroDeFactura || "").trim();
          if (num && !facturas.includes(num)) facturas.push(num);
        });

        return jsonResponse({
          found: true,
          anulado: false,
          id: pv?.IDTransacion || txId,
          fecha: pv?.FECHA || dets[0]?.FechaYHora || "—",
          cliente: pv?.NombreDelCliente || "",
          facturas,
        });
      }

      // 3. Proxy general para Tormer System Web App
      if (request.method === "POST" && path === "/api/appsheet") {
        const body = await request.json();
        const scope = body?.scope === "users" ? "users" : "tormer";
        const table = String(body?.table || "").trim();
        const action = String(body?.action || "Find").trim();
        const rows = Array.isArray(body?.rows) ? body.rows : [];
        const properties = body?.properties && typeof body.properties === "object" ? body.properties : {};

        if (!table) return jsonResponse({ error: "Falta table" }, 400);

        const appId = scope === "users" ? (env.USR_APP_ID || env.TOR_APP_ID) : env.TOR_APP_ID;
        const apiKey = scope === "users" ? (env.USR_API_KEY || env.TOR_API_KEY) : env.TOR_API_KEY;
        if (!appId || !apiKey) {
          return jsonResponse({ error: `Faltan secrets en Cloudflare para scope: ${scope}` }, 500);
        }

        const data = await callAppSheet(appId, apiKey, table, action, rows, properties);
        return jsonResponse(data);
      }

      return jsonResponse({ error: "Ruta no encontrada" }, 404);
    } catch (err) {
      return jsonResponse({ error: err.message || "Error interno" }, 500);
    }
  },
};
