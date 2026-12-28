// Как изглеждат писмата: стилът на БУЛАДМИН, подписът на служителя и цитираното писмо.
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const SHRIFT = "font-family:Onest,'Segoe UI',Arial,sans-serif";
const FIRMA = 'БУЛАДМИН ЕООД, ЕИК 209083825, гр. Долни Дъбник';

/** Ред от текста: **удебелено** и връзки. Всичко останало излиза, както е написано. */
const red = (t) => t.split(/(https?:\/\/[^\s<>"]+[^\s<>".,;:!?)])/).map((c, i) => (i % 2 ? `<a href="${esc(c)}" style="color:#10294C;word-break:break-all">${esc(c)}</a>` : esc(c).replace(/\*\*(\S(?:.*?\S)?)\*\*/g, '<b>$1</b>'))).join('');
/** Празен ред прави нов абзац, а редове с „- “ стават списък. */
export function tekstKamHtml(tekst) {
  return tekst.replace(/\r\n?/g, '\n').trim().split(/\n\s*\n/).map((abzats) => {
    const parcheta = [];
    for (const r of abzats.split('\n')) {
      const t = /^\s*[-•]\s+(.*)$/.exec(r), vid = t ? 'spisak' : 'tekst';
      if (parcheta.at(-1)?.vid !== vid) parcheta.push({ vid, r: [] });
      parcheta.at(-1).r.push(red(t ? t[1] : r));
    }
    return parcheta.map(({ vid, r }) => (vid === 'spisak' ? `<ul style="margin:0 0 16px;padding-left:22px">${r.map((x) => `<li style="margin:0 0 4px">${x}</li>`).join('')}</ul>` : `<p style="margin:0 0 16px">${r.join('<br>')}</p>`)).join('');
  }).join('');
}

