import { contem, interpretarBusca, umaPorCompra } from './busca';
import { Lancamento } from './modelos';

describe('interpretarBusca', () => {
  it('entende valores escritos de vários jeitos', () => {
    const centavos = (texto: string) => interpretarBusca(texto)?.centavos;
    expect(centavos('32,50')).toBe(3250);
    expect(centavos('32.5')).toBe(3250);
    expect(centavos('R$ 1.372,76')).toBe(137276);
    expect(centavos('1.372')).toBe(137200);
    expect(centavos('100')).toBe(10000);
    expect(centavos('99 pop')).toBeUndefined();
  });

  it('texto precisa de duas letras', () => {
    expect(interpretarBusca(' a ')).toBeNull();
    expect(interpretarBusca('')).toBeNull();
    expect(interpretarBusca(' Açaí ')).toEqual({ termo: 'acai' });
    expect(interpretarBusca('5')).toEqual({ termo: '5', centavos: 500 });
  });

  it('procura sem acento e aceita campo vazio', () => {
    expect(contem('acai', undefined, 'Casa do Açaí')).toBe(true);
    expect(contem('acai', 'Padaria')).toBe(false);
  });
});

describe('umaPorCompra', () => {
  const l = (id: string, faturaRef: string, compraId?: string): Lancamento => ({
    id,
    faturaRef,
    compraId,
    cartaoId: 'nu',
    tipo: compraId ? 'compra' : 'estorno',
    numeroParcela: 1,
    valorCentavos: 1,
  });
  const ids = (lista: Lancamento[]) => umaPorCompra(lista, '2027-01').map((x) => x.id);

  it('prefere a parcela atual, depois a última que passou, depois a próxima', () => {
    expect(ids([l('a', '2026-12', 'c'), l('b', '2027-01', 'c'), l('d', '2027-02', 'c')])).toEqual([
      'b',
    ]);
    expect(ids([l('a', '2026-11', 'c'), l('b', '2026-12', 'c')])).toEqual(['b']);
    expect(ids([l('a', '2027-03', 'c'), l('b', '2027-02', 'c')])).toEqual(['b']);
    expect(ids([l('a', '2027-01'), l('b', '2027-01')])).toEqual(['a', 'b']);
  });
});
