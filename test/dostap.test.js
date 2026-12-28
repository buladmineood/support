// Кой влиза, какво вижда и как се показва чуждо писмо.
import { afterEach, expect, test, vi } from 'vitest';
import { brauzar, danni, kutiya, OSNOVA, procheti, sluzhitel } from './pomosht.js';
afterEach(() => vi.restoreAllMocks());
const s_ = async (x, danni_) => x.b.set('__Host-support_sesiya', await danni().novaSesiya({ profil: 'p', imeyl: 'maria@firma.example.com', ime: 'Мария', sKod: true, ...danni_ }));

test('без вход и без достъп нищо не се вижда; махнат служител губи достъпа веднага', async () => {
  const x = brauzar();
  for (const pat of ['az', 'spisak', 'zayavka?n=1', 'pismo?n=1', 'faylove?n=1', 'prilozhenie/1/a', 'nastroyki', 'podpis']) expect((await x.api(pat)).status, pat).toBe(401);
  await s_(x, { imeyl: 'klient@example.com' });
  for (const pat of ['az', 'spisak', 'zayavka?n=1', 'pismo?n=1', 'faylove?n=1', 'prilozhenie/1/a', 'nastroyki', 'podpis']) expect((await x.api(pat)).status, pat).toBe(403);
  const g = await sluzhitel('nov@firma.example.com', 'Нов');
  expect((await g.api('spisak')).status).toBe(200);
  expect((await g.api('nastroyki')).status).toBe(403); expect((await g.api('ekip', { imeyl: 'x@example.com' })).status).toBe(403);
  const shef = brauzar(); await s_(shef);
  expect((await shef.api('izvadi', { imeyl: 'nov@firma.example.com' })).status).toBe(200);
  expect((await g.api('spisak')).status).toBe(401);
  await s_(g, { imeyl: 'nov@firma.example.com' });
  expect((await g.api('podpis', { ime: 'Нов' })).status).toBe(403); // подписът не връща достъпа
});
test('без код от телефона се иска код, който не остава в общата кутия', async () => {
  const s = await kutiya(), x = brauzar(); await s_(x, { sKod: false });
  expect(await x.api('spisak')).toMatchObject({ status: 401, x: { kod: true } });
  expect((await x.zayavka('/api/pismo?n=1')).status).toBe(401);
  expect((await x.api('kod', {})).status).toBe(200);
  expect(s.kodove[0]).toMatchObject({ saveToSentItems: false, message: { toRecipients: [{ emailAddress: { address: 'maria@firma.example.com' } }] } });
  expect(s.kodove[0].message.subject).not.toMatch(/\d{6}/);
  const kod = />(\d{6})</.exec(s.kodove[0].message.body.content)[1];
  expect((await x.api('proverikod', { kod: kod === '000000' ? '000001' : '000000' })).status).toBe(422);
  expect((await x.api('proverikod', { kod })).status).toBe(200);
  expect((await x.api('spisak')).status).toBe(200);
});
test('вход през id: чужд state и чуждо потвърждение не минават', async () => {
  const x = brauzar(), r = await x.zayavka('/api/auth/buladmin/start'), u = new URL(r.headers.get('Location'));
  expect(u.origin).toBe('https://id.test'); expect(Object.fromEntries(u.searchParams)).toMatchObject({ client_id: 'support', redirect_uri: `${OSNOVA}/api/auth/buladmin/callback`, code_challenge_method: 'S256' });
  const potvarzhdenie = (oshte) => vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ id_token: `x.${btoa(JSON.stringify({ iss: 'https://id.test', aud: 'support', nonce: u.searchParams.get('nonce'), exp: Date.now() / 1000 + 60, sub: 's', email: 'Maria@firma.example.com', email_verified: true, amr: ['mfa'], ...oshte }))}.x` }));
  potvarzhdenie({ aud: 'booking' });
  expect((await x.zayavka(`/api/auth/buladmin/callback?code=k&state=${u.searchParams.get('state')}`)).headers.get('Location')).toBe('/?greshka=vhod');
  const y = brauzar(), v = new URL((await y.zayavka('/api/auth/buladmin/start')).headers.get('Location'));
  potvarzhdenie({ nonce: v.searchParams.get('nonce') });
  const b = new Map(y.b);
  expect((await y.zayavka('/api/auth/buladmin/callback?code=k&state=chuzhd')).headers.get('Location')).toBe('/?greshka=vhod');
  for (const [k, z] of b) y.b.set(k, z);
  expect((await y.zayavka(`/api/auth/buladmin/callback?code=k&state=${v.searchParams.get('state')}`)).headers.get('Location')).toBe('/?greshka=vhod'); // белегът е за един опит
  const w = new URL((await y.zayavka('/api/auth/buladmin/start')).headers.get('Location'));
  potvarzhdenie({ nonce: w.searchParams.get('nonce') });
  expect((await y.zayavka(`/api/auth/buladmin/callback?code=k&state=${w.searchParams.get('state')}`)).headers.get('Location')).toBe('/');
  expect((await y.api('az')).x).toMatchObject({ imeyl: 'maria@firma.example.com', rolya: 'upravitel', kod: false });
});
test('чужд сайт не може да пише от името на служителя', async () => {
  const x = await sluzhitel();
  const pusni = (headers) => x.zayavka('/api/podpis', { method: 'POST', headers, body: '{"ime":"Х"}' });
  expect((await pusni({ 'Content-Type': 'application/json', Origin: 'https://zlo.example' })).status).toBe(403);
  expect((await pusni({ 'Content-Type': 'text/plain' })).status).toBe(403);
});
test('чуждо писмо излиза без скриптове и без картинки от интернет; вградените се виждат', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = `h${Math.random()}@example.com`;
  s.vlez({ from: { emailAddress: { address: m } }, body: { contentType: 'html', content: '<script>alert(1)</script><img src="cid:logo@1"><img src="https://sledi.example/x.png">' }, faylove: [{ id: 'f/1=', name: 'logo.png', contentType: 'image/png', contentId: '<logo@1>', isInline: true, danni: 'PNG' }, { id: 'f2', name: 'стр"аница.html', contentType: 'text/html', size: 9, isInline: false, danni: '<script>' }] });
  await procheti();
  const { n } = (await x.api(`spisak?q=${m}`)).x.zayavki[0], p = (await x.api(`zayavka?n=${n}`)).x.pisma[0].n;
  const r = await x.zayavka(`/api/pismo?n=${p}`), csp = r.headers.get('Content-Security-Policy'), html = await r.text();
  expect(csp).toContain("default-src 'none'"); expect(csp).toMatch(/^sandbox /); expect(csp).not.toMatch(/allow-scripts|script-src|allow-forms|https:[; ]/);
  expect(html).toContain(`src="/api/prilozhenie/${p}/f%2F1%3D"`);
  expect((await x.zayavka(`/api/pismo?n=${p}&kartinki`)).headers.get('Content-Security-Policy')).toContain(' https:;');
  const k = await x.zayavka(`/api/prilozhenie/${p}/f%2F1%3D`); expect(k.headers.get('Content-Type')).toBe('image/png'); expect(await k.text()).toBe('PNG');
  const f = await x.zayavka(`/api/prilozhenie/${p}/f2`);
  expect(f.headers.get('Content-Type')).toBe('application/octet-stream'); expect(f.headers.get('Content-Disposition')).toMatch(/^attachment; filename\*=UTF-8''[\w%.-]+$/); await f.text();
  expect((await x.api(`faylove?n=${p}`)).x.faylove).toEqual([{ id: 'f2', ime: 'стр"аница.html', razmer: 9 }]);
});
test('справката за лични данни намира тикетите по имейла', async () => {
  const s = await kutiya(), x = await sluzhitel(), m = `ld${Math.random()}@example.com`; s.vlez({ from: { emailAddress: { address: m } } }); await procheti();
  const { n } = (await x.api(`spisak?q=${m}`)).x.zayavki[0]; await x.api(`zayavka?n=${n}`); await x.api('belezhka', { n, tekst: 'Тайна' });
  const r = await danni().obrabotvane({ profil: 'x', imeyl: m.toUpperCase() });
  expect(r.nameren).toBe(true); expect(r.danni[0].redove).toContainEqual(['Вътрешна бележка', 'Тайна']); expect(r.zapisi.map((z) => z.kakvo)).toContain('Отвори тикета');
  expect((await danni().obrabotvane({ imeyl: '' })).nameren).toBe(false);
});
test('екипът се връща в своя екран след вход, клиентът в началото', async () => {
  for (const [pat, kam] of [['?ekip', '/ekip/'], ['', '/']]) {
    const x = brauzar(), u = new URL((await x.zayavka(`/api/auth/buladmin/start${pat}`)).headers.get('Location'));
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ id_token: `x.${btoa(JSON.stringify({ iss: 'https://id.test', aud: 'support', nonce: u.searchParams.get('nonce'), exp: Date.now() / 1000 + 60, sub: 's', email: 'klient@example.com', email_verified: true }))}.x` }));
    expect((await x.zayavka(`/api/auth/buladmin/callback?code=k&state=${u.searchParams.get('state')}`)).headers.get('Location')).toBe(kam);
    expect((await x.api('moi/az')).x.az).toMatchObject({ imeyl: 'klient@example.com', ekip: false }); expect((await x.api('az')).status).toBe(403);
  }
});
