// Екранът на клиента: нов тикет, списък със своите и един тикет с разговора в него.
import { cheti, forma, prati } from './obshto/api.js';
import { faylovete, poleZaFaylove } from './obshto/faylove.js';
import { $, h } from './obshto/html.js';
import { koga, razmer, visochina } from './obshto/pokazvane.js';

const ekran = $('#ekran'), VHOD = '/api/auth/buladmin/start', OBNOVI_MS = 60_000;
const SASTOYANIYA = { nova: 'приет', raboti: 'в работа', chaka: 'чака Ваш отговор', priklyuchena: 'приключен' };
let az = null, gost = null, uslugi = [], obnovyavane = 0, otvarya = 0;
const znak = (z) => h`<span class="znak ${z.sastoyanie === 'chaka' ? 'nova' : z.sastoyanie === 'nova' ? '' : z.sastoyanie}">${SASTOYANIYA[z.sastoyanie]}</span>`;

function menyu(sega) {
  const vrazka = (k, ime) => h`<a href="#${k}" aria-current="${k === sega ? 'page' : 'false'}">${ime}</a>`;
  $('#menyu').innerHTML = h`${vrazka('nov', 'Нов тикет')}${az && vrazka('moite', 'Моите тикети')}${gost ? vrazka(`t=${gost.n}`, `Тикет ${gost.nomer}`) : vrazka('sledi', 'Проследете тикет')}${az?.ekip && h`<a href="/ekip/">За екипа</a>`}${az ? h`<button type="button" class="link" id="izlez">Изход</button>` : h`<a href="${VHOD}">Вход</a>`}`;
  $('#izlez')?.addEventListener('click', async () => { try { location.assign((await prati('izlez')).kam); } catch { location.reload(); } });
}
const izgubenVhod = (g) => { if (g.status !== 401) return false; az = null; gost = null; menyu('sledi'); sledi(); return true; };
const greshkata = (g) => { if (!izgubenVhod(g)) ekran.innerHTML = h`<h1>Не се отвори</h1><p class="greshka" role="alert">${g.message}</p><p><a href="#nov">Към началото</a></p>`; };

// ---- нов тикет
function nov() {
  const greshka = new URLSearchParams(location.search).has('greshka');
  ekran.innerHTML = h`${greshka && h`<p class="saobshtenie vnimanie" role="alert">Влизането не успя. Опитайте отново.</p>`}<h1>С какво да помогнем?</h1><p>Опишете въпроса си за услугите на БУЛАДМИН. Ще отговорим по имейл.${!az && h` Не Ви трябва профил: ще получите номер и код, с които да следите тикета тук. Ако имате профил, <a href="${VHOD}">влезте</a>.`}</p>
    <form class="karta" id="f-nov">
      ${az ? h`<p class="s">Пишете като ${az.ime} (${az.imeyl}).</p>` : h`<div class="tri"><label>Име<input name="ime" maxlength="80" autocomplete="name" required></label><label>Имейл<input type="email" name="imeyl" maxlength="254" autocomplete="email" required></label></div>`}
      ${uslugi.length > 0 && h`<label>За коя услуга<select name="usluga"><option value="">Друго</option>${uslugi.map((u) => h`<option value="${u.n}">${u.ime}</option>`)}</select></label>`}
      <label>Тема<input name="tema" maxlength="200" required></label>
      <label>Какво се случва<small>Какво направихте и какво видяхте. Не пишете пароли и ЕГН.</small><textarea name="tekst" maxlength="20000" required></textarea></label>
      ${poleZaFaylove}<div class="nevidimo" aria-hidden="true"><label>Сайт<input name="sayt" tabindex="-1" autocomplete="off"></label></div>
      <p class="greshka" role="alert"></p><div><button class="buton">Изпратете</button></div></form>`;
  const f = $('#f-nov'), faylove = faylovete(f, az ? 15 : 5);
  forma(f, async (d) => {
    let r;
    try { r = await prati('moi/nov', { ...Object.fromEntries(d), vlyazal: Boolean(az), faylove: await faylove.vzemi() }); } catch (g) {
      if (g.status === 401) throw new Error('Сесията изтече. Копирайте текста си и влезте отново.');
      throw g;
    }
    if (az && r.n) { location.hash = `t=${r.n}`; return; }
    ekran.innerHTML = h`<div class="karta"><h1>Тикетът е приет</h1><p>Номерът му е <b>${r.nomer}</b>. До минута ще изпратим код на ${d.get('imeyl')}. С номера и кода следите тикета тук и отговаряте.</p><p>Ако писмото го няма, вижте и в спама.</p><p><a class="buton" href="#sledi=${r.nomer}">Въведете кода</a></p><p class="pod"><button type="button" class="buton vtori" id="oshte">Нов тикет</button></p></div>`;
    $('#oshte').addEventListener('click', () => { nov(); scrollTo(0, 0); });
    ekran.focus({ preventScroll: true }); scrollTo(0, 0);
  });
}

