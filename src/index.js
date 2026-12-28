// Входната точка: проверява заявката и сесията и препраща. Правилата са в Zayavki.
import { WorkerEntrypoint } from 'cloudflare:workers';
import { MAKS_FAYLOVE, MAKS_GOST, SESIYA_MS, Zayavki } from './zayavki.js';
import { obekt } from './obekti.js';
import { zaglavki } from './pokazvane.js';
import * as vlizane from './vlizane.js';
export { Zayavki };

const MAKS_TYALO = 256 * 1024, MAKS_S_FAYLOVE = Math.ceil(MAKS_FAYLOVE * 1.4), VHOD_MS = 10 * 60_000;
const KARTINKI = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp'];
const otgovor = (x, status = 200) => Response.json(x, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex' } });
const otkaz = (status, greshka) => otgovor({ greshka }, status);
const kato = (r) => { if (!r.greshka) return otgovor(r); const { status, ...x } = r; return otgovor(x, status ?? 400); };
const PRIMERNI = { 'maria@firma.example.com': 'Мария Петрова', 'georgi@firma.example.com': 'Георги Иванов', 'elena@example.com': 'Елена Тодорова' };
const IME = { sesiya: '__Host-support_sesiya', vhod: '__Host-support_vhod', tiket: '__Host-support_tiket' };
const otBiskvitka = (req, ime) => new RegExp(`(?:^|;\\s*)${IME[ime]}=([0-9a-f]{64})(?:;|$)`).exec(req.headers.get('Cookie') ?? '')?.[1] ?? null;
const biskvitka = (ime, token, ms) => `${IME[ime]}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${ms / 1000}`;
const kam = (adres, ...b) => { const r = new Response(null, { status: 302, headers: { Location: adres, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } }); for (const x of b) r.headers.append('Set-Cookie', x); return r; };
const dannite = (exports) => obekt(exports, 'Zayavki', 'zayavki');

// Само за id.buladmin.eu, през вътрешна връзка между двата Worker-а. По интернет няма адрес, който да води тук.
export class LichniDanni extends WorkerEntrypoint {
  obrabotvane(chovek) { return dannite(this.ctx.exports).obrabotvane(chovek); }
}

/** Тялото като обект, или готов отказ, ако не се чете или е над позволеното. */
async function tyalo(req, maks, tvardeGolyamo) {
  if (Number(req.headers.get('Content-Length')) > maks) return otkaz(413, tvardeGolyamo);
  const tekst = await req.text();
  if (tekst.length > maks) return otkaz(413, tvardeGolyamo);
  try { const t = JSON.parse(tekst); if (t && typeof t === 'object') return t; } catch { /* отказът е долу */ }
  return otkaz(400, 'Заявката не може да се прочете.');
}
/** Файл от писмо. Само познатите картинки се отварят в браузъра, всичко друго се сваля. */
async function fayl(danni, az, n, id) {
  const r = await danni.prilozhenie(az, n, decodeURIComponent(id));
  if (r.greshka) return kato(r);
  const vid = r.vid.toLowerCase().split(';')[0], kartinka = KARTINKI.includes(vid);
  return new Response(r.telo, { headers: { 'Content-Type': kartinka ? vid : 'application/octet-stream', 'Content-Disposition': `${kartinka ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(r.ime ?? 'fayl').replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'" } });
}
async function pismo(danni, az, url, tsyaloto, kartinki) {
  const r = await danni.pismo(az, url.searchParams.get('n'), tsyaloto);
  if (r.greshka) return new Response(`<!DOCTYPE html><meta charset="utf-8"><p style="font:16px sans-serif">${r.greshka}</p>`, { status: r.status, headers: zaglavki(url.origin, false) });
  return new Response(r.html, { headers: zaglavki(url.origin, kartinki) });
}
/** Клиентската част. Всичко се търси по потвърдения имейл на влезлия, а не по нещо, което браузърът праща. */
async function klient(req, deystvie, danni, token, url) {
  const tGost = otBiskvitka(req, 'tiket'), gost = tGost ? await danni.gost(tGost) : null, ip = req.headers.get('CF-Connecting-IP') ?? '';
  const chovek = token ? await danni.koy(token) : null, az = chovek && { profil: chovek.profil, imeyl: chovek.imeyl, ime: chovek.ime, klient: true };
  const golemi = 'Файловете са твърде големи.';
  if (deystvie === 'GET moi/az') return otgovor({ az: az && { ime: az.ime, imeyl: az.imeyl, ekip: Boolean(chovek.rolya) }, gost: gost && { n: gost.tiket, nomer: gost.nomer }, uslugi: await danni.uslugi() });
  if (['POST moi/kod', 'POST moi/vlez', 'POST moi/izlez'].includes(deystvie)) {
    const t = await tyalo(req, 10_000, 'Заявката е твърде голяма.');
    if (t instanceof Response) return t;
    if (deystvie === 'POST moi/kod') return kato(await danni.poiskayKod(t, ip));
    let x = {}, b = biskvitka('tiket', '', 0);
    if (deystvie === 'POST moi/izlez') { if (tGost) await danni.izlezGost(tGost); } else {
      const { token: nov, ...o } = await danni.vlezSKod(t, ip);
      if (o.greshka) return kato(o);
      x = o; b = biskvitka('tiket', nov, SESIYA_MS);
    }
    const r = otgovor(x); r.headers.append('Set-Cookie', b); return r;
  }
  if (deystvie === 'POST moi/nov' && !az) {
    const moga = await danni.mozheLiGost(ip);
    if (moga.greshka) return kato(moga);
    const t = await tyalo(req, Math.ceil(MAKS_GOST * 1.4), golemi);
    if (t instanceof Response) return t;
    if (t.vlyazal) return otkaz(401, 'Сесията изтече. Влезте отново.');
    if (t.sayt) return otgovor({ nomer: 'SUP' }); // поле, което човек не вижда: попълват го само програми
    return kato(await danni.novOtKlient(null, t));
  }
  if (!az && (!gost || /moi\/(tiketi|nov)$/.test(deystvie))) return otkaz(401, 'Влезте отново.');
  // Влезлият може да е отворил с код и тикет от друг свой имейл, затова се опитват и двете права.
  const sPravo = async (rabota) => { const r = await rabota(az ?? gost); return az && gost && r.status === 404 ? rabota(gost) : r; };
  const f = /^GET moi\/prilozhenie\/(\d+)\/([^/]+)$/.exec(deystvie);
  if (f) return sPravo((k) => fayl(danni, k, f[1], f[2]));
  const n = url.searchParams.get('n');
  switch (deystvie) {
    case 'GET moi/tiketi': return kato(await danni.moite(az));
    case 'GET moi/tiket': return kato(await sPravo((k) => danni.moyat(k, n)));
    case 'GET moi/pismo': return sPravo((k) => pismo(danni, k, url, false, false));
    case 'GET moi/faylove': return kato(await sPravo((k) => danni.faylovete(k, n)));
  }
  if (req.method !== 'POST') return otkaz(404, 'Няма такъв адрес.');
  const t = await tyalo(req, MAKS_S_FAYLOVE, golemi);
  if (t instanceof Response) return t;
  switch (deystvie) {
    case 'POST moi/nov': return kato(await danni.novOtKlient(az, t));
    case 'POST moi/otgovor': return kato(await sPravo((k) => danni.otgovorOtKlient(k, t)));
    case 'POST moi/zatvori': return kato(await sPravo((k) => danni.zatvoriOtKlient(k, t.n)));
  }
  return otkaz(404, 'Няма такъв адрес.');
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), put = url.pathname, pishe = req.method === 'POST';
    if (!env.PRIMER && url.protocol === 'http:') { url.protocol = 'https:'; return new Response(null, { status: 301, headers: { Location: url.href } }); }
    if (url.origin !== env.OSNOVA) return otkaz(404, 'Няма такъв адрес.');
    if (!put.startsWith('/api/')) return env.STRANITSI.fetch(req);
    if (!pishe && req.method !== 'GET') return otkaz(405, 'Непозволен метод.');
    if (!env.PRIMER && !env.OTVOREN) return otkaz(503, 'Системата още не е отворена.');
    const danni = dannite(ctx.exports), token = otBiskvitka(req, 'sesiya'), q = url.searchParams, deystvie = `${req.method} ${put.slice(5)}`;

    // ---- вход през id: адреси, които браузърът отваря сам
    switch (deystvie) {
      case 'GET auth/buladmin/start': {
        const { kam: adres, ...x } = await vlizane.nachalo(env, env.OSNOVA);
        return kam(adres, biskvitka('vhod', await danni.zapomni({ ...x, ekip: q.has('ekip') }, VHOD_MS), VHOD_MS));
      }
      case 'GET auth/buladmin/callback': {
        const kray = biskvitka('vhod', '', 0), t = otBiskvitka(req, 'vhod'), x = t && (await danni.vzemi(t)), ekran = x?.ekip ? '/ekip/' : '/';
        if (!x || x.state !== q.get('state') || !q.get('code')) return kam(`${ekran}?greshka=vhod`, kray);
        try { return kam(ekran, kray, biskvitka('sesiya', await danni.novaSesiya(await vlizane.kray(env, env.OSNOVA, q.get('code'), x)), SESIYA_MS)); } catch (g) { console.error('Влизане през id:', g?.message); return kam(`${ekran}?greshka=vhod`, kray); }
      }
      // Само локално: вход без id, за да се видят екраните.
      case 'GET primer/vlez': {
        if (!env.PRIMER) break;
        const m = q.get('kato') ?? (q.has('klient') ? 'elena@example.com' : env.ADMINI.split(/[\s,;]+/)[0]);
        return kam(q.has('klient') ? '/' : '/ekip/', biskvitka('sesiya', await danni.novaSesiya({ profil: `primer-${m}`, imeyl: m, ime: PRIMERNI[m] ?? m, sKod: !q.has('bezkod') }), SESIYA_MS));
      }
    }

    let t = {};
    if (pishe) {
      // Чужд сайт не може да прати JSON от името на влезлия човек.
      const origin = req.headers.get('Origin');
      if ((origin && origin !== url.origin) || !req.headers.get('Content-Type')?.startsWith('application/json')) return otkaz(403, 'Заявката не идва от support.buladmin.eu.');
      if (deystvie === 'POST izlez') {
        if (token) await danni.izlez(token);
        const r = otgovor({ kam: `${env.ID_ADRES}/izhod/?ot=support` }); r.headers.append('Set-Cookie', biskvitka('sesiya', '', 0)); return r;
      }
    }
    if (deystvie === 'POST otsenka') { t = await tyalo(req, 10_000, 'Коментарът е твърде дълъг.'); return t instanceof Response ? t : kato(await danni.otseni(t)); }
    if (put.startsWith('/api/moi/')) return klient(req, deystvie, danni, token, url);
    const az = token ? await danni.koy(token) : null;
    if (!az) return otkaz(401, 'Влезте отново.');
    if (!az.rolya) return otkaz(403, 'Този профил няма достъп до екрана на екипа. Управител може да го добави от „Настройки“.');
    if (pishe) {
      t = await tyalo(req, ['POST otgovor', 'POST novo'].includes(deystvie) ? MAKS_S_FAYLOVE : MAKS_TYALO, 'Файловете са над 15 MB общо.');
      if (t instanceof Response) return t;
    }

    if (deystvie === 'GET az') return otgovor({ ime: az.ime, imeyl: az.imeyl, rolya: az.rolya, kod: !az.sKod, ...(az.sKod && { broy: await danni.broy(az) }) });
    if (!az.sKod) {
      if (deystvie === 'POST kod') return kato(await danni.pratiKod(token, az));
      if (deystvie === 'POST proverikod') return kato(await danni.proveriKod(token, t.kod));
      return otgovor({ greshka: 'Въведете кода от имейла.', kod: true }, 401);
    }

    const f = /^GET prilozhenie\/(\d+)\/([^/]+)$/.exec(deystvie), n = q.get('n');
    if (f) return fayl(danni, az, f[1], f[2]);
    switch (deystvie) {
      case 'GET pismo': return pismo(danni, az, url, q.has('tsyaloto'), q.has('kartinki'));
      case 'GET pregled': return new Response(await danni.pregled(az, n, q.has('chas'), q.get('ot')), { headers: zaglavki(url.origin, false) });
      case 'GET spisak': return kato(await danni.spisak(az, { pogled: q.get('pogled'), tarsi: q.get('q'), predi: q.get('predi'), sluzhitel: q.get('sluzhitel'), etiket: q.get('etiket'), kutiya: q.get('kutiya'), prioritet: q.get('prioritet') }));
      case 'GET zayavka': return kato(await danni.zayavka(az, n));
      case 'GET faylove': return kato(await danni.faylovete(az, n));
      case 'GET novo': return kato(await danni.novata(az));
      case 'GET podpis': return kato(await danni.podpisat(az));
      case 'POST podpis': return kato(await danni.zapaziPodpis(az, t));
      case 'POST poemi': return kato(await danni.poemi(az, t.n, t.vmesto));
      case 'POST vazlozhi': return kato(await danni.vazlozhi(az, t.n, t.komu));
      case 'POST priklyuchi': return kato(await danni.priklyuchi(az, t.n));
      case 'POST otvori': return kato(await danni.otvori(az, t.n));
      case 'POST belezhka': return kato(await danni.belezhka(az, t.n, t.tekst));
      case 'POST chernova': return kato(await danni.chernova(az, t.n, t.tekst));
      case 'POST otgovor': return kato(await danni.otgovor(az, t));
      case 'POST novo': return kato(await danni.novo(az, t));
      case 'POST napomni': return kato(await danni.napomni(az, t.n, t.dni));
      case 'POST prioritet': return kato(await danni.prioritet(az, t.n, t.prioritet));
      case 'POST etiket': return kato(await danni.etiket(az, t.n, t.etiket));
      case 'GET shabloni': return kato(await danni.shabloni(az));
      case 'POST shabloni': return kato(await danni.zapaziShablon(az, t));
      case 'POST shabloni/iztriy': return kato(await danni.iztriyShablon(az, t.n));
      case 'GET izvestiya': return kato(await danni.klyuchZaIzvestiya());
      case 'POST ustroystvo': return kato(await danni.ustroystvo(az, t));
      case 'POST ustroystvo/mahni': return kato(await danni.mahniUstroystvo(az, t));
    }
    const zaUpravitel = {
      'GET nastroyki': () => danni.nastroyki(), 'POST nastroyki': () => danni.zapaziNastroyki(t), 'POST ekip': () => danni.dobavi(t), 'POST izvadi': () => danni.izvadi(az, t),
      'POST etiketi': () => danni.zapaziEtiket(t), 'POST etiketi/iztriy': () => danni.iztriyEtiket(t.n), 'GET otchet': () => danni.otchet(az, q.get('period'), q.get('kutiya')), 'POST kutii': () => danni.zapaziKutiya(az, t),
      'POST razpredeli': () => danni.razpredeli(t), 'POST razpredeli/mahni': () => danni.mahniAdres(t),
    };
    if (Object.hasOwn(zaUpravitel, deystvie)) return az.rolya === 'upravitel' ? kato(await zaUpravitel[deystvie]()) : otkaz(403, 'Това може само управител.');
    return otkaz(404, 'Няма такъв адрес.');
  },
};
