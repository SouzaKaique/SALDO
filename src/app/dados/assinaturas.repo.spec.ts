import { conciliar } from '../dominio/conciliacao';
import { DefinicaoDivisao, EU } from '../dominio/modelos';
import { LancamentoOfx } from '../dominio/ofx-parser';
import { montarPrevia } from '../dominio/previa';
import {
  criarAssinatura,
  dividirAssinatura,
  editarAssinatura,
  encerrarAssinatura,
  excluirAssinatura,
  lancarAssinaturas,
  reativarAssinatura,
} from './assinaturas.repo';
import { exportarDados } from './backup.repo';
import { db } from './banco';
import { excluirCompra, itensDaFatura, salvarCompra } from './compras.repo';
import { existentesPara, importarOfx } from './importacao.repo';

const HOJE = '2026-12-10';
const so = (pessoaId: string): DefinicaoDivisao => ({
  modo: 'anulada',
  participantes: [{ pessoaId }],
});
const t = (fitId: string, valorCentavos: number, memo: string, data: string): LancamentoOfx => ({
  fitId,
  valorCentavos,
  memo,
  data,
});

async function comprar(id: string, dataCompra = '2026-12-05', descricao = 'Streaming') {
  await salvarCompra(
    {
      cartaoId: 'nubank',
      descricao,
      valorTotalCentavos: 4000,
      dataCompra,
      categoriaId: 'assinaturas',
      parcelas: 1,
      recorrente: false,
      divisao: { modo: 'minha', participantes: [] },
    },
    id,
  );
}
async function importar(ofx: LancamentoOfx[], ref: string) {
  const existentes = await existentesPara(
    'nubank',
    ref,
    ofx.map((l) => l.fitId),
  );
  const itens = montarPrevia(conciliar({ ofx, ref, existentes }), {
    ajustes: new Map(),
    regras: [],
    categoriasAnteriores: new Map(),
    categorias: new Set(),
  });
  const desfazer = await importarOfx({ cartaoId: 'nubank', ref, nomeArquivo: 'x.ofx', itens });
  return { itens, desfazer };
}
const valores = async (ref: string) =>
  (await itensDaFatura(ref)).map((i) => i.lancamento.valorCentavos);
const unica = async () => (await db.assinaturas.toArray())[0];
async function foto() {
  const { dados } = await exportarDados();
  return [dados.compras, dados.lancamentos, dados.divisoes, dados.assinaturas].map((linhas) =>
    linhas.map((l) => JSON.stringify(l, Object.keys(l).sort())).sort(),
  );
}

