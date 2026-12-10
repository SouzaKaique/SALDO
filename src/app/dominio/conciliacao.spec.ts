import {
  ausentesNoArquivo,
  conciliar,
  conferirTotal,
  creditosDaFaturaAnterior,
  dataDaCompra,
  Existente,
  separarParcela,
  sugerirRef,
} from './conciliacao';
import { SO_MINHA } from './divisao';
import { Compra, Lancamento } from './modelos';
import { LancamentoOfx } from './ofx-parser';

const REF = '2027-01';
const t = (
  fitId: string,
  valorCentavos: number,
  memo: string,
  data = '2026-12-10',
): LancamentoOfx => ({ fitId, valorCentavos, memo, data });

function existente(lancamento: Partial<Lancamento>, compra: Partial<Compra> = {}): Existente {
  return {
    lancamento: {
      id: 'l1',
      cartaoId: 'nu',
      faturaRef: REF,
      tipo: 'compra',
      numeroParcela: 1,
      valorCentavos: 1000,
      compraId: 'c1',
      ...lancamento,
    },
    compra: {
      id: 'c1',
      cartaoId: 'nu',
      descricao: 'Compra',
      valorTotalCentavos: 1000,
      dataCompra: '2026-12-09',
      categoriaId: 'outros',
      parcelas: 1,
      recorrente: false,
      divisao: SO_MINHA,
      ...compra,
    },
  };
}
const rodar = (ofx: LancamentoOfx[], existentes: Existente[] = []) =>
  conciliar({ ofx, ref: REF, existentes });

describe('separarParcela', () => {
  it('separa o nome e não confunde hífens comuns', () => {
    expect(separarParcela('Loja * X - Parcela 2/10')).toEqual({
      base: 'Loja * X',
      parcela: { numero: 2, total: 10 },
    });
    expect(separarParcela('Uber - NuPay')).toEqual({ base: 'Uber - NuPay' });
    expect(separarParcela('Parcela 5/3').parcela).toBeUndefined();
  });
});

describe('conciliar', () => {
  it('tipos e sinais: compra positiva, estorno negativo', () => {
    const itens = rodar([
      t('a', -3250, 'Padaria'),
      t('b', 1000, 'Estorno de compra (Loja)'),
      t('c', 9000, 'Estorno de pagamento (Reembolso Pix de Fulano)'),
    ]);
    expect(itens.map((i) => [i.tipo, i.valorCentavos])).toEqual([
      ['compra', 3250],
      ['estorno', -1000],
      ['estorno', -9000],
    ]);
  });

  it('caso 12: pagamento vai para a fatura anterior e fica fora da soma', () => {
    const itens = rodar([t('a', -3250, 'Padaria'), t('p', 200000, 'Pagamento recebido')]);
    expect(itens[1]).toMatchObject({ tipo: 'pagamento', destino: '2026-12' });
    expect(conferirTotal(itens, REF, -3250)).toEqual({
      soma: 3250,
      totalBanco: 3250,
      diferenca: 0,
    });
  });

  it('FITID repetido não apaga ninguém e liga IOF e estorno à compra', () => {
    const itens = rodar([
      t('x', -400, 'IOF de compra internacional'),
      t('x', -11440, 'App Gringo'),
      t('y', 10900, 'Crédito de "LOJA"'),
      t('y', -20663, 'Loja - Parcela 1/3'),
    ]);
    expect(itens.every((i) => i.situacao === 'novo')).toBe(true);
    expect(itens.map((i) => i.mae)).toEqual([{ indice: 1 }, undefined, { indice: 3 }, undefined]);
  });

  it('caso 9: o que já foi importado é reconhecido, mesmo renomeado', () => {
    const salvo = existente(
      { fitId: 'a', memo: 'Pg *Loja', valorCentavos: 1000 },
      { descricao: 'Presente', memo: 'Pg *Loja' },
    );
    expect(rodar([t('a', -1000, 'Pg *Loja')], [salvo])[0].situacao).toBe('importado');
    expect(rodar([t('a', -1200, 'Pg *Loja')], [salvo])[0].situacao).toBe('valor-mudou');
    expect(rodar([t('a', -1000, 'IOF de compra internacional')], [salvo])[0].situacao).toBe('novo');
  });

  it('caso 10: parcela 2/3 confirma a prevista, com centavos de diferença', () => {
    const prevista = existente(
      { numeroParcela: 2, valorCentavos: 3333 },
      { parcelas: 3, memo: 'Loja', descricao: 'Tênis' },
    );
    const [item] = rodar([t('novo-id', -3334, 'Loja - Parcela 2/3')], [prevista]);
    expect(item).toMatchObject({ situacao: 'prevista', existente: prevista });
    expect(rodar([t('z', -3334, 'Outra - Parcela 2/3')], [prevista])[0].situacao).toBe('novo');
  });

  it('caso 10: também vincula à compra parcelada digitada à mão, como palpite', () => {
    const manual = existente(
      { numeroParcela: 2, valorCentavos: 3333 },
      { parcelas: 3, descricao: 'Tênis' },
    );
    expect(rodar([t('a', -3333, 'Loja - Parcela 2/3')], [manual])[0].situacao).toBe('manual');
  });

  it('compra à mão: mesmo valor e data próxima, uma para cada', () => {
    const a = existente({ id: 'l1' }, { dataCompra: '2026-12-09' });
    const b = existente({ id: 'l2', compraId: 'c2' }, { id: 'c2', dataCompra: '2026-12-06' });
    const itens = rodar(
      [t('x', -1000, 'Um', '2026-12-10'), t('y', -1000, 'Dois', '2026-12-07')],
      [a, b],
    );
    expect(itens.map((i) => i.existente?.lancamento.id)).toEqual(['l1', 'l2']);
    expect(rodar([t('x', -1000, 'Um', '2026-12-20')], [a])[0].situacao).toBe('novo');
    expect(rodar([t('x', -1001, 'Um')], [a])[0].situacao).toBe('novo');
  });

  it('dois lançamentos idênticos no arquivo são dois', () => {
    const itens = rodar([t('a', -9511, 'Pix no Crédito'), t('b', -9511, 'Pix no Crédito')]);
    expect(itens.map((i) => i.situacao)).toEqual(['novo', 'novo']);
  });

  it('estorno de uma compra já salva em outra fatura se liga a ela', () => {
    const salva = existente({ fitId: 'a', memo: 'Loja', faturaRef: '2026-11' }, { memo: 'Loja' });
    expect(rodar([t('a', 500, 'Crédito de "LOJA"')], [salva])[0].mae).toEqual({
      compra: salva.compra,
    });
  });
});

