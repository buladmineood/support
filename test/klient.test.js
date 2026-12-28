// Клиентът: тикет от сайта със и без вход, и какво не бива да вижда.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { runInDurableObject } from 'cloudflare:test';
import { brauzar, budilnik, danni, KUTIYA, kutiya, procheti, sluzhitel } from './pomosht.js';
const adres = (m, ime = '') => ({ emailAddress: { address: m, name: ime } });
let br = 0; const nov = () => `kl${++br}.${Math.random().toString(36).slice(2)}@example.com`;
const sql = (q, ...a) => runInDurableObject(danni(), (o, s) => s.storage.sql.exec(q, ...a).toArray());
const namer = async (x, m) => (await x.api(`spisak?q=${encodeURIComponent(m)}`)).x.zayavki;
const otgovori = async (x, n, oshte = {}) => { const { x: z } = await x.api(`zayavka?n=${n}`); return x.api('otgovor', { n, do: z.kam.join(','), tekst: 'Здравейте', posledno: z.poslednoPismo, ...oshte }); };
async function klient(imeyl, ime = 'Елена Тодорова') { const x = brauzar(); x.b.set('__Host-support_sesiya', await danni().novaSesiya({ profil: imeyl, imeyl, ime, sKod: false })); return x; }
beforeEach(async () => { await sql('DELETE FROM granitsi'); });
afterEach(async () => { vi.restoreAllMocks(); await sql('DELETE FROM opashka'); await danni().zapaziKutiya({}, { adres: KUTIYA, avto: false, otsenka: false }); });