describe('assinaturas', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await db.pessoas.add({ id: 'ana', nome: 'Ana', cor: '#5B8CFF' });
  });

  it('lança quando a fatura abre, uma vez só, mesmo após meses sem abrir o app', async () => {
    await comprar('c1');
    await criarAssinatura('c1', HOJE);
    expect(await valores('2027-02')).toEqual([]);
    await lancarAssinaturas('2027-01-01'); // dia em que abre a de fevereiro
    await lancarAssinaturas('2027-01-01');
    expect(await valores('2027-02')).toEqual([4000]);
    expect((await itensDaFatura('2027-02'))[0].data).toBe('2027-01-05');
    await lancarAssinaturas('2027-04-10');
    expect([await valores('2027-03'), await valores('2027-05')]).toEqual([[4000], [4000]]);
  });

  it('excluir um mês não faz ele voltar', async () => {
    await comprar('c1');
    await criarAssinatura('c1', HOJE);
    await lancarAssinaturas('2027-01-02');
    const [item] = await itensDaFatura('2027-02');
    await excluirCompra(item.compra!.id);
    await lancarAssinaturas('2027-01-20');
    expect(await valores('2027-02')).toEqual([]);
    await lancarAssinaturas('2027-02-02');
    expect(await valores('2027-03')).toEqual([4000]);
  });

  it('a partir de uma compra antiga, liga as que já existem e completa as que faltam', async () => {
    await comprar('c1', '2026-10-05');
    await comprar('c3', '2026-12-06');
    const antes = await foto();
    const desfazer = await criarAssinatura('c1', HOJE);
    expect(await valores('2026-12')).toEqual([4000]); // a de novembro faltava
    expect(await valores('2027-01')).toEqual([4000]); // a de dezembro já existia
    expect((await db.compras.get('c3'))?.assinaturaId).toBe((await unica()).id);
    await desfazer();
    expect(await foto()).toEqual(antes);
  });

  it('o OFX confirma a prevista com o preço novo, e o próximo mês já usa ele', async () => {
    await importar([t('a', -11440, 'App Gringo', '2026-12-10')], '2027-01');
    const [{ compra }] = await itensDaFatura('2027-01');
    await criarAssinatura(compra!.id, HOJE);
    await lancarAssinaturas('2027-01-05');
    const antes = await foto();
    const { itens, desfazer } = await importar(
      [t('b', -12100, 'App Gringo', '2027-01-10')],
      '2027-02',
    );
    expect(itens[0].situacao).toBe('prevista');
    expect(await valores('2027-02')).toEqual([12100]);
    await desfazer();
    expect(await foto()).toEqual(antes);
    await importar([t('b', -12100, 'App Gringo', '2027-01-10')], '2027-02');
    await lancarAssinaturas('2027-02-05');
    expect(await valores('2027-03')).toEqual([12100]);
  });

  it('digitada à mão, é reconhecida pelo nome parecido mesmo com preço diferente', async () => {
    await comprar('c1', '2026-12-05', 'Netflix');
    await criarAssinatura('c1', HOJE);
    const { itens } = await importar([t('a', -4490, 'NETFLIX.COM', '2026-12-06')], '2027-01');
    expect(itens[0].situacao).toBe('manual');
    expect(await valores('2027-01')).toEqual([4490]);
    expect(await unica()).toMatchObject({ memo: 'NETFLIX.COM', valorCentavos: 4490 });
  });

  it('outra compra na mesma loja não é confundida com a assinatura', async () => {
    await importar([t('a', -1990, 'Amazon', '2026-12-10')], '2027-01');
    const [{ compra }] = await itensDaFatura('2027-01');
    await criarAssinatura(compra!.id, HOJE);
    await lancarAssinaturas('2027-01-02');
    const { itens } = await importar([t('b', -8990, 'Amazon', '2027-01-15')], '2027-02');
    expect(itens[0].situacao).toBe('novo');
  });

  it('editar vale para a cobrança que ainda vai acontecer', async () => {
    await comprar('c1', '2026-11-20');
    await criarAssinatura('c1', HOJE); // prevista para 20/12
    await editarAssinatura({ ...(await unica()), valorCentavos: 5000, dia: 25 }, HOJE);
    expect(await valores('2026-12')).toEqual([4000]);
    const [janeiro] = await itensDaFatura('2027-01');
    expect([janeiro.lancamento.valorCentavos, janeiro.data]).toEqual([5000, '2026-12-25']);
  });

  it('encerrar tira a cobrança por vir; reativar recomeça na fatura aberta', async () => {
    await comprar('c1', '2026-11-20');
    await criarAssinatura('c1', HOJE);
    const antes = await foto();
    const desfazer = await encerrarAssinatura((await unica()).id, HOJE);
    expect([await valores('2026-12'), await valores('2027-01')]).toEqual([[4000], []]);
    await lancarAssinaturas('2027-03-10');
    expect(await valores('2027-03')).toEqual([]);
    await reativarAssinatura((await unica()).id, '2027-03-10');
    expect([await valores('2027-03'), await valores('2027-04')]).toEqual([[], [4000]]);
    await excluirCompra((await itensDaFatura('2027-04'))[0].compra!.id);
    await desfazer();
    expect(await foto()).toEqual(antes);
  });

  it('dividir daqui para a frente não muda os meses anteriores', async () => {
    await comprar('c1', '2026-11-05');
    await criarAssinatura('c1', HOJE);
    const antes = await foto();
    const [janeiro] = await itensDaFatura('2027-01');
    const desfazer = await dividirAssinatura(janeiro.compra!.id, so('ana'));
    await lancarAssinaturas('2027-01-02');
    const minhas = await Promise.all(
      ['2026-12', '2027-01', '2027-02'].map(
        async (ref) => (await itensDaFatura(ref))[0].minhaParte,
      ),
    );
    expect(minhas).toEqual([4000, 0, 0]);
    await excluirCompra((await itensDaFatura('2027-02'))[0].compra!.id);
    await desfazer();
    await db.assinaturas.update((await unica()).id, { lancadaAte: '2027-01' });
    expect(await foto()).toEqual(antes);
  });

  it('excluir a assinatura mantém as compras', async () => {
    await comprar('c1');
    await criarAssinatura('c1', HOJE);
    await excluirAssinatura((await unica()).id);
    expect(await db.compras.get('c1')).toMatchObject({ recorrente: false });
    expect((await db.compras.get('c1'))?.assinaturaId).toBeUndefined();
  });
});

describe('editar pelo formulário', () => {
  it('não perde o nome do banco nem a assinatura', async () => {
    await db.delete();
    await db.open();
    await importar([t('a', -3000, 'Pg *Loja - Parcela 1/2', '2026-12-10')], '2027-01');
    const [{ compra }] = await itensDaFatura('2027-01');
    // O formulário manda só os campos que conhece.
    const { id, memo, ...dados } = compra!;
    expect(memo).toBe('Pg *Loja');
    await salvarCompra({ ...dados, descricao: 'Tênis', divisao: so(EU) }, id);
    expect((await db.compras.get(id))?.memo).toBe('Pg *Loja');
    const { itens } = await importar(
      [t('b', -3000, 'Pg *Loja - Parcela 2/2', '2027-01-01')],
      '2027-02',
    );
    expect(itens[0].situacao).toBe('prevista');
  });
});