/** Подписът от бранд кита (05_Email/signature.html). */
export function podpis(env, { ime, dlazhnost, telefon, kutiya = env.KUTIYA }) {
  const vrazka = (adres, t, tsvyat = '#10294C') => `<a href="${esc(adres)}" style="color:${tsvyat};text-decoration:none">${esc(t)}</a>`;
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="${SHRIFT};font-size:14px;line-height:21px;color:#10294C"><tr><td style="padding-right:20px;border-right:2px solid #B5862A;vertical-align:middle"><img src="${esc(env.OSNOVA)}/brand/signature-logo.png" width="190" height="44" alt="BULADMIN" style="display:block;border:0"></td><td style="padding-left:20px"><strong style="font-size:16px">${esc(ime)}</strong><br>${dlazhnost ? `<span style="color:#4A5A73">${esc(dlazhnost)}</span><br>` : ''}${telefon ? `${vrazka(`tel:${telefon.replace(/[^\d+]/g, '')}`, telefon)}<br>` : ''}${vrazka(`mailto:${kutiya}`, kutiya)}<br>${vrazka('https://www.buladmin.eu', 'www.buladmin.eu', '#80590F')}</td></tr></table>`;
}

const buton = (adres, t) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px"><tr><td style="background:#10294C;border-radius:8px"><a href="${esc(adres)}" style="display:inline-block;padding:12px 24px;${SHRIFT};font-size:16px;font-weight:bold;color:#FFFFFF;text-decoration:none">${esc(t)}</a></td></tr></table>`;
const BUTON_ZA_CHAS = `<p style="margin:0 0 8px">Ако искате да поговорим, изберете удобен за Вас час.</p>${buton('https://booking.buladmin.eu/', 'Запазете час')}`;

/** Само таблици и вписани стилове: така изглежда еднакво в Outlook, Gmail и abv. `podpisat` е готов HTML или празно за автоматично писмо. */
export function list({ nomer, tyalo, podpisat = '', chas = false }) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBFAF7"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:#FFFFFF;border:1px solid #DCD7CB;${SHRIFT};font-size:16px;line-height:1.5;color:#10294C"><tr><td style="background:#10294C;border-bottom:3px solid #B5862A;padding:20px 28px;font-size:20px;font-weight:bold;letter-spacing:1px;color:#FFFFFF">БУЛ<span style="color:#E0B65E">АДМИН</span></td><td align="right" style="background:#10294C;border-bottom:3px solid #B5862A;padding:20px 28px;font-size:14px;color:#FFFFFF;white-space:nowrap">Тикет ${esc(nomer)}</td></tr><tr><td colspan="2" style="padding:28px 28px 12px;text-align:left">${tyalo}${chas ? BUTON_ZA_CHAS : ''}</td></tr>${podpisat ? `<tr><td colspan="2" style="padding:0 28px 24px">${podpisat}</td></tr>` : ''}<tr><td colspan="2" style="padding:14px 28px 18px;border-top:1px solid #DCD7CB;font-size:13px;color:#4A5A73;text-align:left">Ако пишете пак по същия въпрос, оставете ${esc(nomer)} в темата. Тикета си следите на <a href="https://support.buladmin.eu/#sledi=${esc(nomer)}" style="color:#4A5A73">support.buladmin.eu</a> с профил или с код по имейла.<br>${FIRMA}</td></tr></table></td></tr></table>`;
}
const stranitsa = (t) => `<!DOCTYPE html><html lang="bg"><head><meta charset="utf-8"></head><body style="margin:0;padding:0">${t}</body></html>`;
/** Новото писмо стои над цитираното, което Microsoft е сложил в черновата. */
export function sTsitat(novo, chernova) {
  if (!chernova) return stranitsa(novo);
  const m = /<body[^>]*>/i.exec(chernova);
  return m ? chernova.slice(0, m.index + m[0].length) + novo + chernova.slice(m.index + m[0].length) : stranitsa(novo + chernova);
}

/** Първото автоматично писмо. Кой от двата текста тръгва, зависи от работното време. Управителят може да ги смени. */
export const AVTOMATICHNI = {
  raboten: 'Здравейте,\n\nПолучихме писмото Ви. Номерът на тикета е **{номер}**.\n\nЩе Ви отговори служител на БУЛАДМИН. Това потвърждение е автоматично.',
  pochiven: 'Здравейте,\n\nПолучихме писмото Ви. Номерът на тикета е **{номер}**.\n\nВ момента не работим. Отваряме отново: **{отваряме}** Тогава ще Ви отговори служител на БУЛАДМИН.\n\nТова потвърждение е автоматично.',
};
export const potvarzhdenie = (nomer, tekst, otvaryame, chas) => list({ nomer, tyalo: tekstKamHtml(tekst.replaceAll('{номер}', nomer).replaceAll('{отваряме}', otvaryame)), chas });
/** Молба за оценка: всяко число е връзка. */
export function otsenka(env, nomer, klyuch) {
  const chislo = (n) => `<td style="padding-right:8px"><a href="${esc(env.OSNOVA)}/otsenka/#k=${klyuch}&amp;o=${n}" style="display:block;width:46px;line-height:46px;text-align:center;border:1px solid #10294C;border-radius:8px;font-size:18px;font-weight:bold;color:#10294C;text-decoration:none">${n}</a></td>`;
  return list({ nomer, tyalo: `${tekstKamHtml(`Здравейте,\n\nТикет **${nomer}** е приключен. Как се справихме? Изберете оценка от 1 (слабо) до 5 (отлично).`)}<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr>${[1, 2, 3, 4, 5].map(chislo).join('')}</tr></table>` });
}
/** Известие по имейл до служител, който не е включил известията в браузъра. */
export const izvestie = (env, { tekst, adres }) => stranitsa(`<div style="${SHRIFT};font-size:16px;line-height:1.5;color:#10294C;padding:24px"><p>${esc(tekst)}</p>${buton(env.OSNOVA + adres, 'Отворете')}<p style="font-size:13px;color:#4A5A73">Ако включите известията в support.buladmin.eu, те ще идват направо на устройството Ви вместо по имейл.</p></div>`);
export const kodZaVhod = (kod) => stranitsa(`<div style="${SHRIFT};font-size:16px;color:#10294C;padding:24px"><p>Кодът Ви за support.buladmin.eu е</p><p style="font-size:28px;font-weight:bold;letter-spacing:4px">${esc(kod)}</p><p>Важи 10 минути. Ако не влизате Вие, сменете паролата си.</p></div>`);

/** Писмото, с което тикетът от сайта влиза в кутията. Екипът го вижда и в Outlook. */
export const otSayta = ({ ime, imeyl }, tekst, prez) => stranitsa(`<div style="${SHRIFT};font-size:16px;line-height:1.5;color:#10294C">${tekstKamHtml(tekst)}<p style="font-size:13px;color:#4A5A73">Изпратено през support.buladmin.eu от ${esc(ime)} (${esc(imeyl)})${prez === 'forma' ? ', без вход: имейлът не е потвърден' : ''}</p></div>`);

/** Кодът, с който клиентът без профил отваря тикета си. */
export const kodZaTiket = (env, nomer, kod) => list({ nomer, tyalo: `${tekstKamHtml(`Здравейте,\n\nПолучихме въпроса Ви. Номерът на тикета е **${nomer}**, а кодът за следенето му:`)}<p style="margin:0 0 16px;font-size:26px;font-weight:bold;letter-spacing:4px">${esc(`${kod.slice(0, 4)}-${kod.slice(4)}`)}</p>${buton(`${env.OSNOVA}/#sledi=${nomer}`, 'Отворете тикета')}${tekstKamHtml('С номера и кода виждате отговорите и можете да пишете. Не ги давайте на други хора.\n\nАко не сте пускали тикет, не правете нищо.')}` });

/** Темата носи номера само веднъж, колкото и пъти да се отговаря. */
export const NOMER_V_TEMA = /\[?SUP-(\d{4,9})\]?/gi;
export function temaS(nomer, tema, otgovor) {
  const chista = tema.replace(NOMER_V_TEMA, '').replace(/^(\s*(re|fw|fwd|отг|отн|пр)\s*:\s*)+/i, '').replace(/\s+/g, ' ').trim() || 'Вашето писмо';
  return `${otgovor ? 'Re: ' : ''}${chista.slice(0, 200)} [${nomer}]`;
}
