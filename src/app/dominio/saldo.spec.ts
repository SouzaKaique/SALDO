import { rendaDoMes, saldoDoMes } from './saldo';

describe('saldo', () => {
  it('caso 8: renda menos minha parte menos gastos fixos', () => {
    expect(saldoDoMes({ renda: 137276, minhaParte: 40000, gastosFixos: 5000 })).toBe(92276);
  });

  it('renda extra só entra no mês dela', () => {
    const rendas = [
      { id: '1', descricao: 'Salário', valorCentavos: 137276, recorrente: true },
      {
        id: '2',
        descricao: 'Freela',
        valorCentavos: 20000,
        recorrente: false,
        data: '2027-01-15',
      },
    ];
    expect(rendaDoMes(rendas, '2027-01')).toBe(157276);
    expect(rendaDoMes(rendas, '2027-02')).toBe(137276);
  });
});
