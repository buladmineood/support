// Работното време: празници, лятно часово време и срокове само в работни часове.
import { expect, test } from 'vitest';
import * as v from '../src/vreme.js';
const RV = v.NACHALNO, CHAS = 3_600_000, na = (d, c) => v.vMs(d, c);

test('българско време през зимата, лятото и в деня на смяната', () => {
  expect(new Date(na('2027-01-04', '08:00')).toISOString()).toBe('2027-01-04T06:00:00.000Z');
  expect(new Date(na('2027-07-05', '08:00')).toISOString()).toBe('2027-07-05T05:00:00.000Z');
  expect(new Date(na('2027-03-28', '09:00')).toISOString()).toBe('2027-03-28T06:00:00.000Z');
  expect(new Date(na('2027-10-31', '00:00')).toISOString()).toBe('2027-10-30T21:00:00.000Z');
});
test('официалните празници', () => {
  for (const d of ['2026-12-28', '2027-01-01', '2027-04-30', '2027-05-01', '2027-05-03', '2027-05-04', '2027-05-06', '2026-04-10', '2026-04-13']) expect(v.praznikLi(d), d).toBe(true);
  for (const d of ['2026-12-29', '2027-01-04', '2027-05-05', '2026-04-14']) expect(v.praznikLi(d), d).toBe(false);
});
test('срокът прескача нощ, неделя и празник', () => {
  expect(v.srok(na('2027-01-11', '09:00'), 4 * CHAS, RV)).toBe(na('2027-01-11', '13:00'));
  expect(v.srok(na('2027-01-11', '16:00'), 4 * CHAS, RV)).toBe(na('2027-01-12', '10:00'));
  expect(v.srok(na('2027-01-16', '13:00'), 4 * CHAS, RV)).toBe(na('2027-01-18', '11:00')); // събота до 14, после понеделник
  expect(v.srok(na('2026-12-23', '17:00'), 4 * CHAS, RV)).toBe(na('2026-12-29', '11:00')); // Коледа и неделя; 28-и е почивен заради 26-и
  expect(v.mezhdu(na('2027-01-11', '16:00'), na('2027-01-12', '10:00'), RV)).toBe(4 * CHAS);
  expect(v.srok(na('2027-01-11', '16:00'), 4 * CHAS, { ...RV, pochivni: ['2027-01-12'] })).toBe(na('2027-01-13', '10:00'));
});
test('кога отваряме, с думи', () => {
  expect(v.rabotimLi(na('2027-01-11', '17:59'), RV)).toBe(true);
  expect(v.rabotimLi(na('2027-01-11', '18:00'), RV)).toBe(false);
  expect(v.sDumi(v.otvaryane(na('2027-01-16', '14:00'), RV))).toBe('понеделник, 18 януари, 8:00 ч.');
});
test('грешно работно време не се приема', () => {
  const g = (x) => v.chisto({ ...RV, ...x });
  expect(g({})).toEqual(RV);
  for (const x of [{ grafik: Array(7).fill(null) }, { grafik: [...RV.grafik.slice(1), ['18:00', '08:00']] }, { grafik: [] }, { pochivni: ['2027-02-30'] }, { pochivni: 'x' }]) expect(g(x)).toBeNull();
});
test('периодите за отчета', () => {
  const sega = na('2027-01-03', '12:00'); // неделя
  expect(v.period('sedmitsa', sega)).toMatchObject({ otData: '2026-12-28', doData: '2027-01-03' });
  expect(v.period('minalasedmitsa', sega)).toMatchObject({ otData: '2026-12-21', doData: '2026-12-27' });
  expect(v.period('mesets', sega)).toMatchObject({ otData: '2027-01-01', doData: '2027-01-31', do: na('2027-02-01') });
  expect(v.period('minalmesets', sega)).toMatchObject({ otData: '2026-12-01', doData: '2026-12-31' });
});
