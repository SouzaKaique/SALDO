import { cicloDaRef, proximaRefAVencer, refDaCompra, statusDaFatura } from './ciclo-fatura';

const nubank = { diaFechamento: 1, diaVencimento: 8 };
const viraMes = { diaFechamento: 25, diaVencimento: 5 };

describe('refDaCompra', () => {
  it('caso 4: fecha dia 1 e vence dia 8', () => {
    expect(refDaCompra('2026-12-31', nubank)).toBe('2027-01');
    expect(cicloDaRef('2027-01', nubank).venceEm).toBe('2027-01-08');
    expect(refDaCompra('2027-01-01', nubank)).toBe('2027-02');
    expect(cicloDaRef('2027-02', nubank).venceEm).toBe('2027-02-08');
    expect(refDaCompra('2026-12-01', nubank)).toBe('2027-01');
  });

  it('cartão que fecha num mês e vence no outro', () => {
    expect(refDaCompra('2026-12-24', viraMes)).toBe('2027-01');
    expect(refDaCompra('2026-12-25', viraMes)).toBe('2027-02');
    expect(cicloDaRef('2027-01', viraMes)).toEqual({
      ref: '2027-01',
      fechaEm: '2026-12-25',
      venceEm: '2027-01-05',
    });
  });

  it('fechamento dia 31 se ajusta a meses curtos', () => {
    const cartao = { diaFechamento: 31, diaVencimento: 10 };
    expect(refDaCompra('2027-02-27', cartao)).toBe('2027-03');
    expect(refDaCompra('2027-02-28', cartao)).toBe('2027-04');
  });

  it('respeita as datas gravadas depois de mudar os dias do cartão', () => {
    const gravadas = ['2026-12', '2027-01'].map((ref) => cicloDaRef(ref, nubank));
    const novo = { diaFechamento: 20, diaVencimento: 27 };
    expect(refDaCompra('2026-12-10', novo, gravadas)).toBe('2027-01');
    expect(refDaCompra('2027-01-05', novo, gravadas)).toBe('2027-02');
  });
});

describe('proximaRefAVencer', () => {
  it('troca só depois do vencimento', () => {
    expect(proximaRefAVencer('2026-12-10', nubank)).toBe('2027-01');
    expect(proximaRefAVencer('2027-01-08', nubank)).toBe('2027-01');
    expect(proximaRefAVencer('2027-01-09', nubank)).toBe('2027-02');
  });
});

describe('statusDaFatura', () => {
  it('aberta, fechada e paga', () => {
    const { fechaEm } = cicloDaRef('2027-01', nubank);
    expect(statusDaFatura({ fechaEm }, '2026-12-31')).toBe('aberta');
    expect(statusDaFatura({ fechaEm }, '2027-01-01')).toBe('fechada');
    expect(statusDaFatura({ fechaEm, pagaEm: '2027-01-05' }, '2027-01-06')).toBe('paga');
  });
});