// ---- следене с номер и код
function sledi(nomer = '', saobshtenie = '') {
  ekran.innerHTML = h`<h1>Проследете тикет</h1><p>Въведете номера и кода от писмото, което Ви изпратихме.</p><p class="saobshtenie" role="status">${saobshtenie}</p>
    <form class="karta" id="f-vlez"><div class="tri"><label>Номер на тикета<input name="nomer" value="${nomer}" placeholder="SUP-1001" maxlength="20" required></label><label>Код<input name="kod" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="12" required></label></div><p class="greshka" role="alert"></p><div><button class="buton">Отворете тикета</button></div></form>
    <form class="karta pod" id="f-kod"><h2>Нямате код?</h2><p class="s">Ще изпратим нов на имейла, от който е тикетът. Предишният код спира да важи.</p><div class="tri"><label>Номер на тикета<input name="nomer" value="${nomer}" placeholder="SUP-1001" maxlength="20" required></label><label>Имейл<input type="email" name="imeyl" maxlength="254" autocomplete="email" required></label></div><p class="greshka" role="alert"></p><div><button class="buton vtori">Изпратете нов код</button></div></form>${!az && h`<p class="pod">Имате профил в БУЛАДМИН? <a href="${VHOD}">Влезте</a> и ще видите всичките си тикети.</p>`}`;
  forma($('#f-vlez'), async (d) => { const { n } = await prati('moi/vlez', Object.fromEntries(d)); ({ az, gost, uslugi } = await cheti('moi/az')); location.hash = `t=${n}`; });
  forma($('#f-kod'), async (d) => { await prati('moi/kod', Object.fromEntries(d)); sledi(d.get('nomer'), 'Ако номерът и имейлът са от един и същ тикет, кодът ще дойде до минута.'); ekran.focus({ preventScroll: true }); scrollTo(0, 0); });
}

// ---- моите тикети
function pokanaZaVhod() {
  ekran.innerHTML = h`<h1>Моите тикети</h1><p>Влезте с профила си в БУЛАДМИН. Ще видите тикетите от имейла на профила, и тези, които сте пратили по пощата до support@buladmin.eu.</p><p><a class="buton" href="${VHOD}">Влезте</a></p>`;
}
async function moite() {
  if (!az) return pokanaZaVhod();
  const moy = ++otvarya, { tiketi } = await cheti('moi/tiketi');
  if (moy !== otvarya) return;
  ekran.innerHTML = h`<div class="glava"><h1>Моите тикети</h1><a class="buton" href="#nov">Нов тикет</a></div><div class="stek">${tiketi.length ? h`<ul class="spisak">${tiketi.map((z) => h`<li><a href="#t=${z.n}"><span class="nomer">${z.nomer}</span><span class="sredata"><span class="tema">${z.tema}</span></span><span class="kray">${znak(z)}<span>${koga(z.posledno)}</span></span></a></li>`)}</ul>` : h`<p>Още нямате тикети от ${az.imeyl}.</p>`}</div>`;
}

