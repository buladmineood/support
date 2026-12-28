// Работното време: кога е отворено, кога отваряме и кога изтича срок, броен само в работни часове. Чисти функции, без база.
const ZONA = 'Europe/Sofia', MIN = 60_000, DEN = 24 * 60 * MIN, NAY_NAPRED = 120;
const DNI = ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];
const MESETSI = ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
export const NACHALNO = { grafik: [null, ...Array(5).fill(['08:00', '18:00']), ['09:00', '14:00']], praznitsi: true, pochivni: [] }; // grafik[0] е неделя

const formatat = new Intl.DateTimeFormat('sv-SE', { timeZone: ZONA, dateStyle: 'short', timeStyle: 'medium' });
/** Часовникът в София, записан като UTC. */
const stenen = (ms) => Date.parse(`${formatat.format(ms).replace(' ', 'T')}Z`);
export const dataNa = (ms) => new Date(stenen(ms)).toISOString().slice(0, 10);
export const plyus = (data, dni) => new Date(Date.parse(data) + dni * DEN).toISOString().slice(0, 10);
export const denOt = (data) => new Date(data).getUTCDay();
/** Българска дата и час към милисекунди. Вторият ход е за дните, в които часовникът се мести. */
export function vMs(data, chas = '00:00') {
  const iskan = Date.parse(`${data}T${chas}:00Z`), parvi = iskan - (stenen(iskan) - iskan);
  return iskan - (stenen(parvi) - parvi);
}

function velikden(g) { // православният, по правилото на Меус за юлианския календар, плюс 13 дни
  const d = (19 * (g % 19) + 15) % 30, e = (2 * (g % 4) + 4 * (g % 7) - d + 34) % 7, x = d + e + 114;
  return new Date(Date.UTC(g, Math.floor(x / 31) - 1, (x % 31) + 14)).toISOString().slice(0, 10);
}
const godini = new Map();
/** Почивните дни по чл. 154 от Кодекса на труда. Празник в събота или неделя се почива в следващия работен ден; Великден не се мести. */
function praznitsi(g) {
  if (!godini.has(g)) {
    const v = velikden(g), r = new Set([-2, -1, 0, 1].map((n) => plyus(v, n)));
    const fiksni = ['01-01', '03-03', '05-01', '05-06', '05-24', '09-06', '09-22', '12-24', '12-25', '12-26'].map((d) => `${g}-${d}`);
    for (const d of fiksni) r.add(d);
    for (const d of fiksni) if ([0, 6].includes(denOt(d))) { let p = d; do p = plyus(p, 1); while ([0, 6].includes(denOt(p)) || r.has(p)); r.add(p); }
    godini.set(g, r);
  }
  return godini.get(g);
}
export const praznikLi = (data) => praznitsi(Number(data.slice(0, 4))).has(data);

/** Въведеното от управителя, или null, ако нещо не е наред. */
export function chisto(x) {
  const chas = /^([01]\d|2[0-3]):[0-5]\d$/, data = (d) => /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
  if (!Array.isArray(x?.grafik) || x.grafik.length !== 7 || !Array.isArray(x.pochivni) || x.pochivni.length > 100) return null;
  const grafik = x.grafik.map((d) => (d ? [String(d[0]), String(d[1])] : null)), pochivni = [...new Set(x.pochivni.map(String))].sort();
  return grafik.every((d) => !d || (chas.test(d[0]) && chas.test(d[1]) && d[0] < d[1])) && grafik.some(Boolean) && pochivni.every(data) ? { grafik, praznitsi: x.praznitsi === true, pochivni } : null;
}
/** Отворено от–до за деня в милисекунди, или null. */
function otvoreno(data, rv) {
  const d = rv.grafik[denOt(data)];
  return !d || rv.pochivni.includes(data) || (rv.praznitsi && praznikLi(data)) ? null : [vMs(data, d[0]), vMs(data, d[1])];
}
export const rabotimLi = (ms, rv) => { const d = otvoreno(dataNa(ms), rv); return Boolean(d && ms >= d[0] && ms < d[1]); };
/** Същият момент, ако е в работно време, иначе следващото отваряне. */
export function otvaryane(ms, rv) {
  for (let data = dataNa(ms), i = 0; i < NAY_NAPRED; i++, data = plyus(data, 1)) { const d = otvoreno(data, rv); if (d && ms < d[1]) return Math.max(ms, d[0]); }
  return null;
}
/** Кога изтичат `ostavat` милисекунди работно време след `ms`. */
export function srok(ms, ostavat, rv) {
  for (let data = dataNa(ms), i = 0; i < NAY_NAPRED; i++, data = plyus(data, 1)) {
    const d = otvoreno(data, rv), ot = d && Math.max(ms, d[0]);
    if (!d || ot >= d[1]) continue;
    if (ot + ostavat <= d[1]) return ot + ostavat;
    ostavat -= d[1] - ot;
  }
  return null;
}
/** Колко работно време има между два момента. */
export function mezhdu(ot, kray, rv) {
  let r = 0;
  for (let data = dataNa(ot), i = 0; i < 800 && vMs(data) < kray; i++, data = plyus(data, 1)) { const d = otvoreno(data, rv); if (d) r += Math.max(0, Math.min(kray, d[1]) - Math.max(ot, d[0])); }
  return r;
}
/** „понеделник, 4 януари, 8:00 ч.“ */
export function sDumi(ms) { const [data, chas] = new Date(stenen(ms)).toISOString().split('T'); return `${DNI[denOt(data)]}, ${Number(data.slice(8))} ${MESETSI[Number(data.slice(5, 7)) - 1]}, ${Number(chas.slice(0, 2))}:${chas.slice(3, 5)} ч.`; }

/** Началото и краят на периода за отчета. Краят не влиза в него. */
export function period(koy, sega) {
  const dnes = dataNa(sega), pon = plyus(dnes, -((denOt(dnes) + 6) % 7)), m = (razlika) => { const [g, me] = dnes.split('-').map(Number); return new Date(Date.UTC(g, me - 1 + razlika, 1)).toISOString().slice(0, 10); };
  const [a, b] = { sedmitsa: [pon, plyus(pon, 7)], minalasedmitsa: [plyus(pon, -7), pon], minalmesets: [m(-1), m(0)] }[koy] ?? [m(0), m(1)];
  return { ot: vMs(a), do: vMs(b), otData: a, doData: plyus(b, -1) };
}
