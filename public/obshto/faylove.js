// Избиране на файлове във форма с #fayl, #prilozhi, #izbrani и .greshka.
import { $, h } from './html.js';
import { razmer } from './pokazvane.js';

const procheti = (x) => new Promise((da, ne) => {
  const r = new FileReader();
  r.onload = () => da({ ime: x.name, vid: x.type, danni: r.result.slice(r.result.indexOf(',') + 1) });
  r.onerror = () => ne(new Error(`Файлът ${x.name} не се прочете.`));
  r.readAsDataURL(x);
});
export const poleZaFaylove = h`<div><input type="file" id="fayl" multiple hidden><ul class="faylove" id="izbrani"></ul><button type="button" class="link" id="prilozhi">Прикачете файлове</button></div>`;
export function faylovete(f, maksMB) {
  let faylove = [];
  const pokazhi = () => {
    $('#izbrani', f).innerHTML = faylove.map((x, i) => h`<li>${x.name} <span class="s">${razmer(x.size)}</span><button type="button" data-mahni="${i}" aria-label="Махнете ${x.name}">×</button></li>`).join('');
    for (const b of f.querySelectorAll('[data-mahni]')) b.addEventListener('click', () => { faylove.splice(Number(b.dataset.mahni), 1); pokazhi(); $('#prilozhi', f).focus(); });
  };
  $('#prilozhi', f).addEventListener('click', () => $('#fayl', f).click());
  $('#fayl', f).addEventListener('change', (e) => {
    const vsichki = [...faylove, ...e.target.files], gr = $('.greshka', f);
    gr.textContent = vsichki.reduce((s, x) => s + x.size, 0) > maksMB * 1024 * 1024 ? `Файловете са над ${maksMB} MB общо.` : vsichki.length > 20 ? 'Файловете може да са най-много 20.' : '';
    if (!gr.textContent) faylove = vsichki;
    e.target.value = ''; pokazhi();
  });
  return { vzemi: () => Promise.all(faylove.map(procheti)), broy: () => faylove.length };
}
