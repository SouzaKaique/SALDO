import { comparar, compararCategorias } from './relatorio';

describe('relatório', () => {
  it('diferença em reais e em porcento', () => {
    expect(comparar(15000, 10000)).toMatchObject({ diferenca: 5000, variacao: 500 });
    expect(comparar(5000, 15000)).toMatchObject({ diferenca: -10000, variacao: -667 });
    expect(comparar(5000, 0).variacao).toBeNull();
    expect(comparar(5000, -100).variacao).toBeNull();
  });

  it('junta as categorias dos dois meses e ordena pela de agora', () => {
    const linhas = compararCategorias(
      new Map([
        ['lazer', 2000],
        ['mercado', 8000],
        ['casa', 0],
      ]),
      new Map([
        ['saude', 500],
        ['mercado', 4000],
      ]),
    );
    expect(linhas.map((l) => [l.id, l.diferenca, l.fracao])).toEqual([
      ['mercado', 4000, 1],
      ['lazer', 2000, 0.25],
      ['saude', -500, 0],
    ]);
  });
});
