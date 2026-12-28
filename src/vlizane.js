// Влизане през id.buladmin.eu: OpenID Connect, код с PKCE и тайна на услугата.
import { hash64, slucheen } from './obshti.js';
const obratno = (osnova) => `${osnova}/api/auth/buladmin/callback`;
// В Cloudflare заявката минава по вътрешната връзка към Worker-а на id.
const kamId = (env, pat, init) => (env.BULADMIN_ID ?? { fetch: (a, i) => fetch(a, i) }).fetch(env.ID_ADRES + pat, init);

export async function nachalo(env, osnova) {
  const state = slucheen(), nonce = slucheen(), proba = slucheen();
  const q = new URLSearchParams({ client_id: 'support', redirect_uri: obratno(osnova), response_type: 'code', scope: 'openid email profile', state, nonce, code_challenge: await hash64(proba), code_challenge_method: 'S256' });
  return { state, nonce, proba, kam: `${env.ID_ADRES}/oauth/authorize?${q}` };
}
/** Потвърждението идва направо от сървъра на id, срещу тайната ни, затова се проверява съдържанието му. */
export async function kray(env, osnova, code, { nonce, proba }) {
  const r = await kamId(env, '/oauth/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: 'support', client_secret: env.ID_TAYNA, redirect_uri: obratno(osnova), code_verifier: proba }) });
  const x = await r.json().catch(() => ({}));
  if (!r.ok || !x.id_token) throw new Error(`id ${r.status} ${x.error ?? ''}`);
  const chast = x.id_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  const c = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(chast), (z) => z.charCodeAt(0))));
  if (c.iss !== env.ID_ADRES || c.aud !== 'support' || c.nonce !== nonce || !(c.exp * 1000 > Date.now()) || !c.sub || c.email_verified !== true || !c.email) throw new Error('id даде потвърждение, което не е за нас');
  return { profil: c.sub, imeyl: c.email.toLowerCase(), ime: String(c.name ?? '').slice(0, 80), sKod: Array.isArray(c.amr) && c.amr.includes('mfa') };
}
