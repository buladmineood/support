// Microsoft Graph: вход на приложението и повторение при натоварване. Пренесено от booking, с постоянни номера на писмата и сваляне на файлове.
import { b64url } from './obshti.js';

const ADRES = 'https://graph.microsoft.com/v1.0';
const OPITI = 3, NAY_DALGO_CHAKANE = 5_000;
const VREMENNI = [429, 500, 502, 503, 504];
const chakay = (ms) => new Promise((r) => setTimeout(r, ms));

/** Приложението се представя пред Microsoft с подпис от своя сертификат, не с парола. */
export async function podpis({ klient, klyuch: lichen, sertifikat }, kade) {
  const pss = { name: 'RSA-PSS', hash: 'SHA-256' }, sega = Math.floor(Date.now() / 1000);
  const klyuch = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(lichen), (c) => c.charCodeAt(0)), pss, false, ['sign']);
  const t = [{ alg: 'PS256', typ: 'JWT', 'x5t#S256': sertifikat }, { aud: kade, iss: klient, sub: klient, jti: crypto.randomUUID(), nbf: sega - 60, exp: sega + 300 }].map((x) => b64url(JSON.stringify(x))).join('.');
  return `${t}.${b64url(await crypto.subtle.sign({ ...pss, saltLength: 32 }, klyuch, new TextEncoder().encode(t)))}`;
}

/** Съобщението е за дневника на Cloudflare: код и място, без съдържание. */
export class GreshkaGraph extends Error {
  constructor(status, kod, kade) { super(`Microsoft Graph ${status} ${kod} (${kade})`); this.status = status; this.kod = kod; }
}

export class Graph {
  #token = null;
  constructor(env) { this.env = env; }

  async #vzemiToken() {
    if (this.#token?.do > Date.now()) return this.#token.t;
    const { SP_TENANT, SP_KLIENT, SP_KLYUCH, SP_SERTIFIKAT } = this.env;
    if (!SP_TENANT || !SP_KLIENT || !SP_KLYUCH || !SP_SERTIFIKAT) throw new GreshkaGraph(0, 'липсват ключовете за Microsoft 365', 'вход');
    const kade = `https://login.microsoftonline.com/${SP_TENANT}/oauth2/v2.0/token`;
    const r = await fetch(kade, {
      method: 'POST',
      body: new URLSearchParams({ client_id: SP_KLIENT, client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion: await podpis({ klient: SP_KLIENT, klyuch: SP_KLYUCH, sertifikat: SP_SERTIFIKAT }, kade), scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials' }),
    });
    const x = await r.json().catch(() => ({}));
    if (!r.ok) throw new GreshkaGraph(r.status, x.error ?? '', 'вход');
    this.#token = { t: x.access_token, do: Date.now() + (x.expires_in - 300) * 1000 };
    return this.#token.t;
  }

  /** `vednazh` е за изпращането: при неясен отговор писмото може вече да е тръгнало и втори опит би пратил две. */
  async #otgovor(metod, pat, telo, vednazh) {
    const kade = `${metod} ${pat.replace(/\?.*/, '').replace(/^https:\/\/[^/]+/, '').replace(/\/messages\/[^/]+/, '/messages/…')}`;
    for (let opit = 1; ; opit++) {
      const token = await this.#vzemiToken();
      let r;
      try {
        r = await fetch(pat.startsWith('https://') ? pat : ADRES + pat, {
          // Обикновеният номер на писмо се сменя, когато го преместят в друга папка. Този не се сменя.
          method: metod, headers: { Authorization: `Bearer ${token}`, Prefer: 'IdType="ImmutableId"', ...(telo && { 'Content-Type': 'application/json' }) }, body: telo && JSON.stringify(telo),
        });
      } catch {
        if (vednazh || opit === OPITI) throw new GreshkaGraph(0, 'няма връзка', kade);
        await chakay(opit * 300);
        continue;
      }
      if (r.ok) return r;
      if (r.status === 401) this.#token = null;
      const pak = Number(r.headers.get('Retry-After')) * 1000 || opit * 500;
      const x = await r.json().catch(() => null);
      const moga = r.status === 401 || r.status === 429 || (!vednazh && VREMENNI.includes(r.status));
      if (opit === OPITI || !moga || pak > NAY_DALGO_CHAKANE) throw new GreshkaGraph(r.status, x?.error?.code ?? '', kade);
      await chakay(pak);
    }
  }
  async zayavka(metod, pat, telo, { vednazh = false } = {}) {
    const r = await this.#otgovor(metod, pat, telo, vednazh);
    return [202, 204].includes(r.status) ? null : r.json(); // изпратено и изтрито писмо са без съдържание
  }
  /** Съдържанието на файл, както е. */
  async fayl(pat) { return (await this.#otgovor('GET', pat)).body; }

  /** Файл над 3 MB се качва на части, на адрес, който Microsoft дава само за него. Там жетонът ни не се праща. */
  async kachi(pat, { ime, vid, baytove }) {
    const CHAST = 3_276_800;
    const { uploadUrl } = await this.zayavka('POST', `${pat}/createUploadSession`, { AttachmentItem: { attachmentType: 'file', name: ime, contentType: vid, size: baytove.length } });
    for (let ot = 0; ot < baytove.length; ot += CHAST) {
      const chast = baytove.subarray(ot, ot + CHAST);
      const r = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'Content-Range': `bytes ${ot}-${ot + chast.length - 1}/${baytove.length}` }, body: chast });
      await r.body?.cancel();
      if (!r.ok) throw new GreshkaGraph(r.status, 'файлът не се качи', 'PUT файл');
    }
  }
}
