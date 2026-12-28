// Екранът на служителите: списък със тикети, един тикет, ново писмо, подпис и настройки.
import { cheti, forma, prati } from '/obshto/api.js';
import { $, h } from '/obshto/html.js';
import { data, koga, razmer, visochina } from '/obshto/pokazvane.js';
import { faylovete, poleZaFaylove } from '/obshto/faylove.js';
import * as izvestiya from './izvestiya.js';

const ekran = $('#ekran'), OBNOVI_MS = 30_000, MAKS_MB = 15;
const POGLEDI = { novi: 'Нови', moi: 'Мои', prosrocheni: 'Просрочени', otvoreni: 'Всички отворени', priklyucheni: 'Приключени' };
const DRUGI = { novo: 'Ново писмо', shabloni: 'Готови отговори', izvestiya: 'Известия', podpis: 'Моят подпис' }, ZA_UPRAVITEL = { otchet: 'Отчет', nastroyki: 'Настройки' };
const SASTOYANIYA = { nova: 'нов', raboti: 'в работа', chaka: 'чака клиента', priklyuchena: 'приключен' };
const PRIORITETI = ['нисък', 'нормален', 'висок', 'спешен'], OT_SAYTA = { profil: 'от сайта, с вход', forma: 'от сайта, без вход', kod: 'от сайта, с код' };
let az, mnogoKutii = false, broy = {}, obnovyavane = 0, otvarya = 0, filtar = { q: '', sluzhitel: '', etiket: '', kutiya: '', prioritet: '' };

const chovek = (x) => (x.ime && x.ime !== x.imeyl ? `${x.ime} (${x.imeyl})` : x.imeyl);

function menyu(sega) {
  const vsichki = { ...POGLEDI, ...DRUGI, ...(az.rolya === 'upravitel' && ZA_UPRAVITEL) };
  $('#menyu').innerHTML = Object.entries(vsichki).map(([k, ime]) => h`<a href="#${k}" aria-current="${k === sega ? 'page' : 'false'}">${ime}${broy[k] > 0 && h` <b>${broy[k]}</b>`}</a>`).join('');
  document.title = `${broy.novi ? `(${broy.novi}) ` : ''}Support | БУЛАДМИН`;
}
const greshkata = (g) => { if (g.status === 401) return location.reload(); ekran.innerHTML = h`<h1>Не се отвори</h1><p class="greshka" role="alert">${g.message}</p><p><a href="#novi">Към новите тикети</a></p>`; };
const izbor = (hora, sega, prazno) => h`<option value="">${prazno}</option>${hora.map((x) => h`<option value="${x.imeyl}" ${x.imeyl === sega ? 'selected' : ''}>${x.ime}</option>`)}`;

const izborEtiket = (etiketi, sega, prazno) => h`<option value="">${prazno}</option>${etiketi.map((e) => h`<option value="${e.n}" ${e.n === Number(sega) ? 'selected' : ''}>${e.ime}</option>`)}`;
const izborPrioritet = (sega, prazno) => h`${prazno && h`<option value="">${prazno}</option>`}${[3, 2, 1, 0].map((p) => h`<option value="${p}" ${String(sega) === String(p) ? 'selected' : ''}>${PRIORITETI[p]}</option>`)}`;
const vazhen = (p) => p > 1 && h`<span class="znak ${p === 3 ? 'speshen' : 'visok'}">${PRIORITETI[p]}</span>`;
const pokazvat = (html) => { ekran.innerHTML = html; };

// ---- списък
const red = (z) => h`<li class="${z.neprochetena || z.sastoyanie === 'nova' ? 'nova' : ''}"><a href="#z=${z.n}"><span class="nomer">${z.nomer}</span><span class="sredata"><span class="tema">${z.tema}</span><span class="s otkas">${z.ime}${z.otkas && `: ${z.otkas}`}</span></span><span class="kray"><span class="znatsi">${vazhen(z.prioritet)}${mnogoKutii && h`<span class="znak etiket">${z.kutiya.ime}</span>`}${z.etiket && h`<span class="znak etiket">${z.etiket}</span>`}${z.prosrochena ? h`<span class="znak prosrochena">просрочен</span>` : h`<span class="znak ${z.sastoyanie}">${SASTOYANIYA[z.sastoyanie]}</span>`}</span><span>${z.sastoyanie === 'priklyuchena' && z.priklyuchil ? `приключи ${z.priklyuchil}` : z.poel ? `пое ${z.poel}` : z.otgovoril ? `отговори ${z.otgovoril}` : 'свободен'}</span><span>${koga(z.posledno)}</span></span></a></li>`;
const zaSpisak = (pogled, predi = '') => cheti(`spisak?${new URLSearchParams({ pogled, q: filtar.q, sluzhitel: filtar.sluzhitel, etiket: filtar.etiket, kutiya: filtar.kutiya, prioritet: filtar.prioritet, predi })}`);
const PRAZNO = { novi: 'Няма нови тикети.', moi: 'Нямате отворени тикети.', prosrocheni: 'Няма просрочени тикети.', otvoreni: 'Няма отворени тикети.', priklyucheni: 'Още няма приключени тикети.' };
const neSeChete = (k) => h`${k.ime} (${k.adres}) не се обновява от ${k.procheteno ? koga(k.procheteno) : 'началото'}. ${[401, 403].includes(k.greshka.kod) ? 'Няма дадени права за кутията в Microsoft 365.' : k.greshka.kod === 404 ? 'Няма такава кутия в Microsoft 365.' : 'Microsoft 365 не отговаря.'}`;
const sastoyanieNaPoshtata = (x) => (x.kutii.some((k) => k.greshka) ? h`<div class="saobshtenie vnimanie" role="status">${x.kutii.filter((k) => k.greshka).map((k) => h`<p>${neSeChete(k)} Опитваме отново сами.</p>`)}</div>` : !x.kutii.length ? h`<p class="saobshtenie vnimanie" role="status">Още нямате достъп до нито една кутия. Управителят го дава от „Настройки“.</p>` : '');
const izborKutiya = (kutii, sega, prazno) => h`${prazno && h`<option value="">${prazno}</option>`}${kutii.map((k) => h`<option value="${k.adres}" ${k.adres === sega ? 'selected' : ''}>${k.ime} (${k.adres})</option>`)}`;

