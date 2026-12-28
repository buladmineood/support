// Включване и изключване на известията за този браузър.
import { cheti, prati } from '/obshto/api.js';

const mozhe = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const apple = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const registratsiya = async () => { await navigator.serviceWorker.register('/sw.js'); return navigator.serviceWorker.ready; };
const sega = async () => (await navigator.serviceWorker.getRegistration('/'))?.pushManager.getSubscription() ?? null;

/** „vklyucheni“, „izklyucheni“, „zabraneni“, „dobavi“ (iPhone преди добавяне към началния екран) или „nyama“. */
export async function sastoyanie() {
  if (!mozhe) return apple ? 'dobavi' : 'nyama';
  if (Notification.permission === 'denied') return 'zabraneni';
  return Notification.permission === 'granted' && (await sega()) ? 'vklyucheni' : 'izklyucheni';
}
export async function vklyuchi() {
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Браузърът не разреши известия.');
  const { klyuch } = await cheti('izvestiya'), r = await registratsiya();
  await (await r.pushManager.getSubscription())?.unsubscribe();
  let a;
  try { a = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: klyuch }); } catch { throw new Error('Браузърът не успя да включи известията. Опитайте пак.'); }
  await prati('ustroystvo', { abonament: a.toJSON(), novo: true });
}
export async function izklyuchi() {
  const a = mozhe && (await sega());
  if (!a) return;
  await a.unsubscribe(); // първо в браузъра: спира и когато сесията вече е изтекла
  await prati('ustroystvo/mahni', { endpoint: a.endpoint });
}
/** Браузърът понякога подменя абонамента сам. При всяко отваряне сървърът получава сегашния. */
export async function podnovi() {
  if (!mozhe) return;
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.kam) location.hash = e.data.kam; });
  if (Notification.permission !== 'granted') return;
  const a = await sega();
  if (a) await prati('ustroystvo', { abonament: a.toJSON() });
}
