import { criarVagas, dividirParcelas, montarLancamentos } from './compras';
import { Compra, EU } from './modelos';

describe('compras', () => {
  it('caso 1: R$ 100 em 3x', () => {
    expect(dividirParcelas(10000, 3)).toEqual([3334, 3333, 3333]);
  });

  it('coloca cada parcela na sua fatura, virando o ano', () => {
    let n = 0;
    const compra: Compra = {
      id: 'c1',
      cartaoId: 'nu',
      descricao: 'Tênis',
      valorTotalCentavos: 30000,
      dataCompra: '2026-11-10',
      categoriaId: 'outros',
      parcelas: 3,
      recorrente: false,
      divisao: { modo: 'igual', participantes: [{ pessoaId: EU }, { pessoaId: 'ana' }] },
    };
    const vagas = criarVagas(3, '2026-12', () => `l${++n}`);
    const { lancamentos, divisoes } = montarLancamentos(compra, vagas);
    expect(lancamentos.map((l) => [l.faturaRef, l.numeroParcela, l.valorCentavos])).toEqual([
      ['2026-12', 1, 10000],
      ['2027-01', 2, 10000],
      ['2027-02', 3, 10000],
    ]);
    expect(divisoes).toHaveLength(6);
    expect(divisoes.every((d) => d.valorCentavos === 5000)).toBe(true);
  });
});
