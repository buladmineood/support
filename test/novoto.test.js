// Готови отговори, срокове, напомняния, известия, етикети, оценка, отчет, автоматичен отговор и скрито копие.
import { env, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { b64url } from '../src/obshti.js';
import * as izvestiya from '../src/izvestiya.js';
import { NACHALNO } from '../src/vreme.js';
import { budilnik, danni, KUTIYA, kutiya, procheti, sluzhitel } from './pomosht.js';
const adres = (m, ime = '') => ({ emailAddress: { address: m, name: ime } });
const VINAGI = { grafik: Array(7).fill(['00:00', '23:59']), praznitsi: false, pochivni: [] };
const DNES = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Sofia' }).format(Date.now());
const UPR = 'maria@firma.example.com', GEO = 'georgi@firma.example.com';
let br = 0; const nov = () => `gost${++br}.${Math.random().toString(36).slice(2)}@example.com`;
const sql = (q, ...a) => runInDurableObject(danni(), (o, s) => s.storage.sql.exec(q, ...a).toArray());
const namer = async (x, m) => (await x.api(`spisak?q=${encodeURIComponent(m)}`)).x.zayavki[0];
const vizh = async (x, n) => (await x.api(`zayavka?n=${n}`)).x;
const otgovori = async (x, n, oshte = {}) => { const z = await vizh(x, n); return x.api('otgovor', { n, do: z.kam.join(','), tekst: 'Здравейте', posledno: z.poslednoPismo, ...oshte }); };
const naImeyl = (s) => s.kodove.map((k) => ({ do: k.message.toRecipients[0].emailAddress.address, tema: k.message.subject }));
beforeEach(async () => { await runInDurableObject(danni(), (o) => { o.env.PRIMER = ''; }); });
afterEach(async () => {
  vi.restoreAllMocks();
  for (const t of ['ustroystva', 'izvestiya', 'napomnyaniya', 'etiketi', 'opashka', 'shabloni', 'razpredelenie']) await sql(`DELETE FROM ${t}`);
  await danni().zapaziNastroyki({ srokove: Array(4).fill(0), vreme: VINAGI }); await danni().zapaziKutiya({}, { adres: KUTIYA, avto: false, otsenka: false, komu: '' });
});

test('готовите отговори: свои, общи и кой може да ги променя', async () => {
  await kutiya(); const a = await sluzhitel(GEO, 'Георги Иванов'), b = await sluzhitel('petya@firma.example.com', 'Петя'), u = await sluzhitel();
  expect((await a.api('shabloni', { ime: '', tekst: 'x' })).status).toBe(422);
  await a.api('shabloni', { ime: 'Мой', tekst: 'Здравейте, {име}' }); await a.api('shabloni', { ime: 'Общ', tekst: '{номер}', obsht: true });
  const pri = async (x) => (await x.api('shabloni')).x.shabloni;
  expect((await pri(a)).map((s) => s.ime)).toEqual(['Мой', 'Общ']);
  const [obsht, ...drugi] = await pri(b), moy = (await pri(a))[0];
  expect(drugi).toEqual([]); expect(obsht).toMatchObject({ ime: 'Общ', ot: 'Георги Иванов', moga: false });
  expect((await b.api('shabloni', { n: obsht.n, ime: 'Х', tekst: 'Х' })).status).toBe(404);
  expect((await u.api('shabloni/iztriy', { n: moy.n })).status).toBe(404); // личният не е и за управителя
  expect((await u.api('shabloni', { n: obsht.n, ime: 'Общ 2', tekst: 'Т', obsht: true })).status).toBe(200);
  expect((await a.api('shabloni/iztriy', { n: moy.n })).status).toBe(200);
  expect((await pri(a)).map((s) => s.ime)).toEqual(['Общ 2']);
});
test('скрито копие, бутон за час и номер в текста', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(), tayno = nov(); s.vlez({ from: adres(m) }); await procheti();
  const z = await namer(x, m);
  expect((await otgovori(x, z.n, { skrito: 'грешен' })).status).toBe(422);
  expect((await otgovori(x, z.n, { skrito: `${tayno}, ${m}`, tekst: 'Номер {номер}', chas: true })).status).toBe(200);
  const p = s.poslednoto();
  expect(p.bccRecipients).toEqual([{ emailAddress: { address: tayno } }]);
  expect(p.body.content).toContain(`Номер ${z.nomer}`); expect(p.body.content).toContain('https://booking.buladmin.eu/'); expect(p.body.content).not.toContain(tayno);
  expect((await vizh(x, z.n)).pisma.at(-1)).toMatchObject({ skrito: [{ imeyl: tayno }], kopie: [] });
  await otgovori(x, z.n); expect(s.poslednoto().body.content).not.toContain('booking.buladmin.eu');
  await x.api('chernova', { n: z.n, tekst: 'Проба' });
  expect(await (await x.zayavka(`/api/pregled?n=${z.n}&chas`)).text()).toContain('Запазете час');
  expect((await x.api('novo', { do: m, skrito: tayno, tema: 'Т', tekst: 'Т' })).status).toBe(200);
  expect(s.poslednoto().bccRecipients[0].emailAddress.address).toBe(tayno);
});
test('автоматичният отговор е според работното време', async () => {
  const s = await kutiya(); const x = await sluzhitel(); s.sled = Date.now() + 60_000;
  expect((await x.api('nastroyki', { tekstove: { raboten: 'без номер', pochiven: '{номер}' } })).status).toBe(422);
  expect((await x.api('nastroyki', { vreme: VINAGI, tekstove: { raboten: 'ОТВОРЕНО {номер}', pochiven: 'ЗАТВОРЕНО {номер} до {отваряме}' } })).status).toBe(200);
  await x.api('kutii', { adres: KUTIYA, avto: true, chas: true });
  s.vlez({ from: adres(nov()) }); await procheti(); await budilnik();
  expect(s.poslednoto().body.content).toMatch(/ОТВОРЕНО SUP-\d+/); expect(s.poslednoto().body.content).toContain('Запазете час');
  await x.api('nastroyki', { vreme: { ...VINAGI, pochivni: [DNES()] } });
  s.vlez({ from: adres(nov()) }); await procheti(); await budilnik();
  expect(s.poslednoto().body.content).toMatch(/ЗАТВОРЕНО SUP-\d+ до (понеделник|вторник|сряда|четвъртък|петък|събота|неделя), \d+ \p{L}+, 0:00 ч\./u);
  expect((await x.api('nastroyki', { vreme: { ...VINAGI, grafik: Array(7).fill(null) } })).status).toBe(422);
});
test('просрочен тикет: известие веднъж, после отговорът маха срока', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov();
  await x.api('nastroyki', { vreme: VINAGI, srokove: Array(4).fill(4) });
  await sql('UPDATE zayavki SET prosrochena = 1');
  s.vlez({ from: adres(m, 'Елена'), receivedDateTime: new Date(Date.now() - 5 * 3_600_000).toISOString() }); await procheti();
  const z = await namer(x, m);
  expect(z.prosrochena).toBe(true);
  await budilnik(); await budilnik();
  expect(naImeyl(s)).toEqual([{ do: UPR, tema: `Просрочен тикет ${z.nomer}` }]);
  expect((await x.api('spisak?pogled=prosrocheni')).x.zayavki.map((y) => y.n)).toContain(z.n);
  await otgovori(x, z.n);
  expect(await vizh(x, z.n)).toMatchObject({ srok: null, prosrochena: false });
  await x.api('nastroyki', { srokove: Array(4).fill(0) });
  s.vlez({ from: adres(m), conversationId: 'без срок' }); await procheti();
  expect((await namer(x, m)).srok).toBeNull();
});
test('напомняне: идва, когато клиентът мълчи, и отпада, когато пише или е приключено', async () => {
  const s = await kutiya(), x = await sluzhitel(GEO, 'Георги Иванов'), m = nov(), p = s.vlez({ from: adres(m) }); await procheti();
  const { n, nomer } = await namer(x, m);
  expect((await otgovori(x, n, { napomni: 3 })).status).toBe(200);
  const koga = (await vizh(x, n)).napomnyane;
  expect(koga).toBeGreaterThan(Date.now() + 2.9 * 86_400_000);
  await budilnik(); expect(naImeyl(s)).toEqual([]);
  await sql('UPDATE napomnyaniya SET koga = 1'); await budilnik();
  expect(naImeyl(s)).toEqual([{ do: GEO, tema: `Напомняне за ${nomer}` }]);
  expect(await vizh(x, n)).toMatchObject({ sastoyanie: 'raboti', napomnyane: null });
  await x.api('napomni', { n, dni: 1 }); s.vlez({ from: adres(m), conversationId: p.conversationId }); await procheti();
  expect((await vizh(x, n)).napomnyane).toBeNull();
  await x.api('napomni', { n, dni: 1 }); await x.api('priklyuchi', { n });
  expect((await vizh(x, n)).napomnyane).toBeNull();
  expect((await x.api('napomni', { n, dni: 1 })).status).toBe(422);
});
test('етикет по дума, с възлагане; само управител ги прави', async () => {
  const s = await kutiya(), u = await sluzhitel(), g = await sluzhitel(GEO, 'Георги Иванов'), m = nov(), d = nov();
  expect((await g.api('etiketi', { ime: 'Х' })).status).toBe(403); expect((await g.api('otchet')).status).toBe(403);
  expect((await u.api('etiketi', { ime: 'Наследства', dumi: 'Наслед, завещан(', komu: GEO })).status).toBe(200);
  expect((await u.api('etiketi', { ime: 'наследства' })).status).toBe(422);
  s.vlez({ subject: 'Въпрос за НАСЛЕДНИЦИ', from: adres(m) }); s.vlez({ subject: 'Последно унаследяване', from: adres(d) }); await procheti();
  expect(await namer(u, m)).toMatchObject({ etiket: 'Наследства', poel: 'Георги Иванов', sastoyanie: 'raboti' });
  const z = await namer(u, d);
  expect(z).toMatchObject({ etiket: null, poel: null }); // „унаследяване“ не започва с думата
  const [e] = (await u.api('nastroyki')).x.etiketi;
  await g.api('etiket', { n: z.n, etiket: e.n });
  expect((await u.api(`spisak?pogled=otvoreni&etiket=${e.n}`)).x.zayavki).toHaveLength(2);
  await u.api('etiketi/iztriy', { n: e.n });
  expect((await namer(u, m)).etiket).toBeNull();
});
test('оценка: иска се веднъж след отговор, приема се само с ключа от писмото', async () => {
  const s = await kutiya(), x = await sluzhitel(), g = await sluzhitel(GEO, 'Георги Иванов'), m = nov(), bez = nov();
  await x.api('kutii', { adres: KUTIYA, otsenka: true });
  s.vlez({ from: adres(m) }); s.vlez({ from: adres(bez) }); await procheti();
  const z = await namer(x, m), y = await namer(x, bez);
  await otgovori(g, z.n, { priklyuchi: true }); await x.api('priklyuchi', { n: y.n });
  const predi = s.poslednoto(); await budilnik(); expect(s.poslednoto()).toBe(predi); // чак след час
  await sql("UPDATE opashka SET sled = 1 WHERE vid = 'otsenka'"); await budilnik();
  const p = s.poslednoto(), klyuch = /#k=([0-9a-f]{64})&amp;o=5/.exec(p.body.content)[1];
  expect(p.toRecipients[0].emailAddress.address).toBe(m); // без отговор от човек не се пита
  expect((await vizh(x, z.n)).sastoyanie).toBe('priklyuchena');
  const gost = { api: async (_, telo) => { const r = await exports.default.fetch(new Request('https://support.test/api/otsenka', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(telo) })); return { status: r.status, x: await r.json() }; } };
  expect(p.body.content).toContain('https://support.test/otsenka/#k=');
  expect((await gost.api('otsenka', { klyuch: 'a'.repeat(64), otsenka: 5 })).status).toBe(404);
  expect((await gost.api('otsenka', { klyuch, otsenka: 6 })).status).toBe(422);
  expect((await gost.api('otsenka', { klyuch, otsenka: 5 })).x).toMatchObject({ nomer: z.nomer, otsenka: 5 });
  await gost.api('otsenka', { klyuch, otsenka: 4, komentar: 'Бързо <b>' }); await gost.api('otsenka', { klyuch, otsenka: 4 });
  expect((await vizh(x, z.n)).otsenka).toEqual({ otsenka: 4, komentar: 'Бързо <b>' });
  const { x: o } = await x.api('otchet?period=mesets');
  expect(o.hora.find((h) => h.ime === 'Георги Иванов')).toMatchObject({ otsenka: 4, otsenki: 1 });
  expect(o.komentari[0]).toMatchObject({ nomer: z.nomer, komentar: 'Бързо <b>' });
  await x.api('otvori', { n: z.n }); await x.api('priklyuchi', { n: z.n });
  expect(await sql("SELECT * FROM opashka WHERE vid = 'otsenka'")).toEqual([]);
});
test('отчетът брои първия отговор в работно време и кой колко е свършил', async () => {
  const s = await kutiya(), x = await sluzhitel(), g = await sluzhitel(GEO, 'Георги Иванов');
  await x.api('nastroyki', { vreme: VINAGI, srokove: Array(4).fill(1) });
  const predi = (await x.api('otchet?period=mesets')).x, a = nov(), b = nov();
  const kogaVlez = Date.now() - 7_200_000 > Date.parse(`${DNES().slice(0, 7)}-01`) ? 7_200_000 : 60_000;
  s.vlez({ from: adres(a), receivedDateTime: new Date(Date.now() - kogaVlez).toISOString() }); s.vlez({ from: adres(b) }); await procheti();
  const z = await namer(x, a); await otgovori(g, z.n, { priklyuchi: true });
  const { x: o } = await x.api('otchet?period=mesets'), red = (y) => y.hora.find((h) => h.ime === 'Георги Иванов') ?? { otgovori: 0, priklyucheni: 0 };
  expect(o.ot_klienti - predi.ot_klienti).toBe(2); expect(o.bezOtgovor - predi.bezOtgovor).toBe(1); expect(o.kasno - predi.kasno).toBe(1);
  expect(red(o).otgovori - red(predi).otgovori).toBe(1); expect(red(o).priklyucheni - red(predi).priklyucheni).toBe(1);
  await x.api('novo', { do: nov(), tema: 'Т', tekst: 'Т' });
  expect((await x.api('otchet?period=mesets')).x.ot_nas - predi.ot_nas).toBe(1);
});