test('тикет без вход: влиза в кутията с номер, веднъж, а отговорът отива при клиента', async () => {
  const s = await kutiya(), x = await sluzhitel(), g = brauzar(), m = nov();
  const { uslugi } = (await g.api('moi/az')).x; expect(uslugi.map((u) => u.ime)).toContain('Cloud');
  const r = await g.api('moi/nov', { ime: 'Елена', imeyl: m.toUpperCase(), tema: 'Не тръгва [SUP-1001]', tekst: 'Празна <b>страница</b>', usluga: uslugi.find((u) => u.ime === 'Cloud').n, faylove: [{ ime: 'a.png', vid: 'image/png', danni: btoa('PNG') }] });
  expect(r.status).toBe(200);
  const p = s.poslednoto();
  expect(p).toMatchObject({ subject: `Не тръгва [${r.x.nomer}]`, toRecipients: [{ emailAddress: { address: KUTIYA } }], replyTo: [{ emailAddress: { address: m } }], faylove: [{ name: 'a.png' }] });
  expect(p.body.content).toContain('&#60;b&#62;'); expect(p.body.content).toContain('имейлът не е потвърден');
  await procheti(); await procheti(); // копията във „Изпратени“ и „Входящи“ не правят втори тикет
  const vsichki = await namer(x, m); expect(vsichki).toHaveLength(1);
  expect(vsichki[0]).toMatchObject({ n: r.x.n, sastoyanie: 'nova', etiket: 'Cloud', ot_sayta: 'forma', neprochetena: true });
  expect((await x.api(`zayavka?n=${r.x.n}`)).x).toMatchObject({ kam: [m], pisma: [{ vhod: true, ot: m, prez: 'forma', faylove: true }] });
  expect(await namer(x, KUTIYA)).toEqual([]);
  await x.api('poemi', { n: r.x.n }); await budilnik();
  expect(s.kopie.categories).toContain(r.x.nomer); // в Outlook се отбелязва писмото във „Входящи“
  expect((await otgovori(x, r.x.n)).status).toBe(200);
  expect(s.poslednoto().toRecipients).toEqual([{ emailAddress: { address: m } }]);
  s.vlez({ from: adres(m), conversationId: s.poslednoto().conversationId }); await procheti();
  expect((await namer(x, m))[0]).toMatchObject({ n: r.x.n, sastoyanie: 'raboti' });
});
test('формата отказва празно, грешно, твърде голямо и твърде много; капанът не прави тикет', async () => {
  const s = await kutiya(), g = brauzar(), dobro = { ime: 'Е', imeyl: nov(), tema: 'Т', tekst: 'Т' };
  for (const x of [{ ime: '' }, { imeyl: 'грешен' }, { imeyl: KUTIYA }, { tema: ' ' }]) { await sql('DELETE FROM granitsi'); expect((await g.api('moi/nov', { ...dobro, ...x })).status, JSON.stringify(x)).toBe(422); }
  await sql('DELETE FROM granitsi');
  expect((await g.api('moi/nov', { ...dobro, faylove: [{ ime: 'a', danni: new Uint8Array(5.1 * 1024 * 1024).fill(1).toBase64() }] })).status).toBe(413);
  expect((await g.api('moi/nov', { ...dobro, sayt: 'x' })).status).toBe(200);
  expect((await g.api('moi/nov', { ...dobro, vlyazal: true })).status).toBe(401);
  expect(s.poslednoto()).toBeUndefined();
  expect((await g.zayavka('/api/moi/nov', { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: 'https://zlo.example' }, body: '{}' })).status).toBe(403);
  await sql('DELETE FROM granitsi');
  const st = []; for (let i = 0; i < 6; i++) st.push((await g.api('moi/nov', { ...dobro, imeyl: nov() })).status);
  expect(st).toEqual([200, 200, 200, 200, 200, 429]);
});
const kodOt = (s) => />([A-Z2-9]{4}-[A-Z2-9]{4})</.exec(s.kodove.at(-1).message.body.content)[1];
test('без профил: номер и код по имейл отварят само този тикет', async () => {
  const s = await kutiya(), x = await sluzhitel(), g = brauzar(), m = nov(), telo = { ime: 'Купете сега', imeyl: m, tema: 'zlo.example', tekst: 'zlo.example' };
  const { n, nomer } = (await g.api('moi/nov', telo)).x, drug = (await g.api('moi/nov', { ...telo, imeyl: nov() })).x;
  await sql('DELETE FROM opashka WHERE zayavka != ?', n); await budilnik();
  expect(s.kodove).toHaveLength(1); expect(s.kodove[0]).toMatchObject({ saveToSentItems: false, message: { subject: `Вашият тикет [${nomer}]`, toRecipients: [{ emailAddress: { address: m } }] } });
  expect(s.kodove[0].message.body.content).not.toMatch(/zlo|Купете/); // непознат не праща свой текст до чужд имейл през нас
  const kod = kodOt(s); expect(JSON.stringify(await sql('SELECT * FROM kodove'))).not.toContain(kod.replace('-', ''));
  expect((await g.api(`moi/tiket?n=${n}`)).status).toBe(401);
  for (const y of [{ nomer, kod: 'AAAA-AAAA' }, { nomer: drug.nomer, kod }, { nomer: 'SUP-999999', kod }, { nomer, kod: '' }, {}]) expect((await g.api('moi/vlez', y)).status, JSON.stringify(y)).toBe(422);
  expect((await x.api(`zayavka?n=${n}`)).x.potvarden).toBe(false);
  const r = await g.api('moi/vlez', { nomer: nomer.toLowerCase(), kod: kod.toLowerCase().replace('-', ' ') }); expect(r).toEqual({ status: 200, x: { n } });
  expect((await g.api('moi/az')).x).toMatchObject({ az: null, gost: { n, nomer } }); expect((await x.api(`zayavka?n=${n}`)).x.potvarden).toBe(true);
  const { x: z } = await g.api(`moi/tiket?n=${n}`); expect(z.pisma).toHaveLength(1);
  const p = await g.zayavka(`/api/moi/pismo?n=${z.pisma[0].n}`); expect(p.status).toBe(200); await p.text();
  const chuzhdo = (await x.api(`zayavka?n=${drug.n}`)).x.pisma[0].n;
  expect((await g.api(`moi/tiket?n=${drug.n}`)).status).toBe(404); expect((await g.api(`moi/faylove?n=${chuzhdo}`)).status).toBe(404); expect((await g.api('moi/otgovor', { n: drug.n, tekst: 'x' })).status).toBe(404);
  expect((await g.api('moi/tiketi')).status).toBe(401); expect((await g.api('spisak')).status).toBe(401);
  expect((await g.api('moi/otgovor', { n, tekst: 'Още' })).status).toBe(200); expect((await x.api(`zayavka?n=${n}`)).x.pisma.at(-1)).toMatchObject({ ot: m, prez: 'kod' });
  // и при втори тикет от същия имейл кодът отваря само своя
  const vtori = (await brauzar().api('moi/nov', telo)).x; expect((await g.api(`moi/tiket?n=${vtori.n}`)).status).toBe(404);
  const vlyazal = await klient(nov()); vlyazal.b.set('__Host-support_tiket', g.b.get('__Host-support_tiket')); expect((await vlyazal.api(`moi/tiket?n=${n}`)).status).toBe(200);
  expect((await g.api('moi/zatvori', { n })).status).toBe(200); await g.api('moi/izlez', {}); expect((await g.api(`moi/tiket?n=${n}`)).status).toBe(401);
});
test('нов код: само до имейла на тикета, старият спира, опитите са ограничени', async () => {
  const s = await kutiya(), x = await sluzhitel(), g = brauzar(), m = nov(); s.vlez({ from: adres(m) }); await procheti(); // тикет по пощата
  const [{ n, nomer }] = await namer(x, m);
  expect((await g.api('moi/kod', { nomer, imeyl: nov() }))).toEqual({ status: 200, x: { ok: true } }); await budilnik(); expect(s.kodove).toHaveLength(0);
  expect((await g.api('moi/kod', { nomer, imeyl: m }))).toEqual({ status: 200, x: { ok: true } }); await budilnik(); const star = kodOt(s);
  expect((await g.api('moi/vlez', { nomer, kod: star })).status).toBe(200);
  await g.api('moi/kod', { nomer, imeyl: m }); await budilnik(); const novKod = kodOt(s);
  expect((await g.api(`moi/tiket?n=${n}`)).status).toBe(401); expect((await g.api('moi/vlez', { nomer, kod: star })).status).toBe(422); expect((await g.api('moi/vlez', { nomer, kod: novKod })).status).toBe(200);
  await g.api('moi/kod', { nomer, imeyl: m }); await budilnik(); await g.api('moi/kod', { nomer, imeyl: m }); await budilnik(); expect(s.kodove).toHaveLength(3);
  let st; for (let i = 0; i < 21; i++) st = (await g.api('moi/vlez', { nomer, kod: 'AAAAAAAA' })).status; expect(st).toBe(429);
});
test('клиентът вижда само своите тикети и само писмата до него', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(), a = await klient(m), b = await klient(nov()), KOLEGA = nov();
  s.vlez({ from: adres(m), subject: 'Моят', faylove: [{ id: 'f', name: 'a.txt', contentType: 'text/plain', isInline: false, danni: 'x' }] }); await procheti();
  const [z] = await namer(x, m); await x.api('belezhka', { n: z.n, tekst: 'ТАЙНА' });
  await otgovori(x, z.n, { do: KOLEGA, tekst: 'Само за колега' }); await otgovori(x, z.n, { do: m, skrito: KOLEGA, tekst: 'За клиента' });
  s.vlez({ from: adres(KOLEGA), conversationId: s.poslednoto().conversationId, bodyPreview: 'Вътрешно' }); await procheti();
  const vsichki = (await x.api(`zayavka?n=${z.n}`)).x.pisma; expect(vsichki).toHaveLength(4);
  expect((await a.api('moi/tiketi')).x.tiketi.map((t) => t.n)).toEqual([z.n]);
  const { x: moy } = await a.api(`moi/tiket?n=${z.n}`), tsyal = JSON.stringify(moy);
  expect(moy.pisma.map((p) => p.vhod)).toEqual([true, false]);
  for (const t of ['ТАЙНА', 'колега', 'Вътрешно', KOLEGA, '"hod"', 'prioritet']) expect(tsyal, t).not.toContain(t);
  const negovi = vsichki.filter((p) => p.ot === m || p.do.some((y) => y.imeyl === m)); expect(negovi).toHaveLength(2);
  for (const p of vsichki) { const st = negovi.includes(p) ? 200 : 404, r = await a.zayavka(`/api/moi/pismo?n=${p.n}`); expect(r.status, p.otkas).toBe(st); await r.text(); expect((await a.api(`moi/faylove?n=${p.n}`)).status).toBe(st); }
  const f = await a.zayavka(`/api/moi/prilozhenie/${vsichki[0].n}/f`); expect(f.status).toBe(200); await f.text();
  for (const pat of [`moi/tiket?n=${z.n}`, `moi/pismo?n=${vsichki[0].n}`, `moi/faylove?n=${vsichki[0].n}`, `moi/prilozhenie/${vsichki[0].n}/f`]) { expect((await b.zayavka(`/api/${pat}`)).status, pat).toBe(404); expect((await brauzar().zayavka(`/api/${pat}`)).status, pat).toBe(401); }
  expect((await b.api('moi/otgovor', { n: z.n, tekst: 'x' })).status).toBe(404); expect((await b.api('moi/zatvori', { n: z.n })).status).toBe(404);
  for (const pat of ['spisak', `zayavka?n=${z.n}`, `pismo?n=${vsichki[0].n}`, 'nastroyki']) expect((await a.api(pat)).status, pat).toBe(403);
});
test('влязъл клиент: отговаря, затваря и отваря отново; екипът го вижда', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(), a = await klient(m);
  const { n } = (await a.api('moi/nov', { tema: 'Т', tekst: 'Т', imeyl: 'chuzhd@example.com', vlyazal: true })).x;
  await procheti(); expect((await namer(x, m))[0]).toMatchObject({ n, imeyl: m, ime: 'Елена Тодорова', ot_sayta: 'profil' }); // имейлът е от профила
  const posledno = (await x.api(`zayavka?n=${n}`)).x.poslednoPismo;
  expect((await a.api('moi/otgovor', { n, tekst: 'Още нещо' })).status).toBe(200);
  expect((await otgovori(x, n, { posledno })).x).toMatchObject({ novo: true });
  expect((await otgovori(x, n)).status).toBe(200);
  expect((await a.api('moi/tiket?n=' + n)).x).toMatchObject({ sastoyanie: 'chaka', pisma: [{ vhod: true }, { vhod: true }, { vhod: false, koy: 'Мария Петрова' }] });
  expect((await a.api('moi/zatvori', { n })).status).toBe(200); expect((await a.api('moi/zatvori', { n })).status).toBe(200);
  const z = (await x.api(`zayavka?n=${n}`)).x; expect(z).toMatchObject({ sastoyanie: 'priklyuchena', priklyuchil: 'Клиентът' }); expect(z.hod.filter((h) => h.vid === 'priklyuchi')).toHaveLength(1);
  expect((await x.api('otchet?period=mesets')).x.hora.some((h) => h.ime === 'Клиентът')).toBe(false);
  await a.api('moi/otgovor', { n, tekst: 'Пак се появи' }); await procheti();
  expect((await x.api(`zayavka?n=${n}`)).x).toMatchObject({ sastoyanie: 'raboti', pisma: { length: 4 } });
});
test('Microsoft отказва: тикет не остава; при неясен отговор се намира сам, веднъж', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(), a = await klient(m);
  s.greshka = (metod, pat) => (pat.endsWith('/send') ? Response.json({}, { status: 403 }) : null);
  expect((await a.api('moi/nov', { tema: 'Т', tekst: 'Т' })).status).toBe(502); expect(await namer(x, m)).toEqual([]);
  s.sledSend = () => Response.json({}, { status: 504 });
  s.greshka = (metod, pat) => (metod === 'GET' && /messages\/ch\d+(=|%3D)$/.test(pat) ? Response.json({}, { status: 400 }) : null);
  expect(await a.api('moi/nov', { tema: 'Т', tekst: 'Т' })).toMatchObject({ status: 502, x: { neyasno: true } });
  await procheti(); await procheti();
  const z = await namer(x, m); expect(z).toHaveLength(1); expect((await x.api(`zayavka?n=${z[0].n}`)).x.pisma).toMatchObject([{ vhod: true, ot: m }]);
});
test('приоритетът сменя срока и реда в списъка', async () => {
  const s = await kutiya(), x = await sluzhitel(), VINAGI = { grafik: Array(7).fill(['00:00', '23:59']), praznitsi: false, pochivni: [] };
  await x.api('nastroyki', { vreme: VINAGI, srokove: [40, 20, 10, 1] }); expect((await x.api('nastroyki', { srokove: [1, 2, 3] })).status).toBe(422);
  const a = nov(), b = nov(); s.vlez({ from: adres(a), receivedDateTime: new Date(Date.now() - 2 * 3_600_000).toISOString() }); s.vlez({ from: adres(b) }); await procheti();
  const [z] = await namer(x, a); expect(z).toMatchObject({ prioritet: 1, prosrochena: false });
  expect((await x.api('prioritet', { n: z.n, prioritet: 7 })).status).toBe(422); expect((await x.api('prioritet', { n: z.n, prioritet: 3 })).status).toBe(200);
  expect((await namer(x, a))[0]).toMatchObject({ prioritet: 3, prosrochena: true });
  expect((await x.api('spisak?pogled=novi')).x.zayavki[0].n).toBe(z.n); expect((await x.api('spisak?pogled=novi&prioritet=3')).x.zayavki.map((y) => y.n)).toEqual([z.n]);
  await sql("UPDATE zayavki SET sastoyanie = 'nova'"); for (let i = 0; i < 55; i++) s.vlez({ from: adres(nov()) }); await procheti();
  const p1 = (await x.api('spisak?pogled=novi')).x, p2 = (await x.api(`spisak?pogled=novi&predi=${p1.oshte}`)).x, n = [...p1.zayavki, ...p2.zayavki].map((y) => y.n);
  expect(p1.zayavki).toHaveLength(50); expect(new Set(n).size).toBe(n.length); expect(p2.oshte).toBeNull(); expect(n).toHaveLength(p1.broy.novi);
});
