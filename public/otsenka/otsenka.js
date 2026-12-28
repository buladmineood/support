// Оценка от клиента. Ключът стои след # и не стига до сървъра с адреса на страницата.
import { forma, zayavka } from '/obshto/api.js';
import { $, h } from '/obshto/html.js';

const ekran = $('#ekran'), q = new URLSearchParams(location.hash.slice(1)), klyuch = q.get('k') ?? '', OPISANIE = { 1: 'слабо', 5: 'отлично' };
let otsenka = Number(q.get('o')), pipnato = false;
if (!/^[0-9a-f]{64}$/.test(klyuch)) ekran.innerHTML = h`<div class="karta"><h1>Връзката не е пълна</h1><p>Отворете я отново от писмото.</p></div>`;
else {
  ekran.innerHTML = h`<form class="karta" id="f"><h1>Как се справихме?</h1><fieldset><legend class="sr">Оценка</legend><div class="otsenki">${[1, 2, 3, 4, 5].map((n) => h`<label><input type="radio" name="otsenka" value="${n}" ${n === otsenka ? 'checked' : ''}><span>${n}</span>${OPISANIE[n] && h`<small>${OPISANIE[n]}</small>`}</label>`)}</div></fieldset>
    <p class="saobshtenie" role="status" id="zapisana"></p><label>Искате ли да добавите нещо?<small>По желание. Вижда го екипът на БУЛАДМИН.</small><textarea name="komentar" maxlength="1000"></textarea></label><p class="greshka" role="alert"></p><div><button class="buton">Изпратете</button></div></form>`;
  const f = $('#f'), zapishi = async (telo) => { await zayavka('/api/otsenka', { klyuch, otsenka, ...telo }); $('#zapisana').textContent = `Записахме оценка ${otsenka}. Благодарим Ви!`; };
  const tiho = () => zapishi({}).catch((g) => { $('.greshka', f).textContent = g.message; });
  for (const r of f.querySelectorAll('[name=otsenka]')) r.addEventListener('change', () => { pipnato = true; otsenka = Number(r.value); tiho(); });
  forma(f, async (d) => { pipnato = true; if (!(otsenka >= 1 && otsenka <= 5)) throw new Error('Изберете оценка от 1 до 5.'); await zapishi({ komentar: d.get('komentar') }); });
  // Натиснатото число в писмото стига. Изчаква се малко и само при видима страница, за да не гласуват програмите, които проверяват връзки.
  const sama = () => setTimeout(() => { if (!pipnato && !document.hidden && !navigator.webdriver) tiho(); }, 1500);
  if (otsenka >= 1 && otsenka <= 5) { if (document.hidden) document.addEventListener('visibilitychange', sama, { once: true }); else sama(); }
}
