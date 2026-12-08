// Descarga las guardias del Colegio de Farmacéuticos de Alicante y genera public/turnos.json
// con los turnos de la zona de la farmacia indicada (por defecto, Farmacia Mónica Vicent, Onil).
// Uso: node scripts/actualizar-turnos.mjs [nº farmacia]
import { inflateRawSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const MI_NUM = process.argv[2] || "110394";
const XLSX = (y) => `https://www.cofalicante.com/ficheros/farmaciasguardia/guardias${y}.xlsx`;

function hojaXml(buf) {
  let e = buf.length - 22;
  while (buf.readUInt32LE(e) !== 0x06054b50) e--;
  const n = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < n; i++) {
    const m = buf.readUInt16LE(p + 10), cs = buf.readUInt32LE(p + 20);
    const fl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32);
    const lo = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + fl).toString();
    if (/worksheets\/sheet\d*\.xml$/.test(name)) {
      const s = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28);
      const data = buf.subarray(s, s + cs);
      return (m === 0 ? data : inflateRawSync(data)).toString("utf8");
    }
    p += 46 + fl + el + cl;
  }
  throw new Error("No se encontró la hoja en el xlsx");
}

function filas(xml) {
  const unesc = (t) => t.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  return xml.split(/<(?:x:)?row /).slice(2).map((r) => {
    const o = {};
    for (const m of r.matchAll(/<(?:x:)?c r="([A-Z]+)\d+"[^>]*>(?:<(?:x:)?v>([^<]*)<\/(?:x:)?v>|<(?:x:)?is><(?:x:)?t[^>]*>([^<]*)<\/(?:x:)?t>)/g))
      o[m[1]] = unesc(m[2] ?? m[3] ?? "").trim();
    return o;
  });
}

const fecha = (serial) => new Date(Date.UTC(1899, 11, 30) + Number(serial) * 864e5).toISOString().slice(0, 10);
const titulo = (t) => t.toLowerCase().replace(/(^|[\s,.\/-])(\p{L})/gu, (a, b, c) => b + c.toUpperCase());

const year = new Date().getFullYear();
const salida = { fuente: "Colegio Oficial de Farmacéuticos de Alicante", actualizado: new Date().toISOString(), farmacias: {}, dias: {} };
for (const y of [year, year + 1]) {
  const res = await fetch(XLSX(y));
  if (!res.ok) { console.log(`${y}: sin publicar (${res.status})`); continue; }
  const rs = filas(hojaXml(Buffer.from(await res.arrayBuffer())));
  // Columnas: A FECHA, B ZONA, D TURNO, E Nº FARMACIA, F NOMBRE, G DIRECCIÓN, H MUNICIPIO, I HORARIO
  const zona = rs.find((o) => o.E === MI_NUM)?.B;
  if (!zona) { console.log(`${y}: la farmacia ${MI_NUM} no aparece`); continue; }
  let n = 0;
  for (const o of rs.filter((o) => o.B === zona)) {
    const d = fecha(o.A);
    (salida.dias[d] ??= []).includes(o.E) || salida.dias[d].push(o.E);
    salida.farmacias[o.E] ??= { nombre: titulo(o.F), dir: titulo(o.G), pueblo: o.H, horario: o.I };
    n++;
  }
  console.log(`${y}: zona ${zona}, ${n} turnos`);
}
if (!Object.keys(salida.dias).length) throw new Error("No se obtuvo ningún turno");
writeFileSync(new URL("../public/turnos.json", import.meta.url), JSON.stringify(salida, null, 1) + "\n");
console.log("public/turnos.json actualizado");
