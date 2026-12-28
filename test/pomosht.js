// Общото за тестовете: браузър с бисквитки и имитация на кутията в Microsoft 365.
import { exports } from 'cloudflare:workers';
import { env, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { vi } from 'vitest';
import { Graph } from '../src/graph.js';

export const OSNOVA = 'https://support.test', KUTIYA = 'support@buladmin.eu';
export const danni = () => exports.Zayavki.getByName('zayavki');
export function brauzar() {
  const b = new Map();
  const zayavka = async (pat, init = {}) => {
    const r = await exports.default.fetch(new Request(OSNOVA + pat, { redirect: 'manual', ...init, headers: { ...init.headers, Cookie: [...b].map(([k, v]) => `${k}=${v}`).join('; ') } }));
    for (const x of r.headers.getSetCookie()) { const [, k, v] = /^([^=]+)=([^;]*)/.exec(x); if (v) b.set(k, v); else b.delete(k); }
    return r;
  };
  const api = async (pat, telo) => { const r = await zayavka(`/api/${pat}`, telo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(telo) }); return { status: r.status, x: await r.json() }; };
  return { b, zayavka, api };
}
/** Влязъл служител с готов подпис. */
export async function sluzhitel(imeyl = 'maria@firma.example.com', ime = 'Мария Петрова') {
  const x = brauzar();
  await danni().dobavi({ imeyl });
  x.b.set('__Host-support_sesiya', await danni().novaSesiya({ profil: imeyl, imeyl, ime, sKod: true }));
  await x.api('podpis', { ime, dlazhnost: 'Експерт', telefon: '+359 88 123 4567' });
  return x;
}
let broyach = 0; // общ за всички кутии: базата остава между тестовете в един файл
const adres = (m, ime = '') => ({ emailAddress: { address: m, name: ime } });
/** Кутия в паметта, която отговаря като Microsoft Graph. `s.greshka(metod, pat)` може да върне отговор вместо нея. */
export async function kutiya() {
  const k = await crypto.subtle.generateKey({ name: 'RSA-PSS', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['sign', 'verify']);
  Object.assign(env, { SP_TENANT: 'org', SP_KLIENT: 'klient', SP_SERTIFIKAT: 'x', SP_KLYUCH: btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey('pkcs8', k.privateKey)))) });
  const s = { pisma: new Map(), zayavki: [], kodove: [], kachvane: [], greshka: () => null, sled: Date.now() - 600_000 };
  s.vlez = (x = {}) => {
    const i = ++broyach, m = { id: `v${i}=`, papka: 'inbox', nomer: i, kutiya: KUTIYA, conversationId: `r${i}`, subject: 'Въпрос', from: adres('klient@example.com', 'Клиент'), sender: adres('klient@example.com'), toRecipients: [adres(KUTIYA)], ccRecipients: [], replyTo: [], receivedDateTime: new Date(s.sled += 1000).toISOString(), sentDateTime: new Date(s.sled).toISOString(), bodyPreview: 'Здравейте', body: { contentType: 'html', content: '<p>Здравейте</p>' }, hasAttachments: false, isDraft: false, categories: [], internetMessageHeaders: [], faylove: [], ...x };
    s.pisma.set(m.id, m); return m;
  };
  s.poslednoto = () => [...s.pisma.values()].filter((m) => m.papka === 'sentitems').at(-1);
  const otgovori = (metod, u, telo, init) => {
    const c = u.pathname.split('/').map(decodeURIComponent), papka = /mailFolders\/(\w+)\/messages\/delta/.exec(u.pathname)?.[1];
    if (papka) {
      const ot = Number(u.searchParams.get('sled') ?? 0), novi = [...s.pisma.values()].filter((m) => m.papka === papka && m.kutiya === c[3] && m.nomer > ot);
      return Response.json({ value: novi, '@odata.deltaLink': `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(c[3])}/mailFolders/${papka}/messages/delta?sled=${broyach}` });
    }
    if (u.pathname.endsWith('/sendMail')) { s.kodove.push(telo); return new Response(null, { status: 202 }); }
    const id = c[5], m = s.pisma.get(id), nova = (x) => { const i = ++broyach, d = { ...s.vlez({ id: `ch${i}=`, conversationId: `n${i}`, from: adres(KUTIYA), sender: adres(KUTIYA), ...x }), papka: 'drafts', isDraft: true }; s.pisma.set(d.id, d); return Response.json(d, { status: 201 }); };
    if (metod === 'POST' && !id) return nova({ ...telo, kutiya: c[3] });
    if (m && m.kutiya !== c[3]) return Response.json({ error: { code: 'ErrorItemNotFound' } }, { status: 404 });
    if (!m) return Response.json({ error: { code: 'ErrorItemNotFound' } }, { status: 404 });
    if (c[6] === 'createReply') return nova({ kutiya: m.kutiya, conversationId: m.conversationId, body: { contentType: 'html', content: `<html><head></head><body lang="bg"><hr>ЦИТАТ ${m.body.content}</body></html>` } });
    if (c[6] === 'send') { Object.assign(m, { papka: 'sentitems', isDraft: false, nomer: ++broyach, sentDateTime: new Date(s.sled += 1000).toISOString() }); if (m.toRecipients.some((x) => x.emailAddress.address === m.kutiya)) s.kopie = s.vlez({ kutiya: m.kutiya, conversationId: m.conversationId, subject: m.subject, from: adres(m.kutiya), sender: adres(m.kutiya) }); return s.sledSend?.() ?? new Response(null, { status: 202 }); }
    if (c[6] === 'attachments') {
      if (c[7] === 'createUploadSession') return Response.json({ uploadUrl: 'https://outlook.office.com/kachi' });
      if (metod === 'POST') { m.faylove.push(telo); return Response.json({}, { status: 201 }); }
      const f = m.faylove.find((y) => y.id === c[7]);
      if (c[8] === '$value') return new Response(f.danni);
      return Response.json(c[7] ? f : { value: m.faylove });
    }
    if (metod === 'PATCH') Object.assign(m, telo);
    if (metod === 'DELETE') { s.pisma.delete(id); return new Response(null, { status: 204 }); }
    return Response.json(m);
  };
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (a, init = {}) => {
    const adr = String(a?.url ?? a);
    if (adr.startsWith('https://login.')) return Response.json({ access_token: 'j', expires_in: 3600 });
    if (adr === 'https://outlook.office.com/kachi') { s.kachvane.push({ del: init.headers['Content-Range'], avt: init.headers.Authorization, broy: init.body.length }); return Response.json({}); }
    if (!adr.startsWith('https://graph.microsoft.com/')) throw new Error(`Неочаквана заявка: ${adr}`);
    const metod = init.method, u = new URL(adr), telo = init.body && JSON.parse(init.body);
    s.zayavki.push({ metod, pat: u.pathname, telo, prefer: init.headers.Prefer });
    return s.greshka(metod, u.pathname) ?? otgovori(metod, u, telo, init);
  });
  await runInDurableObject(danni(), (o) => { o.graf = new Graph(env); });
  return s;
}
export const procheti = async () => { await danni().sinhronizirai(); };
export const budilnik = () => runDurableObjectAlarm(danni());
