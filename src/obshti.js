// Дребни неща, които ползват всички части на сървъра.
const b16 = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const b64url = (b) => btoa(String.fromCharCode(...(typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sha = (t) => crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
export const hash = async (t) => b16(await sha(t));
export const hash64 = async (t) => b64url(await sha(t));
export const slucheen = () => b16(crypto.getRandomValues(new Uint8Array(32)));
/** Сравнение, което не издава по времето си колко знака съвпадат. */
export async function ednakvi(a, b) {
  if (!a || !b) return false;
  const [x, y] = (await Promise.all([sha(a), sha(b)])).map((z) => new Uint8Array(z));
  return x.reduce((r, v, i) => r | (v ^ y[i]), 0) === 0;
}
