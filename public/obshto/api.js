// Връзката на екраните със сървъра. Грешката носи текста от сървъра и подробностите му.
export async function zayavka(pat, telo) {
  let r;
  try { r = await fetch(pat, telo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(telo) }); } catch { throw new Error('Няма връзка. Проверете интернета и опитайте пак.'); }
  const x = await r.json().catch(() => ({ greshka: 'Нещо се обърка. Опитайте пак след малко.' }));
  if (!r.ok) throw Object.assign(new Error(x.greshka), { ...x, status: r.status });
  return x;
}
export const cheti = (pat) => zayavka(`/api/${pat}`);
export const prati = (pat, telo = {}) => zayavka(`/api/${pat}`, telo);
/** Форма, която показва грешката под полетата си и не се праща два пъти. */
export function forma(f, pri) {
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const gr = f.querySelector('.greshka'), b = [...f.querySelectorAll('button.buton')];
    gr.textContent = ''; for (const x of b) x.disabled = true;
    try { await pri(new FormData(f), e.submitter); } catch (g) { gr.textContent = g.message; }
    for (const x of b) x.disabled = false;
  });
}
