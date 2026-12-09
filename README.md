# Farmacias de guardia · Onil

Pantalla a pantalla completa para el escaparate de la Farmacia Mónica Vicent Martí (Onil, Alicante).
Muestra qué farmacia está de guardia hoy, si es esta, y los próximos 7 días.

- `public/index.html`: la página. Lleva los turnos de 2026 y 2027 dentro, así que funciona sola.
- `public/turnos.json`: turnos descargados del Colegio de Farmacéuticos de Alicante. Si existe, la página lo usa en lugar de los datos de dentro.
- `scripts/actualizar-turnos.mjs`: descarga el Excel oficial (`cofalicante.com/ficheros/farmaciasguardia/guardiasAAAA.xlsx`) y regenera `turnos.json` con la zona de la farmacia.
- `.github/workflows/actualizar-turnos.yml`: lo ejecuta cada lunes y sube los cambios. Cloudflare vuelve a publicar solo.

Nombres comerciales y teléfonos: en `FARMACIAS` dentro de `public/index.html`.
Una farmacia nueva que aparezca en el Excel sale con el nombre del titular hasta que se añada ahí.

## Publicar en Cloudflare

Workers & Pages → Create → Import a repository → elegir este repositorio.
No hace falta comando de build: `wrangler.jsonc` publica la carpeta `public`.

## Panel de administración (`/admin`)

Permite cambiar sin tocar código: avisos, cambios de guardia, festivos, horario y teléfonos (y si se muestran los móviles).
Lo que se guarda va a Cloudflare KV (`CONFIG`) y la pantalla lo recoge cada 5 minutos.

- Contraseña: secreto `ADMIN_PASSWORD` del Worker (Cloudflare → Workers & Pages → guardias-onil → Settings → Variables and Secrets → Add → tipo *Secret*).
- La API está en `src/index.js`: `GET /api/config` (público), `POST /api/login` y `PUT /api/config` (con contraseña). Cada guardado conserva el anterior en `config:anterior`.
- Datos base (farmacias, horario y festivos por defecto): `public/base.js`.
