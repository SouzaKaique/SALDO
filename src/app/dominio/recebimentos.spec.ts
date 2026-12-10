import { abaterRecebimentos } from './recebimentos';

const d = (ref: string, valorCentavos: number) => ({ ref, cartaoId: 'nu', valorCentavos });

describe('abaterRecebimentos', () => {
  it('caso 5: abate primeiro a dívida mais antiga', () => {
    const { situacoes, credito } = abaterRecebimentos(
      [d('2027-01', 3000), d('2026-12', 5000)],
      6000,
    );
    expect(situacoes.map((s) => [s.ref, s.pago, s.pendente])).toEqual([
      ['2026-12', 5000, 0],
      ['2027-01', 1000, 2000],
    ]);
    expect(credito).toBe(0);
  });

  it('pagamento a mais vira crédito', () => {
    expect(abaterRecebimentos([d('2027-01', 3000)], 5000).credito).toBe(2000);
  });

  it('estorno maior que as compras abate outra fatura', () => {
    const { situacoes, credito } = abaterRecebimentos([d('2026-12', 5000), d('2027-01', -2000)], 0);
    expect(situacoes.map((s) => s.pendente)).toEqual([3000, 0]);
    expect(credito).toBe(0);
  });
});
