// Номера, кой какво е обработил, изпращане и какво става, когато Microsoft не отговори.
import { afterEach, expect, test, vi } from 'vitest';
import { brauzar, budilnik, danni, KUTIYA, kutiya, procheti, sluzhitel } from './pomosht.js';
afterEach(() => vi.restoreAllMocks());
const adres = (m, ime = '') => ({ emailAddress: { address: m, name: ime } });
const tarsi = async (x, q) => (await x.api(`spisak?q=${encodeURIComponent(q)}`)).x.zayavki;
let br = 0; const nov = () => `klient${++br}.${Math.random().toString(36).slice(2)}@example.com`;
const otgovori = async (x, n, oshte = {}) => { const { x: z } = await x.api(`zayavka?n=${n}`); return x.api('otgovor', { n, do: z.kam.join(','), kopie: '', tekst: 'Здравейте', posledno: z.poslednoPismo, ...oshte }); };

test('ново писмо става тикет с номер, веднъж; отговорът на клиента остава в нея', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov();
  const p = s.vlez({ subject: 'Данъчна ОЦЕНКА', from: adres(m, 'Елена') });
  await procheti(); await procheti();
  const [z, ...drugi] = await tarsi(x, m);
  expect(drugi).toEqual([]);
  expect(z).toMatchObject({ tema: 'Данъчна ОЦЕНКА', sastoyanie: 'nova', poel: null, neprochetena: true });
  expect(z.nomer).toBe(`SUP-${z.n + 1000}`);
  expect((await tarsi(x, `оценка ${z.nomer.toLowerCase()}`)).map((y) => y.n)).toEqual([z.n]); // кирилица, без значение от буквите
  s.vlez({ subject: 'Re: Данъчна ОЦЕНКА', conversationId: p.conversationId, from: adres(m) }); await procheti();
  expect((await x.api(`zayavka?n=${z.n}`)).x.pisma).toHaveLength(2);
  expect(s.zayavki.every((y) => y.prefer === 'IdType="ImmutableId"')).toBe(true);
});
test('номер в темата важи само за участник в тикета', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(), chuzhd = nov();
  s.vlez({ from: adres(m) }); await procheti();
  const [z] = await tarsi(x, m);
  s.vlez({ subject: `Re: Въпрос [${z.nomer}]`, from: adres(m) }); s.vlez({ subject: `Re: Въпрос [${z.nomer}]`, from: adres(chuzhd) }); await procheti();
  expect((await x.api(`zayavka?n=${z.n}`)).x.pisma).toHaveLength(2);
  const [d] = await tarsi(x, chuzhd);
  expect(d.n).not.toBe(z.n);
  expect(d.tema).not.toContain('SUP-');
});
test('отговорът носи номера, стила, подписа и цитата; вижда се кой е отговорил', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov();
  s.vlez({ subject: 'RE: Fwd: Договор', from: adres(m) }); await procheti();
  const [z] = await tarsi(x, m);
  expect(await otgovori(x, z.n, { tekst: 'Готово е.\n\n- **първо**\n- <script>\n\nhttps://www.buladmin.eu/a.' })).toMatchObject({ status: 200 });
  const p = s.poslednoto(), html = p.body.content;
  expect(p.subject).toBe(`Re: Договор [${z.nomer}]`);
  expect(p.toRecipients).toEqual([{ emailAddress: { address: m } }]);
  expect(html).toContain('<li style="margin:0 0 4px"><b>първо</b></li>'); expect(html).not.toContain('<script>');
  expect(html).toContain('<a href="https://www.buladmin.eu/a"');
  for (const t of ['Мария Петрова', 'Експерт', 'tel:+359881234567', 'signature-logo.png', 'ЕИК 209083825']) expect(html).toContain(t);
  expect(html.indexOf('Мария Петрова')).toBeLessThan(html.indexOf('ЦИТАТ')); expect(html).toMatch(/<body lang="bg"><table/);
  await procheti(); // „Изпратени“ връща същото писмо
  const { x: e } = await x.api(`zayavka?n=${z.n}`);
  expect(e.pisma).toHaveLength(2); expect(e.pisma[1]).toMatchObject({ vhod: false, koy: 'Мария Петрова', otkas: expect.stringContaining('Готово') });
  expect(e).toMatchObject({ sastoyanie: 'chaka', poel: 'Мария Петрова', otgovoril: 'Мария Петрова' });
  expect(e.hod.filter((y) => y.vid === 'otgovor')).toHaveLength(1);
  s.vlez({ conversationId: 'друг', subject: p.subject, from: adres(m) }); await procheti();
  expect((await x.api(`zayavka?n=${z.n}`)).x.sastoyanie).toBe('raboti');
});
test('двама служители: заета тикет, ново писмо по време на писане, възлагане', async () => {
  const s = await kutiya(), a = await sluzhitel(), b = await sluzhitel('georgi@firma.example.com', 'Георги Иванов'), m = nov();
  const p = s.vlez({ from: adres(m) }); await procheti();
  const [z] = await tarsi(a, m);
  expect((await a.api('poemi', { n: z.n })).status).toBe(200);
  expect(await b.api('poemi', { n: z.n })).toMatchObject({ status: 409, x: { zaeta: true } });
  expect(await otgovori(b, z.n)).toMatchObject({ status: 409, x: { potvardi: true, greshka: expect.stringContaining('Мария Петрова') } });
  const posledno = (await a.api(`zayavka?n=${z.n}`)).x.poslednoPismo;
  s.vlez({ conversationId: p.conversationId, from: adres(m) }); await procheti();
  expect(await otgovori(a, z.n, { posledno })).toMatchObject({ status: 409, x: { novo: true } });
  expect(s.poslednoto()).toBeUndefined();
  expect((await otgovori(b, z.n, { vaprekiTova: true })).status).toBe(200);
  expect((await a.api(`zayavka?n=${z.n}`)).x).toMatchObject({ poel: 'Мария Петрова', otgovoril: 'Георги Иванов' });
  expect((await b.api('poemi', { n: z.n, vmesto: 'maria@firma.example.com' })).status).toBe(200);
  expect((await a.api('vazlozhi', { n: z.n, komu: 'nyakoy@example.com' })).status).toBe(422);
  expect((await a.api('priklyuchi', { n: z.n })).status).toBe(200);
  expect((await a.api(`zayavka?n=${z.n}`)).x).toMatchObject({ sastoyanie: 'priklyuchena', priklyuchil: 'Мария Петрова' });
  expect((await a.api('spisak?pogled=priklyucheni&sluzhitel=georgi@firma.example.com')).x.zayavki.map((y) => y.n)).toContain(z.n);
  s.vlez({ conversationId: p.conversationId, from: adres(m) }); await procheti();
  expect((await a.api(`zayavka?n=${z.n}`)).x.sastoyanie).toBe('raboti');
});
test('отговор направо от Outlook се вписва с името на служителя', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(), p = s.vlez({ from: adres(m) }); await procheti();
  s.vlez({ papka: 'sentitems', conversationId: p.conversationId, from: adres(KUTIYA), sender: adres('petya@firma.example.com', 'Петя'), toRecipients: [adres(m)] });
  s.vlez({ papka: 'sentitems', from: adres(KUTIYA), sender: adres(KUTIYA), toRecipients: [adres(nov())] }); // без тикет: пропуска се
  await procheti();
  const [z] = await tarsi(x, m);
  expect(z).toMatchObject({ sastoyanie: 'chaka', otgovoril: 'Петя' });
});
test('отказ от Microsoft: нищо не се вписва и черновата не остава', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(); s.vlez({ from: adres(m) }); await procheti();
  const [z] = await tarsi(x, m);
  s.greshka = (metod, pat) => (pat.endsWith('/send') ? Response.json({ error: { code: 'ErrorSendAsDenied' } }, { status: 403 }) : null);
  expect(await otgovori(x, z.n)).toMatchObject({ status: 502 });
  expect([...s.pisma.values()].filter((y) => y.isDraft)).toEqual([]);
  expect((await x.api(`zayavka?n=${z.n}`)).x.pisma).toHaveLength(1);
  s.greshka = () => null;
  expect((await otgovori(x, z.n)).status).toBe(200); // ключалката е свободна
});
test('загубен отговор при изпращане: няма втори опит и писмото се намира само', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(); s.vlez({ from: adres(m) }); await procheti();
  const [z] = await tarsi(x, m), izprashtaniya = () => s.zayavki.filter((y) => y.pat.endsWith('/send')).length;
  s.sledSend = () => Response.json({}, { status: 504 });
  expect((await otgovori(x, z.n)).status).toBe(200); // проверката казва, че е тръгнало
  expect(izprashtaniya()).toBe(1);
  s.greshka = (metod, pat) => (metod === 'GET' && /messages\/ch\d+(=|%3D)$/.test(pat) ? Response.json({}, { status: 400 }) : null);
  expect(await otgovori(x, z.n)).toMatchObject({ status: 502, x: { neyasno: true } });
  expect(izprashtaniya()).toBe(2);
  expect((await x.api(`zayavka?n=${z.n}`)).x.pisma).toHaveLength(2);
  await procheti();
  const { x: e } = await x.api(`zayavka?n=${z.n}`);
  expect(e.pisma).toHaveLength(3); expect(e.pisma[2].koy).toBe('Мария Петрова');
});
test('файлове: малък, голям на части, твърде голям', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(); s.vlez({ from: adres(m) }); await procheti();
  const [z] = await tarsi(x, m), fayl = (b, ime) => ({ ime, vid: 'application/pdf', danni: new Uint8Array(b).fill(65).toBase64() });
  expect((await otgovori(x, z.n, { faylove: [fayl(10, 'a/b.pdf'), fayl(4_000_000, 'golyam.pdf')] })).status).toBe(200);
  expect(s.poslednoto().faylove).toMatchObject([{ name: 'a_b.pdf', contentBytes: btoa('A'.repeat(10)) }]);
  expect(s.kachvane).toEqual([{ del: 'bytes 0-3276799/4000000', broy: 3276800 }, { del: 'bytes 3276800-3999999/4000000', broy: 723200 }]);
  expect((await otgovori(x, z.n, { faylove: [fayl(8e6, 'a'), fayl(8e6, 'b')] })).status).toBe(413);
});
test('ново писмо получава номер; грешен адрес не тръгва', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov();
  for (const do_ of ['', 'грешен', KUTIYA]) expect((await x.api('novo', { do: do_, tema: 'Т', tekst: 'Т' })).status).toBe(422);
  const r = await x.api('novo', { do: m, tema: 'Оферта', tekst: 'Здравейте' });
  expect(r.status).toBe(200);
  expect(s.poslednoto().subject).toBe(`Оферта [SUP-${r.x.n + 1000}]`);
  s.vlez({ conversationId: s.poslednoto().conversationId, from: adres(m) }); await procheti();
  expect((await x.api(`zayavka?n=${r.x.n}`)).x).toMatchObject({ sastoyanie: 'raboti', kam: [m] });
});
test('потвърждение с номера само когато е включено и не до машини', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(), bez = nov();
  s.sled = Date.now() + 60_000;
  s.vlez({ from: adres(bez) }); await procheti(); await budilnik();
  expect(s.poslednoto()).toBeUndefined();
  await danni().zapaziKutiya({}, { adres: KUTIYA, avto: true });
  s.vlez({ from: adres(m) }); s.vlez({ from: adres(`noreply@${m.split('@')[0]}.example.com`) }); s.vlez({ from: adres(nov()), internetMessageHeaders: [{ name: 'List-Unsubscribe', value: '<x>' }] }); s.vlez({ from: adres(nov()), internetMessageHeaders: [{ name: 'Auto-Submitted', value: 'auto-replied' }] });
  await procheti(); await budilnik();
  const prateni = [...s.pisma.values()].filter((y) => y.papka === 'sentitems');
  expect(prateni.map((y) => y.toRecipients[0].emailAddress.address)).toEqual([m]);
  expect((await tarsi(x, m))[0]).toMatchObject({ sastoyanie: 'nova', poel: null, otgovoril: null }); // още чака човек
  await danni().zapaziKutiya({}, { adres: KUTIYA, avto: false });
});
test('кой е поел се вижда и в Outlook, а чуждите категории остават', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov(), p = s.vlez({ from: adres(m), categories: ['Важно'] }); await procheti();
  const [z] = await tarsi(x, m);
  await x.api('poemi', { n: z.n }); await budilnik();
  expect(p.categories).toEqual(['Важно', z.nomer, 'Поел: Мария Петрова']);
  await x.api('priklyuchi', { n: z.n }); await budilnik();
  expect(p).toMatchObject({ categories: ['Важно', z.nomer, 'Поел: Мария Петрова', 'Приключен'], isRead: true });
});
test('Microsoft не отговаря: списъкът казва, четенето продължава; изтекъл белег се подновява', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = nov();
  s.greshka = () => Response.json({ error: { code: 'ErrorAccessDenied' } }, { status: 403 });
  await procheti();
  expect((await x.api('spisak')).x.kutii).toMatchObject([{ adres: KUTIYA, greshka: { kod: 403 } }]);
  let vednazh = true;
  s.greshka = (metod, pat) => { if (vednazh && pat.includes('/inbox/')) { vednazh = false; return Response.json({ error: { code: 'syncStateNotFound' } }, { status: 410 }); } return null; };
  s.vlez({ from: adres(m) }); await procheti();
  expect((await x.api('spisak')).x.kutii[0].greshka).toBeNull();
  expect(await tarsi(x, m)).toHaveLength(1);
});
