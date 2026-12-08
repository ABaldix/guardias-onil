// Worker de la pantalla de guardias: sirve la web (public/) y una pequeña API
// para el panel /admin. La configuración se guarda en KV (binding CONFIG).
// La contraseña del panel es el secreto ADMIN_PASSWORD (Cloudflare → Worker → Settings → Variables and Secrets).

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

async function autorizado(req, env) {
  const pw = env.ADMIN_PASSWORD;
  if (!pw) return false;
  const h = req.headers.get("authorization") || "";
  const dado = h.startsWith("Bearer ") ? h.slice(7) : "";
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(dado)), crypto.subtle.digest("SHA-256", enc.encode(pw))]);
  return crypto.subtle.timingSafeEqual(a, b);
}

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const txt = (v, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");

// Deja pasar solo lo que la pantalla entiende, con límites de tamaño.
function limpiar(c) {
  if (!c || typeof c !== "object") throw new Error("Formato no válido");
  const out = {};
  out.avisos = (Array.isArray(c.avisos) ? c.avisos : []).slice(0, 30).map((a) => ({
    es: txt(a?.es), va: txt(a?.va),
    ...(FECHA.test(a?.desde) ? { desde: a.desde } : {}),
    ...(FECHA.test(a?.hasta) ? { hasta: a.hasta } : {}),
  })).filter((a) => a.es || a.va);
  out.festivos = [...new Set((Array.isArray(c.festivos) ? c.festivos : []).filter((d) => FECHA.test(d)))].sort().slice(0, 400);
  out.horario = {};
  for (let d = 0; d < 7; d++) {
    const tr = Array.isArray(c.horario?.[d]) ? c.horario[d] : [];
    out.horario[d] = tr.filter((t) => Array.isArray(t) && HORA.test(t[0]) && HORA.test(t[1]) && t[0] < t[1]).slice(0, 4).map((t) => [t[0], t[1]]);
  }
  out.cambios = {};
  for (const [d, n] of Object.entries(c.cambios && typeof c.cambios === "object" ? c.cambios : {}).slice(0, 400))
    if (FECHA.test(d) && /^\d{4,8}$/.test(n)) out.cambios[d] = n;
  out.telefonos = {};
  for (const [n, t] of Object.entries(c.telefonos && typeof c.telefonos === "object" ? c.telefonos : {}).slice(0, 50))
    if (/^\d{4,8}$/.test(n)) out.telefonos[n] = { fijo: txt(t?.fijo, 20), movil: txt(t?.movil, 20) };
  out.mostrarMovil = !!c.mostrarMovil;
  if (Number.isFinite(c.recargar)) out.recargar = c.recargar;
  out.actualizado = new Date().toISOString();
  return out;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/config" && req.method === "GET") {
      return json((await env.CONFIG.get("config", "json")) || {});
    }
    if (url.pathname === "/api/login" && req.method === "POST") {
      if (await autorizado(req, env)) return json({ ok: true });
      await new Promise((r) => setTimeout(r, 1500));
      return json({ ok: false, error: env.ADMIN_PASSWORD ? "Contraseña incorrecta" : "Falta configurar ADMIN_PASSWORD" }, 401);
    }
    if (url.pathname === "/api/config" && req.method === "PUT") {
      if (!(await autorizado(req, env))) {
        await new Promise((r) => setTimeout(r, 1500));
        return json({ ok: false, error: "No autorizado" }, 401);
      }
      const cuerpo = await req.text();
      if (cuerpo.length > 100_000) return json({ ok: false, error: "Demasiado grande" }, 413);
      let cfg;
      try { cfg = limpiar(JSON.parse(cuerpo)); } catch (e) { return json({ ok: false, error: e.message }, 400); }
      const anterior = await env.CONFIG.get("config");
      if (anterior) await env.CONFIG.put("config:anterior", anterior);
      await env.CONFIG.put("config", JSON.stringify(cfg));
      return json({ ok: true, config: cfg });
    }
    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "No encontrado" }, 404);
    return env.ASSETS.fetch(req);
  },
};
