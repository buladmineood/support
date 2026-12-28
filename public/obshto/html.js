// Малки помощници за екраните. Всяка стойност се екранира, освен готовите парчета от h``
export class Html { constructor(t) { this.t = t; } toString() { return this.t; } }
export const esc = (x) => String(x).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const parche = (x) => (x instanceof Html ? x.t : Array.isArray(x) ? x.map(parche).join('') : x === false || x == null ? '' : esc(x));
export const h = (s, ...v) => new Html(s.reduce((a, t, i) => a + parche(v[i - 1]) + t));
export const $ = (sel, kade = document) => kade.querySelector(sel);
