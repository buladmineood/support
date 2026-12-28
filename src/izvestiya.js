// Известия в браузъра и на телефона (Web Push). Текстът се шифрова за самото устройство по RFC 8291, а подателят се доказва по RFC 8292.
import { b64url } from './obshti.js';

const utf = new TextEncoder(), EC = 'P-256';
const otB64 = (t) => Uint8Array.fromBase64(String(t), { alphabet: 'base64url' });
const zaedno = (...x) => new Uint8Array(x.flatMap((y) => [...y]));
// Адресът идва от браузъра. Приемат се само услугите на Google, Mozilla, Apple и Microsoft, за да не праща сървърът другаде.
const pozvolen = (host) => host === 'fcm.googleapis.com' || ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'].some((k) => host.endsWith(k));

/** Абонаментът от браузъра, или null. */
export function chist(x) {
  try {
    const a = new URL(x.endpoint), p256dh = otB64(x.keys.p256dh), auth = otB64(x.keys.auth);
    if (a.protocol !== 'https:' || a.port || a.username || a.href.length > 1000 || !pozvolen(a.hostname) || p256dh.length !== 65 || p256dh[0] !== 4 || auth.length !== 16) return null;
    return { endpoint: a.href, p256dh: b64url(p256dh), auth: b64url(auth) };
  } catch { return null; }
}
export async function novKlyuch() {
  const k = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: EC }, true, ['sign', 'verify']);
  return { yaven: b64url(await crypto.subtle.exportKey('raw', k.publicKey)), taen: await crypto.subtle.exportKey('jwk', k.privateKey) };
}

async function izvedi(material, salt, info, baytove) {
  const k = await crypto.subtle.importKey('raw', material, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info: typeof info === 'string' ? utf.encode(info) : info }, k, baytove * 8));
}
/** `salt` и `nasha` се дават само от теста с примера в стандарта. */
export async function shifrovay(tekst, { p256dh, auth }, { salt = crypto.getRandomValues(new Uint8Array(16)), nasha } = {}) {
  nasha ??= await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: EC }, true, ['deriveBits']);
  const tyahna = otB64(p256dh), nashaYavna = new Uint8Array(await crypto.subtle.exportKey('raw', nasha.publicKey));
  const obshto = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', tyahna, { name: 'ECDH', namedCurve: EC }, false, []) }, nasha.privateKey, 256);
  const material = await izvedi(obshto, otB64(auth), zaedno(utf.encode('WebPush: info\0'), tyahna, nashaYavna), 32);
  const klyuch = await crypto.subtle.importKey('raw', await izvedi(material, salt, 'Content-Encoding: aes128gcm\0', 16), 'AES-GCM', false, ['encrypt']);
  const iv = await izvedi(material, salt, 'Content-Encoding: nonce\0', 12);
  const shifar = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, klyuch, zaedno(utf.encode(tekst), [2]))); // 2 бележи последната част
  return zaedno(salt, [0, 0, 16, 0], [nashaYavna.length], nashaYavna, shifar);
}
async function pasport(klyuch, endpoint, podatel) {
  const t = [{ typ: 'JWT', alg: 'ES256' }, { aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 6 * 3600, sub: `mailto:${podatel}` }].map((x) => b64url(JSON.stringify(x))).join('.');
  const k = await crypto.subtle.importKey('jwk', klyuch.taen, { name: 'ECDSA', namedCurve: EC }, false, ['sign']);
  return `vapid t=${t}.${b64url(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, k, utf.encode(t)))}, k=${klyuch.yaven}`;
}
/** false означава, че устройството вече не приема известия и трябва да се забрави. */
export async function izprati(klyuch, podatel, ustroystvo, x) {
  const r = await fetch(ustroystvo.endpoint, {
    method: 'POST', redirect: 'manual', body: await shifrovay(JSON.stringify(x), ustroystvo),
    headers: { Authorization: await pasport(klyuch, ustroystvo.endpoint, podatel), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
  });
  await r.body?.cancel();
  if ([404, 410].includes(r.status)) return false;
  if (!r.ok) throw new Error(`${new URL(ustroystvo.endpoint).hostname} ${r.status}`);
  return true;
}
