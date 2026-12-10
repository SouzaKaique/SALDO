import { dataDaCobranca, divisoesFuturas, nomesParecidos, refsParaLancar } from './assinaturas';
import { Assinatura, EU } from './modelos';
import { preverMeses } from './previsao';

const base: Assinatura = {
  id: 'a1',
  cartaoId: 'nu',
  descricao: 'Streaming',
  valorCentavos: 4001,
  categoriaId: 'assinaturas',
  divisao: { modo: 'igual', participantes: [{ pessoaId: EU }, { pessoaId: 'ana' }] },
  dia: 10,
  lancadaAte: '2027-01',
};

describe('dataDaCobranca', () => {
  it('cai dentro do período da fatura', () => {
    expect(dataDaCobranca('2027-01-01', 10)).toBe('2026-12-10');
    expect(dataDaCobranca('2027-01-25', 10)).toBe('2027-01-10');
    expect(dataDaCobranca('2027-01-25', 28)).toBe('2026-12-28');
    expect(dataDaCobranca('2027-03-01', 31)).toBe('2027-02-28');
    expect(dataDaCobranca('2027-01-01', 1)).toBe('2026-12-01');
  });
});

describe('refsParaLancar', () => {
  it('recupera os meses em que o app ficou fechado e para no fim', () => {
    expect(refsParaLancar(base, '2027-01')).toEqual([]);
    expect(refsParaLancar(base, '2027-04')).toEqual(['2027-02', '2027-03', '2027-04']);
    expect(refsParaLancar({ ...base, fim: '2027-02' }, '2027-04')).toEqual(['2027-02']);
    expect(refsParaLancar({ ...base, fim: '2027-01' }, '2027-04')).toEqual([]);
  });
});

describe('previsão com assinaturas', () => {
  it('conta todo mês, dividida, sem esticar a lista', () => {
    const mensais = divisoesFuturas([base], '2027-02', '2028-01');
    const meses = preverMeses({
      inicio: '2027-02',
      divisoes: [],
      mensais,
      rendas: [{ id: 's', descricao: 'S', valorCentavos: 10000, recorrente: true }],
      gastosFixos: 0,
    });
    expect(meses).toHaveLength(6);
    expect(meses[5]).toEqual({
      ref: '2027-07',
      minhaParte: 2001,
      terceiros: 2000,
      saldo: 7999,
    });
  });
});

describe('nomesParecidos', () => {
  it('um contém o outro', () => {
    expect(nomesParecidos('Netflix', 'NETFLIX.COM')).toBe(true);
    expect(nomesParecidos('Netflix', 'Spotify')).toBe(false);
    expect(nomesParecidos('tv', 'TV a cabo')).toBe(false);
  });
});
