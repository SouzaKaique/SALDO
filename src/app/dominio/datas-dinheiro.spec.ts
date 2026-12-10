import { dataNoMes, diasEntre, formatarData, formatarRef, hojeISO, somarMeses } from './datas';
import { digitosParaCentavos, formatarBRL } from './dinheiro';

describe('datas', () => {
  it('usa o fuso de São Paulo', () => {
    expect(hojeISO(new Date('2027-01-01T02:00:00Z'))).toBe('2026-12-31');
    expect(hojeISO(new Date('2027-01-01T03:00:00Z'))).toBe('2027-01-01');
  });

  it('soma meses, limita o dia e formata', () => {
    expect(somarMeses('2026-12', 1)).toBe('2027-01');
    expect(somarMeses('2027-01', -1)).toBe('2026-12');
    expect(dataNoMes('2027-02', 31)).toBe('2027-02-28');
    expect(diasEntre('2026-12-10', '2027-01-08')).toBe(29);
    expect(formatarData('2027-01-08')).toBe('08/01/2027');
    expect(formatarRef('2027-01')).toBe('jan/2027');
  });
});

describe('dinheiro', () => {
  it('formata em reais e lê a máscara', () => {
    expect(formatarBRL(137276).replace(/\s/g, ' ')).toBe('R$ 1.372,76');
    expect(digitosParaCentavos('R$ 1.372,76')).toBe(137276);
    expect(digitosParaCentavos('')).toBe(0);
  });
});