// ---- един тикет
async function otvoriPismo(d) {
  if (d.dataset.gotovo) return;
  d.dataset.gotovo = '1';
  const n = d.dataset.pismo, ramka = $('iframe', d), spisak = $('.faylove', d);
  visochina(ramka); ramka.src = `/api/moi/pismo?n=${n}`;
  if (spisak) try {
    const { faylove } = await cheti(`moi/faylove?n=${n}`);
    spisak.innerHTML = faylove.map((f) => h`<li><a href="/api/moi/prilozhenie/${n}/${encodeURIComponent(f.id)}" target="_blank" rel="noopener">${f.ime}</a> <span class="s">${razmer(f.razmer)}</span></li>`).join('');
  } catch (g) { spisak.innerHTML = h`<li>${g.message}</li>`; }
}
const pismo = (p, otvoreno) => h`<details class="pismo ${p.vhod ? '' : 'nashe'}" data-pismo="${p.n}" ${otvoreno ? 'open' : ''}><summary><b>${p.vhod ? 'Вие' : p.koy ? `БУЛАДМИН, ${p.koy}` : 'БУЛАДМИН'}</b><span class="s">${koga(p.koga)}</span><span class="s otkas">${p.otkas}</span></summary><div class="vatre">${p.faylove && h`<ul class="faylove"><li>Файловете се зареждат…</li></ul>`}<iframe title="Текст на съобщението" sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"></iframe></div></details>`;
async function edin(n, saobshtenie = '') {
  if (!az && !gost) return sledi();
  const moy = ++otvarya, z = await cheti(`moi/tiket?n=${n}`);
  if (moy !== otvarya) return;
  const zatvoren = z.sastoyanie === 'priklyuchena';
  ekran.innerHTML = h`${az ? h`<p><a href="#moite">Към моите тикети</a></p>` : h`<p><button type="button" class="link" id="zabravi">Затворете достъпа с код на това устройство</button></p>`}<h1>${z.tema}</h1><p>${z.nomer}, от ${koga(z.sazdadena)} ${znak(z)}</p><p class="saobshtenie" role="status" id="izvestie">${saobshtenie}</p>
    <div class="stek">${z.pisma.map((p, i) => pismo(p, i === z.pisma.length - 1))}</div>
    <form class="karta" id="f-otgovor"><label>${zatvoren ? 'Проблемът се появи пак?' : 'Вашият отговор'}${zatvoren && h`<small>Ако пишете, тикетът се отваря отново.</small>`}<textarea name="tekst" maxlength="20000" required></textarea></label>${poleZaFaylove}<p class="greshka" role="alert"></p>
      <div class="butoni"><button class="buton">Изпратете</button>${!zatvoren && h`<button type="button" class="buton vtori" id="zatvori">Решено е, затворете тикета</button>`}</div></form>`;
  for (const d of ekran.querySelectorAll('.pismo')) { if (d.open) otvoriPismo(d); d.addEventListener('toggle', () => { if (d.open) otvoriPismo(d); }); }
  $('#zabravi')?.addEventListener('click', async () => { try { await prati('moi/izlez'); gost = null; location.hash = 'sledi'; } catch (g) { greshkata(g); } });
  const f = $('#f-otgovor'), faylove = faylovete(f, 15);
  forma(f, async (d) => { await prati('moi/otgovor', { n: z.n, tekst: d.get('tekst'), faylove: await faylove.vzemi() }); await edin(n, 'Съобщението е изпратено.'); $('#izvestie').scrollIntoView({ block: 'center' }); });
  $('#zatvori')?.addEventListener('click', async (e) => {
    if (f.tekst.value.trim() && !confirm('Написаното още не е изпратено. Да затворим ли тикета без него?')) return;
    e.target.disabled = true;
    try { await prati('moi/zatvori', { n: z.n }); await edin(n, 'Тикетът е затворен. Благодарим Ви!'); scrollTo(0, 0); } catch (g) { $('.greshka', f).textContent = g.message; e.target.disabled = false; }
  });
  // Новият отговор се появява сам, но не и докато човекът пише.
  clearInterval(obnovyavane);
  obnovyavane = setInterval(async () => {
    if (document.hidden) return;
    try {
      const y = await cheti(`moi/tiket?n=${n}`);
      if (moy !== otvarya || (y.pisma.length === z.pisma.length && y.sastoyanie === z.sastoyanie)) return;
      if (!f.tekst.value && !faylove.broy()) return await edin(n, y.pisma.length > z.pisma.length ? 'Има ново съобщение.' : '');
      $('#izvestie').textContent = 'Има промяна по тикета. Ще я видите, след като изпратите отговора си или отворите страницата отново.';
    } catch { /* следващият опит е след минута */ }
  }, OBNOVI_MS);
}

async function pokazhi() {
  clearInterval(obnovyavane); ++otvarya;
  const kade = location.hash.slice(1), n = /^t=(\d+)$/.exec(kade)?.[1], sl = /^sledi(?:=(SUP-\d+))?$/.exec(kade);
  menyu(n ? kade : sl ? 'sledi' : kade === 'moite' ? 'moite' : 'nov');
  try { if (n) await edin(n); else if (sl) sledi(sl[1]); else if (kade === 'moite') await moite(); else nov(); } catch (g) { greshkata(g); }
  ekran.focus({ preventScroll: true }); scrollTo(0, 0);
}
try { ({ az, gost, uslugi } = await cheti('moi/az')); addEventListener('hashchange', pokazhi); await pokazhi(); } catch (g) { greshkata(g); }
