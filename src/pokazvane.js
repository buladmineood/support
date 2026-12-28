// Чуждо писмо на екрана. Съдържанието му е недоверено: излиза в отделна рамка, без скриптове и без достъп до системата.
const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const STIL = "body{margin:0;padding:4px 2px 12px;font:16px/1.5 Onest,'Segoe UI',Arial,sans-serif;color:#10294C;overflow-wrap:anywhere}img{max-width:100%;height:auto}pre{white-space:pre-wrap;font:inherit;margin:0}";

/** `vatreshni` свързва cid на картинките в писмото с адресите им тук. */
export function pokazhi({ vid, tekst, vatreshni = {} }) {
  const tyalo = vid === 'text' ? `<pre>${esc(tekst)}</pre>` : tekst.replace(/cid:([^"'\s>)]+)/gi, (tsyaloto, id) => {
    let k = id; try { k = decodeURIComponent(id); } catch { /* остава както е */ }
    return Object.hasOwn(vatreshni, k) ? vatreshni[k] : tsyaloto;
  });
  return `<!DOCTYPE html><html lang="bg"><head><meta charset="utf-8"><base target="_blank"><style>${STIL}</style></head><body>${tyalo}</body></html>`;
}
/** Без разрешение картинките от интернет не се теглят: с тях подателят разбира кога и откъде е отворено писмото. */
export const zaglavki = (osnova, kartinki) => ({
  'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex',
  // allow-same-origin е само за да измери страницата височината; скриптове няма и без него, и с него.
  'Content-Security-Policy': `sandbox allow-same-origin allow-popups allow-popups-to-escape-sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src ${osnova}/api/prilozhenie/ ${osnova}/api/moi/prilozhenie/ ${osnova}/brand/ data:${kartinki ? ' https:' : ''}; base-uri 'none'; form-action 'none'; frame-ancestors 'self'`,
});