describe('créditos que abateram a fatura anterior', () => {
  const ofx = [
    t('a', -10000, 'Compra'),
    t('b', 900, 'Estorno A', '2026-12-01'),
    t('c', 90, 'Estorno B', '2026-12-02'),
    t('p', 50000, 'Pagamento recebido', '2026-12-08'),
    t('d', 1000, 'Estorno C', '2026-12-09'),
  ];

  it('explica a diferença com os créditos anteriores ao pagamento', () => {
    const itens = rodar(ofx);
    expect(conferirTotal(itens, REF, -9000).diferenca).toBe(990);
    expect(creditosDaFaturaAnterior(itens, REF, -9000)).toEqual([1, 2]);
  });

  it('sem pagamento no arquivo, procura um grupo único que feche', () => {
    const itens = rodar(ofx.filter((l) => l.fitId !== 'p'));
    expect(creditosDaFaturaAnterior(itens, REF, -9010)).toEqual([3]);
    expect(creditosDaFaturaAnterior(itens, REF, -9011)).toEqual([]);
    expect(creditosDaFaturaAnterior(itens, REF, -8010)).toEqual([]);
  });
});

describe('ausentesNoArquivo', () => {
  it('fatura aberta só estranha o que veio do banco', () => {
    const doBanco = existente({ id: 'l1', fitId: 'a', memo: 'Sumiu' });
    const aMao = existente({ id: 'l2' });
    const itens = rodar([t('z', -5, 'Outra')], [doBanco, aMao]);
    const ids = (fechada: boolean) =>
      ausentesNoArquivo(itens, [doBanco, aMao], REF, fechada).map((e) => e.lancamento.id);
    expect(ids(false)).toEqual(['l1']);
    expect(ids(true)).toEqual(['l1', 'l2']);
  });
});

describe('datas', () => {
  const cartao = { diaFechamento: 1, diaVencimento: 8 };
  const extrato = { lancamentos: [t('a', -1, 'X', '2026-12-31')], fim: '2027-01-01' };

  it('sugere a fatura pelo nome do arquivo, pelo período ou pela última compra', () => {
    expect(sugerirRef(extrato, 'Nubank_2027-02-08 (1).ofx', cartao, [])).toBe('2027-02');
    expect(sugerirRef(extrato, 'fatura.ofx', cartao, [])).toBe('2027-01');
    expect(sugerirRef({ lancamentos: extrato.lancamentos }, 'x', cartao, [])).toBe('2027-01');
  });

  it('recupera a data da compra pelo FITID só quando faz sentido', () => {
    const segundos = (iso: string) => (Date.parse(iso) / 1000).toString(16);
    const parcela = { numero: 3, total: 4 };
    const inicio = '2026-12-01';
    const id = (iso: string) => `${segundos(iso)}-0000-0000-0000-000000000000`;
    expect(dataDaCompra(t(id('2026-10-06T23:59:00Z'), -1, 'X', inicio), parcela)).toBe(
      '2026-10-06',
    );
    expect(dataDaCompra(t(id('2025-01-01T00:00:00Z'), -1, 'X', inicio), parcela)).toBe(inicio);
    expect(dataDaCompra(t('abc', -1, 'X', inicio), parcela)).toBe(inicio);
    expect(dataDaCompra(t(id('2026-11-30T12:00:00Z'), -1, 'X', inicio))).toBe(inicio);
  });
});