async function spisak(pogled) {
  const moy = ++otvarya, x = await zaSpisak(pogled);
  if (moy !== otvarya) return;
  broy = x.broy; mnogoKutii = x.kutii.length > 1; menyu(pogled);
  ekran.innerHTML = h`<div class="glava"><h1>${POGLEDI[pogled]}</h1><a class="buton" href="#novo">Ново писмо</a></div><div id="poshtata">${sastoyanieNaPoshtata(x)}</div>
    <form class="lenta" role="search"><label>Търсене във всички тикети<input name="q" type="search" maxlength="100" placeholder="Номер, тема, име или имейл" value="${filtar.q}"></label>${mnogoKutii && h`<label class="kratko">Кутия<select name="kutiya">${izborKutiya(x.kutii, filtar.kutiya, 'Всички')}</select></label>`}<label class="kratko">Обработил<select name="sluzhitel">${izbor(x.hora, filtar.sluzhitel, 'Всички')}</select></label>${x.etiketi.length > 0 && h`<label class="kratko">Етикет<select name="etiket">${izborEtiket(x.etiketi, filtar.etiket, 'Всички')}</select></label>`}<label class="kratko">Приоритет<select name="prioritet">${izborPrioritet(filtar.prioritet, 'Всички')}</select></label><button class="buton vtori">Търсете</button></form>
    <div id="redove" aria-live="polite"></div>`;
  let redove = x.zayavki, oshte = x.oshte;
  const pokazhi = () => {
    $('#redove').innerHTML = redove.length ? h`<ul class="spisak">${redove.map(red)}</ul>${oshte && h`<p class="pod"><button type="button" class="buton vtori" id="oshte">Още</button></p>`}` : h`<p>${filtar.q || filtar.sluzhitel || filtar.etiket || filtar.kutiya || filtar.prioritet ? 'Няма такива тикети.' : PRAZNO[pogled]}</p>`;
    $('#oshte')?.addEventListener('click', async (e) => { e.target.disabled = true; try { const y = await zaSpisak(pogled, oshte); redove = [...redove, ...y.zayavki]; oshte = y.oshte; pokazhi(); } catch (g) { greshkata(g); } });
  };
  pokazhi();
  const f = $('.lenta');
  f.addEventListener('submit', (e) => { e.preventDefault(); const d = new FormData(f); filtar = { q: d.get('q').trim(), sluzhitel: d.get('sluzhitel'), etiket: d.get('etiket') ?? '', kutiya: d.get('kutiya') ?? '', prioritet: d.get('prioritet') }; spisak(pogled).catch(greshkata); });
  for (const s of f.querySelectorAll('select')) s.addEventListener('change', () => f.requestSubmit());
  // Новите писма се появяват сами, без да се губи написаното в търсенето.
  nachaso(async () => {
    const y = await zaSpisak(pogled);
    if (moy !== otvarya) return;
    broy = y.broy; menyu(pogled); $('#poshtata').innerHTML = String(sastoyanieNaPoshtata(y));
    if (redove.length > 50) return; // човекът е отворил по-стари; не му местим списъка
    if (JSON.stringify(y.zayavki) !== JSON.stringify(redove)) { const fokus = document.activeElement?.getAttribute('href'); redove = y.zayavki; oshte = y.oshte; pokazhi(); if (fokus) $(`#redove a[href="${fokus}"]`)?.focus(); }
  });
}
function nachaso(rabota) { clearInterval(obnovyavane); obnovyavane = setInterval(() => { if (!document.hidden) rabota().catch((g) => { if (g.status === 401) location.reload(); }); }, OBNOVI_MS); }

