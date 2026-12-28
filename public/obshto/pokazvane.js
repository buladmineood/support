// Дати, размери и рамката за писмо: еднакви за екипа и за клиента.
const ZONA = 'Europe/Sofia';
export const data = (ms, kak) => new Date(ms).toLocaleString('bg-BG', { timeZone: ZONA, hourCycle: 'h23', ...kak });
export const koga = (ms) => (data(ms, { dateStyle: 'short' }) === data(Date.now(), { dateStyle: 'short' }) ? `днес, ${data(ms, { hour: '2-digit', minute: '2-digit' }).replace(/ ч\.$/, '')}` : data(ms, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(/ ч\.$/, ''));
export const razmer = (b) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`);
/** Рамката е без скриптове. Височината се мери оттук. */
export function visochina(ramka, nay = 1200) {
  const meri = () => { try { ramka.style.height = `${Math.min(nay, Math.max(80, ramka.contentDocument.documentElement.scrollHeight + 4))}px`; } catch { /* още се зарежда */ } };
  ramka.addEventListener('load', () => { ramka.style.height = '80px'; meri(); setTimeout(meri, 600); });
}
