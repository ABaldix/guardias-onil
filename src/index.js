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
  const esc = Number(c.escala);
  out.escala = esc >= 0.8 && esc <= 1.5 ? Math.round(esc * 100) / 100 : 1;
  out.actualizado = new Date().toISOString();
  return out;
}

// Versión de la pantalla publicada ahora mismo (la saca de public/index.html)
async function versionActual(env, req) {
  try {
    const r = await env.ASSETS.fetch(new Request(new URL("/index.html", req.url)));
    const m = /const VERSION\s*=\s*"([^"]+)"/.exec(await r.text());
    return m ? m[1] : null;
  } catch { return null; }
}

// Tiempo actual en Onil (Open-Meteo, sin clave). Se guarda 15 minutos en caché.
async function tiempo(ctx) {
  const url = "https://api.open-meteo.com/v1/forecast?latitude=38.6289&longitude=-0.6736&current=temperature_2m,weather_code,is_day&timezone=Europe%2FMadrid";
  const cache = caches.default, key = new Request(url);
  let r = await cache.match(key);
  if (!r) {
    const o = await fetch(url);
    if (!o.ok) return json({ ok: false }, 502);
    const c = (await o.json()).current || {};
    r = new Response(JSON.stringify({ temp: c.temperature_2m, code: c.weather_code, dia: c.is_day === 1 }), {
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=900" },
    });
    ctx.waitUntil(cache.put(key, r.clone()));
  }
  return r;
}

export default {
  async fetch(req, env, ctx) {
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
    if (url.pathname === "/api/tiempo" && req.method === "GET") return tiempo(ctx);
    // La tablet avisa de que sigue viva (solo pantallas grandes, ver index.html)
    if (url.pathname === "/api/latido" && req.method === "POST") {
      let b = {};
      try { b = JSON.parse((await req.text()).slice(0, 2000)); } catch {}
      const id = /^[a-z0-9]{6,32}$/.test(b.id) ? b.id : null;
      if (!id) return json({ ok: false }, 400);
      const dato = { ts: Date.now(), version: txt(b.version, 40), pantalla: txt(b.pantalla, 40), tactil: !!b.tactil, app: !!b.app, ua: txt(req.headers.get("user-agent"), 200) };
      await env.CONFIG.put("latido:" + id, JSON.stringify(dato), { expirationTtl: 60 * 60 * 24 * 14 });
      return json({ ok: true });
    }
    if (url.pathname === "/api/estado" && req.method === "GET") {
      if (!(await autorizado(req, env))) return json({ ok: false, error: "No autorizado" }, 401);
      const lista = await env.CONFIG.list({ prefix: "latido:" });
      const pantallas = [];
      for (const k of lista.keys) {
        const v = await env.CONFIG.get(k.name, "json");
        if (v) pantallas.push({ id: k.name.slice(7), ...v });
      }
      pantallas.sort((a, b) => b.ts - a.ts);
      return json({ ok: true, version: await versionActual(env, req), ahora: Date.now(), pantallas, hayAnterior: !!(await env.CONFIG.get("config:anterior")) });
    }
    // Olvidar una pantalla (o todas) del estado
    if (url.pathname === "/api/latido" && req.method === "DELETE") {
      if (!(await autorizado(req, env))) return json({ ok: false, error: "No autorizado" }, 401);
      const id = url.searchParams.get("id");
      const lista = await env.CONFIG.list({ prefix: "latido:" });
      for (const k of lista.keys) if (!id || k.name === "latido:" + id) await env.CONFIG.delete(k.name);
      return json({ ok: true });
    }
    if (url.pathname === "/api/deshacer" && req.method === "POST") {
      if (!(await autorizado(req, env))) {
        await new Promise((r) => setTimeout(r, 1500));
        return json({ ok: false, error: "No autorizado" }, 401);
      }
      const [actual, anterior] = await Promise.all([env.CONFIG.get("config"), env.CONFIG.get("config:anterior")]);
      if (!anterior) return json({ ok: false, error: "No hay nada que deshacer" }, 409);
      await env.CONFIG.put("config", anterior);
      if (actual) await env.CONFIG.put("config:anterior", actual);
      return json({ ok: true, config: JSON.parse(anterior) });
    }
    if (url.pathname.startsWith("/api/")) return json({ ok: false, error: "No encontrado" }, 404);
    return env.ASSETS.fetch(req);
  },
};