// ---- писмо в рамка
async function otvoriPismo(d) {
  if (d.dataset.gotovo) return;
  d.dataset.gotovo = '1';
  const n = d.dataset.pismo, v = $('.vatre', d), ramka = $('iframe', d), sluzhi = { tsyaloto: false, kartinki: false };
  visochina(ramka);
  // Бутонът за картинките излиза само когато в писмото има спрени.
  const kartinki = $('[data-pokazhi=kartinki]', v);
  ramka.addEventListener('load', () => { kartinki.hidden = sluzhi.kartinki || ![...ramka.contentDocument.querySelectorAll('img, [background], [style*="url("], style')].some((e) => /^https?:/i.test(e.getAttribute('src') ?? e.getAttribute('background') ?? '') && !e.src?.startsWith(location.origin) || /url\(\s*["']?https?:/i.test(e.getAttribute('style') ?? (e.localName === 'style' ? e.textContent : ''))); });
  const zaredi = () => { ramka.src = `/api/pismo?n=${n}${sluzhi.tsyaloto ? '&tsyaloto' : ''}${sluzhi.kartinki ? '&kartinki' : ''}`; };
  zaredi();
  for (const b of v.querySelectorAll('[data-pokazhi]')) b.addEventListener('click', () => { sluzhi[b.dataset.pokazhi] = true; b.hidden = true; zaredi(); });
  if (d.dataset.faylove) try {
    const { faylove } = await cheti(`faylove?n=${n}`);
    $('.faylove', v).innerHTML = faylove.map((f) => h`<li><a href="/api/prilozhenie/${n}/${encodeURIComponent(f.id)}" target="_blank" rel="noopener">${f.ime}</a> <span class="s">${razmer(f.razmer)}</span></li>`).join('');
  } catch (g) { $('.faylove', v).innerHTML = h`<li>${g.message}</li>`; }
}
const pismo = (p, otvoreno) => h`<details class="pismo ${p.vhod ? '' : 'nashe'}" data-pismo="${p.n}" ${otvoreno ? 'open' : ''} ${p.faylove ? 'data-faylove=1' : ''}><summary><b>${p.vhod ? chovek({ ime: p.otIme, imeyl: p.ot }) : `БУЛАДМИН, ${p.koy}`}</b><span class="s">${p.prez && `${OT_SAYTA[p.prez]}, `}${p.faylove ? 'с файлове, ' : ''}${koga(p.koga)}</span><span class="s otkas">${p.otkas}</span></summary>
  <div class="vatre"><p class="s">До: ${p.do.map(chovek).join(', ')}${p.kopie.length > 0 && h`<br>Копие: ${p.kopie.map(chovek).join(', ')}`}${p.skrito.length > 0 && h`<br>Скрито копие: ${p.skrito.map(chovek).join(', ')}`}</p>${p.faylove && h`<ul class="faylove"><li>Файловете се зареждат…</li></ul>`}<iframe title="Текст на писмото" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe><p class="butoni"><button type="button" class="link" data-pokazhi="tsyaloto">Покажете и цитираното</button><button type="button" class="link" data-pokazhi="kartinki" hidden>Покажете картинките от интернет</button></p></div></details>`;

// ---- писане: файлове, чернова и преглед, еднакви за отговор и за ново писмо
const NAPOMNI = [1, 2, 3, 5, 7, 14];
const adresati = (kam = '') => h`<div class="tri"><label>До<input name="do" value="${kam}" required></label><label>Копие<input name="kopie"></label><label>Скрито копие<input name="skrito"></label></div>`;
const poleta = (x) => h`${x.shabloni.length > 0 && h`<label>Готов отговор<select id="shablon"><option value="">Изберете, за да се впише в текста</option>${x.shabloni.map((s) => h`<option value="${s.n}">${s.ime}${s.ot && ` (от ${s.ot})`}</option>`)}</select></label>`}<label>Текст<small>Подписът и видът на писмото се добавят сами. **Две звездички** правят текста удебелен, а ред с „- “ става точка от списък.</small><textarea name="tekst" maxlength="50000" required>${x.chernova}</textarea></label>
  ${poleZaFaylove}
  <label class="otmetka"><input type="checkbox" name="chas">Добавете бутон „Запазете час“</label>
  <label class="kratko">Ако клиентът не отговори<select name="napomni"><option value="0">не ми напомняй</option>${NAPOMNI.map((d) => h`<option value="${d}">напомни ми след ${d === 1 ? '1 ден' : `${d} дни`}</option>`)}</select></label>
  ${!x.podpis && h`<p class="saobshtenie vnimanie">Още нямате подпис. <a href="#podpis">Попълнете го</a>, за да изпращате писма. Текстът се пази.</p>`}<p class="greshka" role="alert"></p>`;
/** Името на клиента, номерът и служителят се вписват веднага. Ако името не се знае, мястото му се затваря. */
function popalni(t, { ime, nomer, sluzhitel }) {
  const poznato = ime && !ime.includes('@');
  t = poznato ? t.replaceAll('{име}', ime) : t.replace(/,?[ \t]*\{име\}/g, '');
  if (nomer) t = t.replaceAll('{номер}', nomer);
  return t.replaceAll('{служител}', sluzhitel);
}
const dopalnitelni = (d) => ({ skrito: d.get('skrito'), chas: d.has('chas'), napomni: Number(d.get('napomni')) });
function pisane(f, n, x, za) {
  const faylove = faylovete(f, MAKS_MB);
  let chaka = 0, zapazeno = f.tekst.value;
  const zapazi = async () => { clearTimeout(chaka); if (f.tekst.value === zapazeno) return; const t = f.tekst.value; await prati('chernova', { n, tekst: t }); zapazeno = t; };
  f.tekst.addEventListener('input', () => { clearTimeout(chaka); chaka = setTimeout(() => zapazi().catch(() => {}), 1500); });
  $('#shablon', f)?.addEventListener('change', (e) => {
    const s = x.shabloni.find((y) => y.n === Number(e.target.value)), p = f.tekst;
    e.target.value = '';
    if (!s) return;
    const t = popalni(s.tekst, za), ot = p.selectionStart;
    if (p.value.trim()) p.setRangeText(t, ot, p.selectionEnd, 'end'); else p.value = t;
    p.focus(); p.dispatchEvent(new Event('input'));
  });
  $('#pregled', f).addEventListener('click', async () => {
    try { await zapazi(); } catch (g) { $('.greshka', f).textContent = g.message; return; }
    $('#pregledat', f).innerHTML = h`<iframe class="pregled" title="Как ще изглежда писмото" sandbox="allow-same-origin" src="/api/pregled?n=${n}&t=${Date.now()}${f.chas.checked ? '&chas' : ''}${f.ot ? `&ot=${encodeURIComponent(f.ot.value)}` : ''}"></iframe>`;
  });
  return {
    zapazi, spri: () => clearTimeout(chaka),
    faylove: faylove.vzemi,
    promeneno: () => f.tekst.value !== zapazeno || faylove.broy() > 0,
  };
}

// ---- един тикет
async function edna(n, saobshtenie = '') {
  const moy = ++otvarya, z = await cheti(`zayavka?n=${n}`);
  if (moy !== otvarya) return;
  const priklyuchena = z.sastoyanie === 'priklyuchena';
  broy = z.broy; menyu('');
  ekran.innerHTML = h`<div><p><a href="#${pogledSega}">Към „${POGLEDI[pogledSega]}“</a></p><h1>${z.tema}</h1><p>${z.nomer}, от ${chovek(z)} до ${z.kutiya.adres} <span class="znak ${z.sastoyanie}">${SASTOYANIYA[z.sastoyanie]}</span> ${vazhen(z.prioritet)}${z.srok && h` <span class="znak ${z.prosrochena ? 'prosrochena' : ''}">${z.prosrochena ? 'просрочен от' : 'отговор до'} ${koga(z.srok)}</span>`}</p></div>
    ${z.ot_sayta === 'forma' && !z.potvarden && h`<p class="saobshtenie vnimanie">Тикетът е от формата, без вход. Не е потвърдено, че имейлът е на човека, който пише. Не пращайте лични данни, преди да се уверите.</p>`}
    <p class="saobshtenie" role="status" id="izvestie">${saobshtenie || (z.pishat.length ? `${z.pishat.join(', ')} пише отговор в момента.` : '')}</p>
    <div class="zayavka"><div class="stek">
      ${z.pisma.map((p, i) => pismo(p, i === z.pisma.length - 1))}
      <form class="karta" id="f-otgovor"><h2>Отговор</h2>${adresati(z.kam.join(', '))}${poleta(z)}
        <div class="butoni"><button class="buton">Изпратете</button><button class="buton vtori" name="priklyuchi" value="1">Изпратете и приключете</button><button type="button" class="link" id="pregled">Вижте как ще изглежда</button></div><div id="pregledat"></div></form>
    </div><aside class="strani">
      <section class="karta kolona"><h2>${z.poel ? (z.moya ? 'Поели сте тикета' : `Пое ${z.poel}`) : 'Свободен тикет'}</h2>
        ${!z.moya && h`<button type="button" class="buton" id="poemi">${z.poel ? 'Поемете го Вие' : 'Поемете'}</button>`}
        <button type="button" class="buton vtori" id="sastoyanie">${priklyuchena ? 'Отворете отново' : 'Приключете'}</button>
        <label>Възложен на<select id="vazlozhi">${izbor(z.hora, z.poelImeyl, 'никого')}</select></label>
        <label>Приоритет<select id="prioritet">${izborPrioritet(z.prioritet)}</select></label>
        ${z.etiketi.length > 0 && h`<label>Етикет<select id="etiket">${izborEtiket(z.etiketi, z.etiketN, 'без етикет')}</select></label>`}
        ${!priklyuchena && (z.napomnyane ? h`<p>Ще Ви напомним: ${koga(z.napomnyane)}, ако клиентът не отговори. <button type="button" class="link" id="bez-napomnyane">Махнете напомнянето</button></p>` : h`<label>Напомнете ми, ако клиентът не отговори<select id="napomni"><option value="">не</option>${NAPOMNI.map((d) => h`<option value="${d}">след ${d === 1 ? '1 ден' : `${d} дни`}</option>`)}</select></label>`)}
        <p class="greshka" role="alert" id="g-strani"></p></section>
      ${z.otsenka && h`<section class="karta"><h2>Оценка от клиента: ${z.otsenka.otsenka} от 5</h2>${z.otsenka.komentar && h`<p class="napred">${z.otsenka.komentar}</p>`}</section>`}
      <section class="karta"><h2>Кой какво е направил</h2><ul class="hod">${z.hod.map((x) => h`<li class="${x.vid === 'belezhka' ? 'belezhka' : ''}">${x.kakvo}<small>${x.koy}, ${koga(x.koga)}</small></li>`)}</ul></section>
      <form class="karta" id="f-belezhka"><label>Вътрешна бележка<small>Вижда я само екипът.</small><textarea name="tekst" maxlength="2000" required></textarea></label><p class="greshka" role="alert"></p><button class="buton vtori">Запишете</button></form>
    </aside></div>`;
  for (const d of ekran.querySelectorAll('.pismo')) { if (d.open) otvoriPismo(d); d.addEventListener('toggle', () => { if (d.open) otvoriPismo(d); }); }
  const f = $('#f-otgovor'), pero = pisane(f, z.n, z, { ime: z.ime, nomer: z.nomer, sluzhitel: z.az }), nanovo = async (t) => { await pero.zapazi().catch(() => {}); await edna(n, t); };
  const napravi = async (pat, telo, t) => { try { await prati(pat, { n: z.n, ...telo }); await nanovo(t); } catch (g) { $('#g-strani').textContent = g.message; } };
  $('#poemi')?.addEventListener('click', () => { if (!z.poel || confirm(`Тикетът е поет от ${z.poel}. Да го поемете ли Вие?`)) napravi('poemi', { vmesto: z.poelImeyl }, 'Поехте тикета.'); });
  $('#sastoyanie').addEventListener('click', () => napravi(priklyuchena ? 'otvori' : 'priklyuchi', {}, priklyuchena ? 'Тикетът е отворен отново.' : 'Тикетът е приключен.'));
  $('#vazlozhi').addEventListener('change', (e) => napravi('vazlozhi', { komu: e.target.value }, e.target.value ? 'Тикетът е възложен.' : 'Тикетът е свободен.'));
  $('#prioritet').addEventListener('change', (e) => napravi('prioritet', { prioritet: Number(e.target.value) }, 'Приоритетът е сменен.'));
  $('#etiket')?.addEventListener('change', (e) => napravi('etiket', { etiket: e.target.value }, 'Етикетът е записан.'));
  $('#napomni')?.addEventListener('change', (e) => { if (e.target.value) napravi('napomni', { dni: Number(e.target.value) }, 'Напомнянето е записано.'); });
  $('#bez-napomnyane')?.addEventListener('click', () => napravi('napomni', { dni: 0 }, 'Няма да Ви напомняме.'));
  forma($('#f-belezhka'), async (d) => { await prati('belezhka', { n: z.n, tekst: d.get('tekst') }); await nanovo('Бележката е записана.'); });
  forma(f, async (d, buton) => {
    pero.spri();
    const telo = { n: z.n, do: d.get('do'), kopie: d.get('kopie'), ...dopalnitelni(d), tekst: d.get('tekst'), posledno: z.poslednoPismo, priklyuchi: buton?.name === 'priklyuchi', faylove: await pero.faylove() };
    try { await prati('otgovor', telo); } catch (g) {
      if (!g.potvardi) { pero.zapazi().catch(() => {}); throw g; }
      if (!confirm(g.message)) return;
      await prati('otgovor', { ...telo, vaprekiTova: true });
    }
    await edna(n, telo.priklyuchi ? 'Писмото е изпратено и тикетът е приключен.' : 'Писмото е изпратено.');
    scrollTo(0, 0);
  });
  nachaso(async () => {
    const y = await cheti(`zayavka?n=${n}`);
    if (moy !== otvarya) return;
    const novo = y.poslednoPismo !== z.poslednoPismo, smyana = y.poel !== z.poel || y.sastoyanie !== z.sastoyanie;
    if ((novo || smyana) && !pero.promeneno() && !f.tekst.value) return edna(n, novo ? 'Има ново писмо.' : '');
    $('#izvestie').textContent = [novo && 'В тикета има ново писмо. Презаредете страницата, за да го видите; текстът се пази.', y.poel && y.poel !== z.poel && `Тикетът вече е поет от ${y.poel}.`, y.pishat.length && `${y.pishat.join(', ')} пише отговор в момента.`].filter(Boolean).join(' ');
  });
}

// ---- останалите екрани
async function novo() {
  const x = await cheti('novo');
  ekran.innerHTML = h`<div><h1>Ново писмо</h1><p>${x.kutii.length === 1 && `Излиза от ${x.kutii[0].adres}. `}Писмото получава номер на тикет, а тикетът остава при Вас.</p></div><form class="karta" id="f-novo">${x.kutii.length > 1 && h`<label>От<select name="ot">${izborKutiya(x.kutii, '')}</select></label>`}${adresati()}<label>Тема<input name="tema" maxlength="200" required></label>${poleta(x)}<div class="butoni"><button class="buton">Изпратете</button><button type="button" class="link" id="pregled">Вижте как ще изглежда</button></div><div id="pregledat"></div></form>`;
  const f = $('#f-novo'), pero = pisane(f, 0, x, { sluzhitel: x.az });
  forma(f, async (d) => {
    pero.spri();
    const { n } = await prati('novo', { ot: d.get('ot') ?? undefined, do: d.get('do'), kopie: d.get('kopie'), ...dopalnitelni(d), tema: d.get('tema'), tekst: d.get('tekst'), faylove: await pero.faylove() });
    location.hash = `z=${n}`;
  });
}
async function podpis(saobshtenie = '') {
  const x = await cheti('podpis');
  ekran.innerHTML = h`<div><h1>Моят подпис</h1><p>Стои под всяко писмо, което изпращате оттук.</p></div><p class="saobshtenie" role="status">${saobshtenie}</p><form class="karta" id="f-podpis"><div class="tri"><label>Име и фамилия<input name="ime" maxlength="80" value="${x.ime}" autocomplete="name" required></label><label>Длъжност<input name="dlazhnost" maxlength="80" value="${x.dlazhnost}"></label><label>Телефон<input name="telefon" type="tel" maxlength="30" value="${x.telefon}" placeholder="+359 88 123 4567"></label></div><p class="greshka" role="alert"></p><div class="butoni"><button class="buton">Запазете</button></div></form>${x.gotov && h`<section><h2>Така изглежда</h2><iframe class="pregled" title="Подписът в писмо" sandbox="allow-same-origin" src="/api/pregled?n=0&t=${Date.now()}"></iframe></section>`}`;
  forma($('#f-podpis'), async (d) => { await prati('podpis', Object.fromEntries(d)); $('#koy').textContent = d.get('ime'); await podpis('Подписът е запазен.'); });
}
async function shabloni(saobshtenie = '', promenyan = null) {
  const x = await cheti('shabloni'), s = x.shabloni.find((y) => y.n === promenyan);
  pokazvat(h`<div><h1>Готови отговори</h1><p>Текстове за честите въпроси. Избират се при писане и може да се променят преди изпращане.</p></div><p class="saobshtenie" role="status">${saobshtenie}</p>
    <form class="karta" id="f-shablon"><h2>${s ? 'Промяна' : 'Нов готов отговор'}</h2><label>Име<small>По него го намирате в списъка.</small><input name="ime" maxlength="80" value="${s?.ime ?? ''}" required></label>
      <label>Текст<small>{име} става името на клиента, {номер} номерът на тикета, {служител} Вашето име. Подписът се добавя сам.</small><textarea name="tekst" maxlength="10000" required>${s?.tekst ?? 'Здравейте, {име},\n\n'}</textarea></label>
      <label class="otmetka"><input type="checkbox" name="obsht" ${s?.obsht ? 'checked' : ''}>Да го виждат и ползват всички служители</label><p class="greshka" role="alert"></p><div class="butoni"><button class="buton">Запазете</button>${s && h`<button type="button" class="link" id="otkazhi">Откажете промяната</button>`}</div></form>
    ${x.shabloni.length > 0 && h`<section class="karta">${x.shabloni.map((y) => h`<div class="red"><div><h2>${y.ime}</h2><p class="s">${y.ot ? `общ, от ${y.ot}` : y.obsht ? 'Ваш, общ за всички' : 'само Ваш'}</p><p class="napred">${y.tekst}</p></div>${y.moga && h`<div class="butoni"><button type="button" class="link" data-promeni="${y.n}" aria-label="Променете ${y.ime}">Променете</button><button type="button" class="link" data-iztriy="${y.n}" aria-label="Изтрийте ${y.ime}">Изтрийте</button></div>`}</div>`)}</section>`}`);
  forma($('#f-shablon'), async (d) => { await prati('shabloni', { n: s?.n, ime: d.get('ime'), tekst: d.get('tekst'), obsht: d.has('obsht') }); await shabloni('Готовият отговор е записан.'); });
  $('#otkazhi')?.addEventListener('click', () => shabloni().catch(greshkata));
  for (const b of ekran.querySelectorAll('[data-promeni]')) b.addEventListener('click', () => shabloni('', Number(b.dataset.promeni)).then(() => { scrollTo(0, 0); $('#f-shablon').ime.focus(); }).catch(greshkata));
  for (const b of ekran.querySelectorAll('[data-iztriy]')) b.addEventListener('click', () => { if (confirm('Да изтрием ли този готов отговор?')) prati('shabloni/iztriy', { n: Number(b.dataset.iztriy) }).then(() => shabloni('Готовият отговор е изтрит.')).catch(greshkata); });
}
const ZA_IZVESTIYATA = {
  vklyucheni: 'Известията са включени на това устройство.', izklyucheni: 'Известията не са включени на това устройство.',
  zabraneni: 'Известията са забранени в браузъра. Разрешете ги за support.buladmin.eu от настройките му и отворете страницата отново.',
  dobavi: 'На iPhone и iPad първо добавете страницата към началния екран: „Споделяне“, после „Към Начален екран“. Отворете я оттам и включете известията.',
  nyama: 'Този браузър не поддържа известия.',
};
async function izvestiyata(saobshtenie = '') {
  const s = await izvestiya.sastoyanie();
  pokazvat(h`<div><h1>Известия</h1><p>Идват и когато страницата е затворена. Включват се отделно на всеки компютър и телефон.</p></div><p class="saobshtenie" role="status">${saobshtenie}</p>
    <section class="karta kolona"><p>${ZA_IZVESTIYATA[s]}</p>${s === 'izklyucheni' && h`<div><button type="button" class="buton" id="vkl">Включете известията</button></div>`}${s === 'vklyucheni' && h`<div><button type="button" class="buton vtori" id="izkl">Изключете ги</button></div>`}<p class="greshka" role="alert" id="g-izv"></p></section>
    <section class="karta"><h2>За какво идват</h2><ul><li>нов свободен тикет</li><li>ново писмо в тикет, който сте поели</li><li>тикет, който Ви е възложен</li><li>напомняне, което сте поискали</li><li>просрочен Ваш тикет${az.rolya === 'upravitel' && ', а като управител всеки просрочен'}</li></ul><p class="s">Ако нямате включено устройство, възложените, просрочените и напомнянията идват по имейл. С „Изход“ известията на устройството спират.</p></section>`);
  const napravi = (b, rabota, t) => b?.addEventListener('click', async () => { b.disabled = true; try { await rabota(); await izvestiyata(t); } catch (g) { $('#g-izv').textContent = g.message; b.disabled = false; } });
  napravi($('#vkl'), izvestiya.vklyuchi, 'Готово. До минута ще дойде пробно известие.');
  napravi($('#izkl'), izvestiya.izklyuchi, 'Известията на това устройство са изключени.');
}
const PERIODI = { mesets: 'Този месец', minalmesets: 'Миналия месец', sedmitsa: 'Тази седмица', minalasedmitsa: 'Миналата седмица' };
const vreme = (m) => (m == null ? 'няма' : m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}`);
const otsenkaT = (x, broy) => (broy ? `${x.toFixed(1).replace('.', ',')} (${broy})` : 'няма');
async function otchet(koy = 'mesets', kutiya = '') {
  const moy = ++otvarya, x = await cheti(`otchet?period=${koy}&kutiya=${encodeURIComponent(kutiya)}`), den = (d) => new Date(d).toLocaleDateString('bg-BG', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
  if (moy !== otvarya) return;
  const chislo = (ime, t) => h`<div><dt>${ime}</dt><dd>${t}</dd></div>`;
  pokazvat(h`<div class="glava"><div><h1>Отчет</h1><p>${den(x.ot)} – ${den(x.do)}</p></div><div class="butoni">${x.kutii.length > 1 && h`<label>Кутия<select id="kutiya">${izborKutiya(x.kutii, kutiya, 'Всички мои')}</select></label>`}<label>Период<select id="period">${Object.entries(PERIODI).map(([k, ime]) => h`<option value="${k}" ${k === koy ? 'selected' : ''}>${ime}</option>`)}</select></label></div></div>
    <dl class="chisla">${chislo('тикети от клиенти', x.ot_klienti)}${chislo('средно до първия отговор', vreme(x.parvi))}${chislo('още без отговор', x.bezOtgovor)}${chislo('с отговор след срока или чакащи след него', x.kasno)}${chislo('приключени', x.priklyucheni)}${chislo('средна оценка (брой)', otsenkaT(x.otsenka, x.otsenki))}${x.ot_nas > 0 && chislo('започнати от нас', x.ot_nas)}</dl>
    <section class="karta"><h2>По служители</h2>${x.hora.length ? h`<div class="tablitsa"><table><thead><tr><th scope="col">Служител</th><th scope="col" class="ch">Изпратени писма</th><th scope="col" class="ch">Приключени</th><th scope="col" class="ch">Първи отговор, средно</th><th scope="col" class="ch">Оценка (брой)</th></tr></thead><tbody>${x.hora.map((y) => h`<tr><th scope="row">${y.ime}</th><td class="ch">${y.otgovori}</td><td class="ch">${y.priklyucheni}</td><td class="ch">${vreme(y.parvi)}</td><td class="ch">${otsenkaT(y.otsenka, y.otsenki)}</td></tr>`)}</tbody></table></div>` : h`<p>Няма работа по тикети през този период.</p>`}</section>
    <section class="karta"><h2>Какво търсят клиентите</h2>${x.etiketi.length ? h`<table><thead><tr><th scope="col">Етикет</th><th scope="col" class="ch">Тикети</th><th scope="col" class="ch">Дял</th></tr></thead><tbody>${x.etiketi.map((e) => h`<tr><th scope="row">${e.ime ?? 'без етикет'}</th><td class="ch">${e.broy}</td><td class="ch">${Math.round((e.broy / x.ot_klienti) * 100)}%</td></tr>`)}</tbody></table>` : h`<p>Няма тикети през този период.</p>`}</section>
    ${x.komentari.length > 0 && h`<section class="karta"><h2>Коментари към оценките</h2>${x.komentari.map((k) => h`<div class="red"><div><p class="napred">${k.komentar}</p><p class="s">${k.otsenka} от 5, <a href="#z=${k.n}">${k.nomer}</a>, ${koga(k.koga)}</p></div></div>`)}</section>`}
    <p class="s">Времето до отговор се брои само в работното време от „Настройки“. Автоматичните писма не се броят за отговор.</p>`);
  for (const s of ['#period', '#kutiya']) $(s)?.addEventListener('change', () => otchet($('#period').value, $('#kutiya')?.value ?? '').then(() => $(s).focus()).catch(greshkata));
}
const SEDMITSA = [[1, 'Понеделник'], [2, 'Вторник'], [3, 'Сряда'], [4, 'Четвъртък'], [5, 'Петък'], [6, 'Събота'], [0, 'Неделя']];
async function nastroyki(saobshtenie = '', promenyan = null) {
  const x = await cheti('nastroyki'), e = x.etiketi.find((y) => y.n === promenyan);
  pokazvat(h`<h1>Настройки</h1><p class="saobshtenie" role="status">${saobshtenie}</p>
    <section class="karta"><h2>Кутии</h2><p class="s">Всяка кутия е за отдел или за определени хора. Тикетите и известията ѝ виждат само отметнатите. Основната кутия се вижда и от всички управители, а за другите кутии и управителят трябва да е отметнат.</p>
      ${x.kutii.map((k) => h`<details class="kutiya" data-kutiya="${k.adres}"><summary><b>${k.ime}</b> <span class="s">${k.adres}, ${!k.aktivna ? 'не се чете' : k.hora.length ? `достъп: ${k.hora.length}` : 'още никой няма достъп'}</span></summary><form class="f-kutiya"><input type="hidden" name="adres" value="${k.adres}">
        ${k.aktivna && k.greshka && h`<p class="saobshtenie vnimanie">${neSeChete(k)}</p>`}
        <div class="tri"><label>Име на кутията или отдела<input name="ime" maxlength="40" value="${k.ime}" required></label><label>Новите тикети възлагай на<select name="komu">${izbor(x.hora, k.komu, 'никого')}</select></label></div>
        <fieldset><legend>Кой има достъп</legend>${x.hora.map((c) => { const vinagi = k.adres === x.kutiya && x.upraviteli.includes(c.imeyl); return h`<label class="otmetka"><input type="checkbox" name="hora" value="${c.imeyl}" ${k.hora.includes(c.imeyl) ? 'checked' : ''} ${vinagi ? 'disabled' : ''}>${chovek(c)}${vinagi && ', управител'}</label>`; })}</fieldset>
        <fieldset><legend>Автоматични писма</legend><label class="otmetka"><input type="checkbox" name="avto" ${k.avto ? 'checked' : ''}>На нов тикет изпращай автоматичен отговор с номера</label><label class="otmetka"><input type="checkbox" name="chas" ${k.chas ? 'checked' : ''}>С бутон „Запазете час“ в него</label><label class="otmetka"><input type="checkbox" name="otsenka" ${k.otsenka ? 'checked' : ''}>Час след приключване питай клиента за оценка от 1 до 5</label></fieldset>
        ${k.adres !== x.kutiya && h`<label class="otmetka"><input type="checkbox" name="aktivna" ${k.aktivna ? 'checked' : ''}>Чети пощата от тази кутия</label>`}
        <p class="greshka" role="alert"></p><div class="butoni"><button class="buton">Запазете</button></div></form></details>`)}
      <form id="f-kutiya" class="pod"><div class="tri"><label>Адрес на нова кутия<input type="email" name="adres" maxlength="254" required></label><label>Име или отдел<input name="ime" maxlength="40" required></label></div><p class="s">Кутията трябва вече да съществува в Microsoft 365 и да ѝ е дадено право с nastroyka\\poshta.ps1.</p><p class="greshka" role="alert"></p><div class="butoni"><button class="buton vtori">Добавете</button></div></form></section>
    <section class="karta"><h2>Клиенти към служител</h2><p class="s">Нов тикет от адрес в списъка отива направо при служителя, ако той има достъп до кутията, в която е дошъл. Списъкът е преди етикетите и преди избраното за кутията.</p>
      ${[...new Set(x.razpredelenie.map((r) => r.komu))].map((m) => { const s = x.razpredelenie.filter((r) => r.komu === m); return h`<details class="kutiya" open><summary><b>${x.hora.find((c) => c.imeyl === m)?.ime ?? m}</b> <span class="s">адреси: ${s.length}</span></summary><ul class="faylove pod">${s.map((r) => h`<li>${r.adres}<button type="button" data-adres="${r.adres}" aria-label="Махнете ${r.adres}">×</button></li>`)}</ul></details>`; })}
      <form id="f-razpredeli" class="pod"><div class="tri"><label>Имейл адреси<small>По един на ред. „@firma.bg“ хваща всички от фирмата.</small><textarea name="adresi" required></textarea></label><label>Служител<small>Който вече е в списъка, се премества.</small><select name="komu" required>${izbor(x.hora, '', 'Изберете')}</select></label></div><p class="greshka" role="alert"></p><div class="butoni"><button class="buton vtori">Добавете</button></div></form></section>
    <form class="karta" id="f-vreme"><h2>Работно време</h2><p class="s">От него зависят автоматичният отговор, срокът и часът на напомнянията. Сега: ${x.rabotim ? 'отворено' : `затворено${x.otvaryame ? `, отваряме ${x.otvaryame}` : ''}`}</p>
      ${SEDMITSA.map(([d, ime]) => { const c = x.vreme.grafik[d]; return h`<div class="den"><label class="otmetka"><input type="checkbox" name="den${d}" ${c ? 'checked' : ''}>${ime}</label><input type="time" name="ot${d}" aria-label="${ime}, от" value="${c?.[0] ?? '09:00'}"><input type="time" name="do${d}" aria-label="${ime}, до" value="${c?.[1] ?? '18:00'}"></div>`; })}
      <label class="otmetka"><input type="checkbox" name="praznitsi" ${x.vreme.praznitsi ? 'checked' : ''}>На официалните празници не работим</label>
      <label>Други почивни дни<small>По една дата на ред, например 2027-08-16.</small><textarea name="pochivni">${x.vreme.pochivni.join('\n')}</textarea></label><p class="greshka" role="alert"></p><div class="butoni"><button class="buton">Запазете</button></div></form>
    <form class="karta" id="f-potvarzhdenie"><h2>Автоматичен отговор</h2><p class="s">За кои кутии тръгва, се избира от „Кутии“. Не отива на бюлетини, автоматични писма и колеги. {номер} става номерът на тикета, а {отваряме} денят и часът, в който отваряме.</p>
      <label>В работно време<textarea name="raboten" maxlength="5000" required>${x.tekstove.raboten}</textarea></label><label>Извън работно време<textarea name="pochiven" maxlength="5000" required>${x.tekstove.pochiven}</textarea></label><p class="greshka" role="alert"></p><div class="butoni"><button class="buton">Запазете</button></div></form>
    <form class="karta" id="f-srok"><h2>Срок за отговор</h2><p class="s">В работни часове, според приоритета. След срока тикетът е просрочен и управителите получават известие. 0 значи без срок.</p><div class="srokove">${[3, 2, 1, 0].map((p) => h`<label>${PRIORITETI[p][0].toUpperCase() + PRIORITETI[p].slice(1)}<input type="number" name="srok${p}" min="0" max="200" step="1" value="${x.srokove[p]}" required></label>`)}</div><p class="greshka" role="alert"></p><div class="butoni"><button class="buton">Запазете</button></div></form>
    <section class="karta"><h2>Етикети по услуга</h2><p class="s">Новият тикет получава първия етикет, чиято дума се среща в темата или в началото на писмото. Служителят може да го смени.</p>
      ${x.etiketi.map((y) => h`<div class="red"><div><p><b>${y.ime}</b>${y.yaven === 1 && ' (вижда се във формата за клиенти)'}</p><p class="s">${y.dumi || 'без думи, слага се на ръка'}${y.komu && `; възлага се на ${x.hora.find((c) => c.imeyl === y.komu)?.ime ?? `${y.komu} (без достъп)`}`}</p></div><div class="butoni"><button type="button" class="link" data-promeni="${y.n}" aria-label="Променете ${y.ime}">Променете</button><button type="button" class="link" data-iztriy="${y.n}" aria-label="Изтрийте ${y.ime}">Изтрийте</button></div></div>`)}
      <form id="f-etiket" class="pod"><div class="tri"><label>${e ? 'Име' : 'Нов етикет'}<input name="ime" maxlength="60" value="${e?.ime ?? ''}" required></label><label>Възлагай на<select name="komu">${izbor(x.hora, e?.komu, 'никого')}</select></label></div><label>Думи<small>Със запетая. Стига и началото: „наслед“ хваща „наследство“ и „наследници“.</small><input name="dumi" value="${e?.dumi ?? ''}"></label><label class="otmetka"><input type="checkbox" name="yaven" ${e?.yaven ? 'checked' : ''}>Клиентът може да го избере във формата</label><p class="greshka" role="alert"></p><div class="butoni"><button class="buton vtori">${e ? 'Запазете' : 'Добавете'}</button></div></form></section>
    <section class="karta"><h2>Служители с достъп</h2><p class="s">Влизат с профила си в БУЛАДМИН. Новият служител вижда ${x.kutiya}, а останалите кутии се дават от „Кутии“. Управители: ${x.upraviteli.join(', ')}. Те се сменят в настройките на сървъра.</p>${x.ekip.map((y) => h`<div class="red"><p>${y.ime ? `${y.ime}, ${y.imeyl}` : y.imeyl}${!y.ime && h`<br><span class="s">още няма подпис</span>`}</p><button type="button" class="link" data-izvadi="${y.imeyl}">Махнете</button></div>`)}<form id="f-ekip" class="pod"><label>Имейл на служител<input type="email" name="imeyl" maxlength="254" required></label><p class="greshka" role="alert"></p><div class="butoni"><button class="buton vtori">Добавете</button></div></form></section>`);
  const zapazi = async (telo) => { await prati('nastroyki', telo); await nastroyki('Запазено.'); scrollTo(0, 0); };
  for (const f of ekran.querySelectorAll('.f-kutiya')) forma(f, async (d) => { await prati('kutii', { adres: d.get('adres'), ime: d.get('ime'), komu: d.get('komu'), hora: d.getAll('hora'), avto: d.has('avto'), chas: d.has('chas'), otsenka: d.has('otsenka'), aktivna: d.has('aktivna') }); await nastroyki(`Кутията „${d.get('ime')}“ е запазена.`); scrollTo(0, 0); });
  forma($('#f-kutiya'), async (d) => { await prati('kutii', Object.fromEntries(d)); await nastroyki('Кутията е добавена. Отворете я и дайте достъп.'); scrollTo(0, 0); });
  forma($('#f-razpredeli'), async (d) => { const { broy: b } = await prati('razpredeli', Object.fromEntries(d)); await nastroyki(b === 1 ? 'Адресът е добавен.' : `Добавени адреси: ${b}.`); $('#f-razpredeli').scrollIntoView({ block: 'center' }); });
  for (const b of ekran.querySelectorAll('[data-adres]')) b.addEventListener('click', () => { if (confirm(`Да махнем ли ${b.dataset.adres} от списъка?`)) prati('razpredeli/mahni', { adres: b.dataset.adres }).then(() => nastroyki('Адресът е махнат от списъка.')).then(() => $('#f-razpredeli').scrollIntoView({ block: 'center' })).catch(greshkata); });
  forma($('#f-vreme'), (d) => zapazi({ vreme: { grafik: [0, 1, 2, 3, 4, 5, 6].map((i) => (d.has(`den${i}`) ? [d.get(`ot${i}`), d.get(`do${i}`)] : null)), praznitsi: d.has('praznitsi'), pochivni: d.get('pochivni').split(/[\s,;]+/).filter(Boolean) } }));
  forma($('#f-potvarzhdenie'), (d) => zapazi({ tekstove: { raboten: d.get('raboten'), pochiven: d.get('pochiven') } }));
  forma($('#f-srok'), (d) => zapazi({ srokove: [0, 1, 2, 3].map((p) => Number(d.get(`srok${p}`))) }));
  forma($('#f-etiket'), async (d) => { await prati('etiketi', { n: e?.n, ...Object.fromEntries(d), yaven: d.has('yaven') }); await nastroyki('Етикетът е записан.'); $('#f-etiket').scrollIntoView({ block: 'center' }); });
  for (const b of ekran.querySelectorAll('[data-promeni]')) b.addEventListener('click', () => nastroyki('', Number(b.dataset.promeni)).then(() => { const f = $('#f-etiket'); f.scrollIntoView({ block: 'center' }); f.ime.focus({ preventScroll: true }); }).catch(greshkata));
  for (const b of ekran.querySelectorAll('[data-iztriy]')) b.addEventListener('click', () => { if (confirm('Да изтрием ли етикета? Тикетите с него остават без етикет.')) prati('etiketi/iztriy', { n: Number(b.dataset.iztriy) }).then(() => nastroyki('Етикетът е изтрит.')).catch(greshkata); });
  forma($('#f-ekip'), async (d) => { await prati('ekip', { imeyl: d.get('imeyl') }); await nastroyki('Служителят е добавен.'); });
  for (const b of ekran.querySelectorAll('[data-izvadi]')) b.addEventListener('click', () => { if (confirm(`Да махнем ли достъпа на ${b.dataset.izvadi}? Отворените тикети стават свободни.`)) prati('izvadi', { imeyl: b.dataset.izvadi }).then(() => nastroyki('Служителят вече няма достъп.')).catch(greshkata); });
}

// ---- начало
const EKRANI = { novo: () => novo(), podpis: () => podpis(), shabloni: () => shabloni(), izvestiya: () => izvestiyata(), otchet: () => otchet(), nastroyki: () => nastroyki() };
let pogledSega = 'novi';
async function pokazhi() {
  clearInterval(obnovyavane); ++otvarya;
  const kade = location.hash.slice(1), n = /^z=(\d+)$/.exec(kade)?.[1];
  try {
    if (n) { menyu(''); await edna(n); } else if (Object.hasOwn(EKRANI, kade)) { menyu(kade); await EKRANI[kade](); } else {
      const nov = Object.hasOwn(POGLEDI, kade) ? kade : 'novi';
      if (nov !== pogledSega) filtar = { q: '', sluzhitel: '', etiket: '', kutiya: filtar.kutiya, prioritet: '' };
      pogledSega = nov; menyu(nov); await spisak(nov);
    }
    ekran.focus({ preventScroll: true }); scrollTo(0, 0);
  } catch (g) { greshkata(g); }
}
function kod() {
  ekran.innerHTML = h`<div class="karta"><h1>Код за вход</h1><p>Влязохте без код от телефона. Ще изпратим код на ${az.imeyl}.</p><p class="s">За да не го правите всеки път, включете код от телефона в профила си в БУЛАДМИН.</p><p class="greshka" id="g-kod" role="alert"></p><p class="pod"><button type="button" class="buton" id="prati">Изпратете код</button></p><form id="f-kod" class="pod" hidden><label>Код от писмото<input name="kod" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label><p class="greshka" role="alert"></p><div><button class="buton">Влезте</button></div></form></div>`;
  $('#prati').addEventListener('click', async (e) => { e.target.disabled = true; $('#g-kod').textContent = ''; try { await prati('kod'); $('#f-kod').hidden = false; $('#f-kod').kod.focus(); e.target.textContent = 'Изпратете нов код'; } catch (g) { $('#g-kod').textContent = g.message; } e.target.disabled = false; });
  forma($('#f-kod'), async (d) => { await prati('proverikod', { kod: d.get('kod') }); location.reload(); });
}
$('#izlez').addEventListener('click', async () => { try { await izvestiya.izklyuchi(); } catch { /* изходът е по-важен */ } try { location.assign((await prati('izlez')).kam); } catch { location.reload(); } });
try {
  az = await cheti('az'); broy = az.broy ?? {};
  $('#koy').textContent = az.ime;
  if (az.kod) kod(); else { addEventListener('hashchange', pokazhi); izvestiya.podnovi().catch(() => {}); await pokazhi(); }
} catch (g) {
  $('.dolu').hidden = g.status !== 403;
  const greshka = new URLSearchParams(location.search).has('greshka');
  ekran.innerHTML = g.status === 401 ? h`<h1>Support</h1>${greshka && h`<p class="greshka" role="alert">Влизането не успя. Опитайте отново.</p>`}<p>Влезте със служебния си профил в БУЛАДМИН.</p><p><a class="buton" href="/api/auth/buladmin/start?ekip">Влезте</a></p>` : h`<h1>Няма достъп</h1><p role="alert">${g.message}</p>`;
}
