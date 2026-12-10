import { conciliar } from './conciliacao';
import { DefinicaoDivisao, Regra } from './modelos';
import { LancamentoOfx } from './ofx-parser';
import { Ajuste, ContextoPrevia, montarPrevia, problemaNaPrevia } from './previa';
import { regraPara } from './regras';

const regras: Regra[] = [
  { id: 'r1', textoContem: 'uber', categoriaId: 'transporte' },
  { id: 'r2', textoContem: 'Uber Eats', categoriaId: 'alimentacao', novaDescricao: 'Lanche' },
  { id: 'r3', textoContem: 'açaí', categoriaId: 'apagada' },
  { id: 'r4', textoContem: ' ' },
];
const paraAna: DefinicaoDivisao = { modo: 'anulada', participantes: [{ pessoaId: 'ana' }] };
const t = (fitId: string, valorCentavos: number, memo: string): LancamentoOfx => ({
  fitId,
  valorCentavos,
  memo,
  data: '2026-12-10',
});

function previa(ofx: LancamentoOfx[], ajustes: [number, Ajuste][] = [], extra = {}) {
  const contexto: ContextoPrevia = {
    ajustes: new Map(ajustes),
    regras,
    categoriasAnteriores: new Map([['loja', 'compras']]),
    categorias: new Set(['transporte', 'alimentacao', 'compras', 'outros']),
    ...extra,
  };
  return montarPrevia(conciliar({ ofx, ref: '2027-01', existentes: [] }), contexto);
}

describe('regraPara', () => {
  it('ignora acento e maiúscula, e a mais específica ganha', () => {
    expect(regraPara('UBER - NuPay', regras)?.id).toBe('r1');
    expect(regraPara('Ifd*Uber eats SP', regras)?.id).toBe('r2');
    expect(regraPara('The Best Acai', regras)?.id).toBe('r3');
    expect(regraPara('Padaria', regras)).toBeUndefined();
  });
});

describe('montarPrevia', () => {
  it('usa regra, depois histórico, e ignora categoria que não existe mais', () => {
    const itens = previa([
      t('a', -1, 'Uber Eats'),
      t('b', -1, 'LOJA - Parcela 1/2'),
      t('c', -1, 'Açaí da praça'),
    ]);
    expect(itens.map((i) => [i.descricao, i.categoriaId])).toEqual([
      ['Lanche', 'alimentacao'],
      ['LOJA', 'compras'],
      ['Açaí da praça', 'outros'],
    ]);
  });

  it('o ajuste da pessoa vence a regra', () => {
    const [item] = previa([t('a', -1, 'Uber')], [[0, { categoriaId: 'compras', descricao: ' ' }]]);
    expect(item).toMatchObject({ categoriaId: 'compras', descricao: 'Uber' });
  });

  it('IOF e estorno seguem a compra, inclusive quando ela é anulada', () => {
    const ofx = [
      t('x', -400, 'IOF de compra internacional'),
      t('x', -9000, 'App'),
      t('x', 500, 'Crédito'),
    ];
    const itens = previa(ofx, [[1, { divisao: paraAna, categoriaId: 'compras' }]]);
    expect(itens[0]).toMatchObject({
      descricao: 'IOF de App',
      divisao: paraAna,
      categoriaId: 'compras',
    });
    expect(itens[2]).toMatchObject({ descricao: 'Estorno App', divisao: paraAna });
  });

  it('se a compra ficar de fora, o estorno vira avulso', () => {
    const itens = previa([t('x', -9000, 'App'), t('x', 500, 'Crédito')], [[0, { incluir: false }]]);
    expect(itens[1]).toMatchObject({ segueCompra: false, mae: undefined });
  });

  it('parcela 3/4 divide o que falta pagar: a 3 e a 4', () => {
    expect(previa([t('a', -7151, 'X - Parcela 3/4')])[0].totalDividido).toBe(14302);
  });

  it('aponta divisão que não fecha', () => {
    const divisao: DefinicaoDivisao = { modo: 'anulada', participantes: [] };
    expect(problemaNaPrevia(previa([t('a', -1, 'X')], [[0, { divisao }]]))?.indice).toBe(0);
    expect(problemaNaPrevia(previa([t('a', -1, 'X')]))).toBeUndefined();
  });
});