// ---- известия
const otB64 = (t) => Uint8Array.fromBase64(t, { alphabet: 'base64url' });
// Примерът от RFC 8291, раздел 5.
const TEL = { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' };
const abonament = (n) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: TEL });
/** Пуска известията покрай имитацията на пощата. */
function usluga(status = {}) {
  const prateni = [], poshta = globalThis.fetch.getMockImplementation();
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (a, init) => { if (!String(a).startsWith('https://fcm.')) return poshta(a, init); const n = String(a).split('/').at(-1); prateni.push({ n, zaglavki: init.headers }); return new Response(null, { status: status[n] ?? 201 }); });
  return prateni;
}
test('шифроването дава точно примера от стандарта; чужди адреси не се приемат', async () => {
  const yaven = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8', b = otB64(yaven), alg = { name: 'ECDH', namedCurve: 'P-256' };
  const jwk = { kty: 'EC', crv: 'P-256', x: b64url(b.slice(1, 33)), y: b64url(b.slice(33)) };
  const nasha = { publicKey: await crypto.subtle.importKey('jwk', jwk, alg, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' }, alg, true, ['deriveBits']) };
  expect(b64url(await izvestiya.shifrovay('When I grow up, I want to be a watermelon', TEL, { salt: otB64('DGv6ra1nlYgDCS1FRnbzlw'), nasha }))).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  expect(izvestiya.chist(abonament('a'))).toBeTruthy();
  for (const x of [null, {}, { ...abonament('a'), keys: {} }, ...['http://fcm.googleapis.com/x', 'https://zlo.test/x', 'https://fcm.googleapis.com.zlo.test/x', 'https://fcm.googleapis.com:8443/x', 'https://127.0.0.1/x', 'https://a@fcm.googleapis.com/x'].map((endpoint) => ({ endpoint, keys: TEL }))]) expect(izvestiya.chist(x), JSON.stringify(x)).toBeNull();
});
test('новият тикет стига до всички, поетата само до своя човек; махнат служител не получава', async () => {
  const s = await kutiya(), u = await sluzhitel(), g = await sluzhitel(GEO, 'Георги Иванов'), m = nov(), p = s.vlez({ from: adres(m) }); await procheti();
  const { n } = await namer(u, m); await g.api('poemi', { n }); await budilnik();
  const { x: { klyuch } } = await u.api('izvestiya');
  await u.api('ustroystvo', { abonament: abonament('u') }); await g.api('ustroystvo', { abonament: abonament('g') });
  const pr = usluga();
  s.vlez({ from: adres(m), conversationId: p.conversationId }); await procheti(); await budilnik();
  expect(pr.map((y) => y.n)).toEqual(['g']);
  const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(pr[0].zaglavki.Authorization), [gl, telo, podpis] = t.split('.'), alg = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' };
  expect(k).toBe(klyuch); expect(JSON.parse(new TextDecoder().decode(otB64(telo)))).toMatchObject({ aud: 'https://fcm.googleapis.com', sub: `mailto:${KUTIYA}` });
  expect(await crypto.subtle.verify(alg, await crypto.subtle.importKey('raw', otB64(k), alg, false, ['verify']), otB64(podpis), new TextEncoder().encode(`${gl}.${telo}`))).toBe(true);
  pr.length = 0; s.vlez({ from: adres(nov()) }); await procheti(); await budilnik();
  expect(pr.map((y) => y.n).sort()).toEqual(['g', 'u']);
  pr.length = 0; for (let i = 0; i < 5; i++) s.vlez({ from: adres(nov()) }); await procheti(); await budilnik();
  expect(pr).toHaveLength(2); // пет писма, по едно известие на човек
  await u.api('izvadi', { imeyl: GEO }); pr.length = 0; s.vlez({ from: adres(nov()) }); await procheti(); await budilnik();
  expect(pr.map((y) => y.n)).toEqual(['u']);
});
test('изчезнало устройство се забравя, а при временна грешка се опитва пак', async () => {
  const s = await kutiya(), u = await sluzhitel();
  await u.api('ustroystvo', { abonament: abonament('izchezna') }); await u.api('ustroystvo', { abonament: abonament('greshka') });
  expect((await u.api('ustroystvo', { abonament: { endpoint: 'https://zlo.test', keys: TEL } })).status).toBe(422);
  const pr = usluga({ izchezna: 410, greshka: 500 });
  s.vlez({ from: adres(nov()) }); await procheti(); await budilnik();
  expect(pr.map((y) => y.n).sort()).toEqual(['greshka', 'izchezna']);
  expect((await sql('SELECT endpoint FROM ustroystva')).map((y) => y.endpoint.split('/').at(-1))).toEqual(['greshka']);
  expect(await sql('SELECT opit FROM izvestiya')).toEqual([{ opit: 1 }]);
  await u.api('ustroystvo/mahni', { endpoint: abonament('greshka').endpoint });
  expect(await sql('SELECT * FROM ustroystva')).toEqual([]);
});
test('възложена от друг: известие по имейл, когато няма устройство', async () => {
  const s = await kutiya(), u = await sluzhitel(), m = nov(); await sluzhitel(GEO, 'Георги Иванов'); s.vlez({ from: adres(m) }); await procheti();
  const { n, nomer } = await namer(u, m);
  await u.api('vazlozhi', { n, komu: GEO }); await budilnik();
  expect(naImeyl(s)).toEqual([{ do: GEO, tema: `Възложен Ви е ${nomer}` }]);
  expect(s.kodove[0].message.body.content).toContain(`https://support.test/ekip/#z=${n}`);
});

test('{име}, {номер} и {служител} се попълват и когато са написани на ръка', async () => {
  const s = await kutiya(), x = await sluzhitel(), a = nov(), b = nov(); s.vlez({ from: adres(a, 'Елена') }); s.vlez({ from: adres(b) }); await procheti();
  const tekst = 'Здравейте, {име},\n\nНомер {номер}. { Служител }';
  for (const [m, pozdrav] of [[a, 'Здравейте, Елена,'], [b, 'Здравейте,<']]) {
    const z = await namer(x, m); await x.api('chernova', { n: z.n, tekst });
    expect(await (await x.zayavka(`/api/pregled?n=${z.n}`)).text()).toContain(pozdrav);
    expect((await otgovori(x, z.n, { tekst })).status).toBe(200);
    expect(s.poslednoto().body.content).toContain(pozdrav); expect(s.poslednoto().body.content).toContain(`Номер ${z.nomer}. Мария Петрова`);
  }
  expect((await x.api('novo', { do: nov(), tema: 'Т', tekst })).status).toBe(200);
  expect(s.poslednoto().body.content).not.toContain('{');
});
test('кутия за отдел: без достъп нищо от нея не се вижда, и от управител', async () => {
  const s = await kutiya(), u = await sluzhitel(), g = await sluzhitel(GEO, 'Георги Иванов'), p = await sluzhitel('petya@firma.example.com', 'Петя'), D = 'dpo@buladmin.eu', m = nov();
  expect((await g.api('kutii', { adres: D, hora: [GEO] })).status).toBe(403);
  for (const x of [{ adres: 'x@example.com', ime: 'Х' }, { adres: 'nova@buladmin.eu' }, { adres: D, ime: 'ДЛЗД', hora: [GEO], komu: 'petya@firma.example.com' }]) expect((await u.api('kutii', x)).status).toBe(422);
  expect((await u.api('kutii', { adres: D, ime: 'ДЛЗД', hora: [GEO, 'chuzhd@example.com'], komu: GEO })).status).toBe(200);
  await u.api('ustroystvo', { abonament: abonament('u') }); await g.api('ustroystvo', { abonament: abonament('g') });
  const pr = usluga(), vlyazlo = s.vlez({ kutiya: D, from: adres(m, 'Никола'), subject: 'Моите данни', faylove: [{ id: 'f', name: 'a', isInline: false, danni: 'x' }] }); await procheti(); await budilnik();
  expect(pr.map((y) => y.n)).toEqual(['g']);
  const z = await namer(g, m); expect(z).toMatchObject({ kutiya: { adres: D, ime: 'ДЛЗД' }, poel: 'Георги Иванов' });
  const { n } = z, pn = (await vizh(g, n)).pisma[0].n, predi = (await u.api('otchet')).x.ot_klienti;
  expect((await vizh(g, n)).hora.map((h) => h.imeyl)).toEqual([GEO]);
  for (const x of [u, p]) {
    expect(await namer(x, m)).toBeUndefined(); expect((await x.api(`spisak?q=${m}&kutiya=${D}`)).x.zayavki).toEqual([]);
    for (const a of [`zayavka?n=${n}`, `pismo?n=${pn}`, `faylove?n=${pn}`, `prilozhenie/${pn}/f`]) expect((await x.zayavka(`/api/${a}`)).status, a).toBe(404);
    for (const [a, t] of [['poemi', { vmesto: GEO }], ['vazlozhi', { komu: UPR }], ['priklyuchi'], ['otvori'], ['belezhka', { tekst: 'х' }], ['chernova', { tekst: 'х' }], ['napomni', { dni: 1 }], ['etiket', { etiket: '' }], ['otgovor', { do: m, tekst: 'х', posledno: 1e9 }]]) expect((await x.api(a, { n, ...t })).status, a).toBe(404);
    expect((await x.api('novo', { ot: D, do: m, tema: 'Т', tekst: 'Т' })).status).toBe(403);
  }
  expect((await g.api('vazlozhi', { n, komu: UPR })).status).toBe(422);
  // Отговорът излиза от същата кутия, с нейния адрес в подписа.
  expect((await otgovori(g, n)).status).toBe(200);
  expect(s.poslednoto()).toMatchObject({ kutiya: D }); expect(s.poslednoto().body.content).toContain(`mailto:${D}`);
  // Същият разговор и номер в общата поща правят отделна тикет.
  s.vlez({ from: adres(m), conversationId: vlyazlo.conversationId, subject: `Re: [${z.nomer}]` }); await procheti();
  expect((await namer(u, m)).n).not.toBe(n);
  expect((await u.api('otchet')).x.ot_klienti).toBe(predi + 1);
  // Отнет достъп: тикетът става свободна, а изтеклото напомняне не издава нищо.
  await g.api('chernova', { n, tekst: 'тайно' }); await u.api('kutii', { adres: D, hora: ['petya@firma.example.com'], komu: '' });
  expect((await g.api(`zayavka?n=${n}`)).status).toBe(404); expect((await vizh(p, n)).poel).toBeNull();
  expect(await sql('SELECT * FROM chernovi WHERE zayavka = ?', n)).toEqual([]);
  await u.api('kutii', { adres: D, hora: [] });
});
test('просрочена в отдел без управител: известие до хората с достъп; спряна кутия не се чете', async () => {
  const s = await kutiya(), u = await sluzhitel(), D = 'dpo@buladmin.eu', m = nov(); await sluzhitel(GEO, 'Георги Иванов');
  await u.api('nastroyki', { srokove: Array(4).fill(4) }); await sql('UPDATE zayavki SET prosrochena = 1');
  await u.api('kutii', { adres: D, ime: 'ДЛЗД', hora: [GEO] });
  s.vlez({ kutiya: D, from: adres(m), receivedDateTime: new Date(Date.now() - 5 * 3_600_000).toISOString() }); await procheti(); await budilnik();
  expect(naImeyl(s).map((y) => y.do)).toEqual([GEO]);
  await u.api('kutii', { adres: D, aktivna: false, hora: [] }); s.zayavki.length = 0; await procheti();
  expect(s.zayavki.some((y) => y.pat.includes('dpo'))).toBe(false); expect(s.zayavki.some((y) => y.pat.includes('support'))).toBe(true);
  expect((await u.api('kutii', { adres: KUTIYA, aktivna: false })).status).toBe(200);
  expect((await u.api('nastroyki')).x.kutii[0]).toMatchObject({ adres: KUTIYA, aktivna: true }); // общата не се спира
  await u.api('kutii', { adres: D, aktivna: true });
});
test('списък с адреси: тикетът отива при служителя; адресът е пред домейна, етикета и кутията', async () => {
  const s = await kutiya(), u = await sluzhitel(), g = await sluzhitel(GEO, 'Георги Иванов'), PET = 'petya@firma.example.com', a = 'Shef@Stroy.example.com'; await sluzhitel(PET, 'Петя');
  expect((await g.api('razpredeli', { adresi: a, komu: GEO })).status).toBe(403);
  for (const x of [{ adresi: '', komu: GEO }, { adresi: a, komu: 'chuzhd@example.com' }, { adresi: `${a} грешен`, komu: GEO }, { adresi: '@gmail.com', komu: GEO }]) expect((await u.api('razpredeli', x)).status, JSON.stringify(x)).toBe(422);
  expect((await u.api('nastroyki')).x.razpredelenie).toEqual([]);
  await u.api('razpredeli', { adresi: '@stroy.example.com\nedin@example.com, dva@example.com', komu: PET }); await u.api('razpredeli', { adresi: a, komu: GEO });
  await u.api('etiketi', { ime: 'Оферти', dumi: 'оферта', komu: UPR }); await u.api('kutii', { adres: KUTIYA, komu: UPR });
  const prati = async (m, kade = {}) => { const v = s.vlez({ subject: 'Оферта', from: adres(m), ...kade }); await procheti(); const [z] = await sql('SELECT poel FROM zayavki WHERE n = (SELECT zayavka FROM pisma WHERE id = ?)', v.id); return z.poel; };
  expect(await prati('shef@stroy.example.com')).toBe(GEO); expect(await prati('drug@stroy.example.com')).toBe(PET);
  expect(await prati('dva@example.com')).toBe(PET); expect(await prati('x@podstroy.example.com')).toBe(UPR);
  expect(await prati('edin@example.com', { kutiya: 'dpo@buladmin.eu' })).toBeNull(); // Петя няма достъп до ДЛЗД
  expect((await danni().obrabotvane({ imeyl: 'EDIN@example.com' })).danni[0]).toMatchObject({ ime: 'Списък с адреси' });
  await u.api('razpredeli/mahni', { adres: a }); expect(await prati('shef@stroy.example.com')).toBe(PET);
  await u.api('izvadi', { imeyl: PET }); expect((await u.api('nastroyki')).x.razpredelenie).toEqual([]);
});
