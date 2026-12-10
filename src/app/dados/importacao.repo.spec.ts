import Dexie from 'dexie';
import { lerBackup, TABELAS } from '../dominio/backup';
import { conciliar, creditosDaFaturaAnterior } from '../dominio/conciliacao';
import { somar } from '../dominio/dinheiro';
import { DefinicaoDivisao, EU } from '../dominio/modelos';
import { LancamentoOfx } from '../dominio/ofx-parser';
import { Ajuste, montarPrevia } from '../dominio/previa';
import { exportarDados, restaurarDados } from './backup.repo';
import { db } from './banco';
import { dividirCompra, itensDaFatura, salvarCompra } from './compras.repo';
import {
  categoriasPorMemo,
  desfazerImportacao,
  existentesPara,
  importarOfx,
  ultimaImportacao,
} from './importacao.repo';

const t = (
  fitId: string,
  valorCentavos: number,
  memo: string,
  data = '2026-12-10',
): LancamentoOfx => ({ fitId, valorCentavos, memo, data });

const paraAna: DefinicaoDivisao = { modo: 'anulada', participantes: [{ pessoaId: 'ana' }] };
const meio: DefinicaoDivisao = {
  modo: 'igual',
  participantes: [{ pessoaId: EU }, { pessoaId: 'ana' }],
};

/** O caminho inteiro: conciliar, montar a prévia e gravar. */
async function importar(ofx: LancamentoOfx[], ref = '2027-01', ajustes: [number, Ajuste][] = []) {
  const existentes = await existentesPara(
    'nubank',
    ref,
    ofx.map((l) => l.fitId),
  );
  const conciliados = conciliar({ ofx, ref, existentes });
  const itens = montarPrevia(conciliados, {
    ajustes: new Map(ajustes),
    regras: [],
    categoriasAnteriores: await categoriasPorMemo(conciliados.map((i) => i.base)),
    categorias: new Set(['compras', 'outros']),
  });
  const desfazer = await importarOfx({
    cartaoId: 'nubank',
    ref,
    nomeArquivo: 'teste.ofx',
    totalBanco: 5000,
    itens,
  });
  return { itens, desfazer };
}

const total = async (ref: string) =>
  somar((await itensDaFatura(ref)).map((i) => i.lancamento.valorCentavos));

/** Tudo que importa comparar antes e depois de desfazer. */
async function foto() {
  const { dados } = await exportarDados();
  const ordenar = (linhas: Record<string, unknown>[]) =>
    linhas.map((l) => JSON.stringify(l)).sort();
  return [dados.compras, dados.lancamentos, dados.divisoes].map(ordenar);
}

describe('importação no banco', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await db.pessoas.add({ id: 'ana', nome: 'Ana', cor: '#5B8CFF' });
  });

  it('cria compras, parcelas que faltam, estornos e marca o pagamento', async () => {
    await importar([
      t('a', -1000, 'Padaria'),
      t('b', -7151, 'Loja - Parcela 3/4'),
      t('b', 1151, 'Crédito de "LOJA"'),
      t('p', 90000, 'Pagamento recebido', '2026-12-08'),
    ]);
    expect(await total('2027-01')).toBe(1000 + 7151 - 1151);
    expect(await total('2027-02')).toBe(7151);
    expect(await total('2027-03')).toBe(0);
    expect((await db.faturas.get(['nubank', '2026-12']))?.pagaEm).toBe('2026-12-08');
    expect((await db.faturas.get(['nubank', '2027-01']))?.totalOficialCentavos).toBe(5000);
    const [fevereiro] = await itensDaFatura('2027-02');
    expect(fevereiro.lancamento).toMatchObject({ numeroParcela: 4, compraId: expect.any(String) });
    expect(fevereiro.lancamento.fitId).toBeUndefined();
  });

  it('caso 9: importar duas vezes não duplica nada', async () => {
    const ofx = [
      t('x', -400, 'IOF de compra internacional'),
      t('x', -11440, 'App'),
      t('y', -2000, 'Loja - Parcela 1/2'),
      t('p', 90000, 'Pagamento recebido'),
    ];
    await importar(ofx);
    const antes = await foto();
    const { itens } = await importar([...ofx, t('z', -500, 'Nova')]);
    expect(itens.map((i) => i.situacao)).toEqual([...Array(4).fill('importado'), 'novo']);
    expect(await total('2027-01')).toBe(400 + 11440 + 2000 + 500);
    expect((await foto())[0]).toHaveLength(antes[0].length + 1);
  });

  it('caso 10: a parcela seguinte confirma a prevista, ajusta centavos e mantém a divisão', async () => {
    await importar([t('a', -3334, 'Loja - Parcela 1/3')], '2027-01', [[0, { divisao: meio }]]);
    // O mesmo FITID pode voltar na parcela 2; a descrição diferente evita a confusão.
    const { itens } = await importar([t('a', -3333, 'Loja - Parcela 2/3')], '2027-02');
    expect(itens[0].situacao).toBe('prevista');
    expect(await db.compras.count()).toBe(1);
    expect(await total('2027-02')).toBe(3333);
    expect((await itensDaFatura('2027-02'))[0].minhaParte).toBe(1667);
    expect((await db.compras.toArray())[0].valorTotalCentavos).toBe(3334 + 3333 + 3334);
  });

  it('junta com a compra digitada à mão, sem perder a divisão nem o nome', async () => {
    await salvarCompra(
      {
        cartaoId: 'nubank',
        descricao: 'Presente da mãe',
        valorTotalCentavos: 5000,
        dataCompra: '2026-12-09',
        categoriaId: 'compras',
        parcelas: 1,
        recorrente: false,
        divisao: meio,
      },
      'c1',
    );
    const antes = await foto();
    const { desfazer } = await importar([t('a', -5000, 'Pg *Loja')]);
    const [item] = await itensDaFatura('2027-01');
    expect(item).toMatchObject({ descricao: 'Presente da mãe', minhaParte: 2500 });
    expect(item.lancamento).toMatchObject({ fitId: 'a', memo: 'Pg *Loja' });
    await desfazer();
    expect(await foto()).toEqual(antes);
  });

  it('estorno segue a compra dividida no mesmo arquivo', async () => {
    const ofx = [t('a', 1000, 'Crédito'), t('a', -5000, 'Loja')];
    await importar(ofx, '2027-01', [[1, { divisao: paraAna }]]);
    const itens = await itensDaFatura('2027-01');
    expect(itens.every((i) => i.minhaParte === 0)).toBe(true);
    const [compra] = await db.compras.toArray();
    await dividirCompra(compra.id, meio);
    expect(somar((await itensDaFatura('2027-01')).map((i) => i.minhaParte))).toBe(2000);
  });

  it('créditos enviados para a fatura anterior são reconhecidos lá na próxima vez', async () => {
    const ofx = [t('a', -5000, 'Loja'), t('b', 900, 'Estorno de compra', '2026-12-02')];
    const [indice] = creditosDaFaturaAnterior(
      conciliar({ ofx, ref: '2027-01', existentes: [] }),
      '2027-01',
      -5000,
    );
    await importar(ofx, '2027-01', [[indice, { destino: '2026-12' }]]);
    expect(await total('2027-01')).toBe(5000);
    expect(await total('2026-12')).toBe(-900);
    const { itens } = await importar(ofx);
    expect(itens[1]).toMatchObject({ situacao: 'importado', destino: '2026-12' });
  });

  it('renomear e dividir depois de importar não atrapalha a próxima importação', async () => {
    const ofx = [t('a', -5000, 'Pg *Loja')];
    await importar(ofx);
    const [compra] = await db.compras.toArray();
    await salvarCompra(
      { ...compra, descricao: 'Meu nome', dataCompra: '2026-11-03', divisao: meio },
      compra.id,
    );
    const { itens } = await importar(ofx);
    expect(itens[0]).toMatchObject({ situacao: 'importado', descricao: 'Meu nome' });
    // Mudar a data não tira da fatura em que o banco colocou.
    expect(await total('2027-01')).toBe(5000);
  });

  it('desfaz a última importação, mas só ela', async () => {
    await importar([t('a', -1000, 'Um - Parcela 1/2')]);
    const antes = await foto();
    const primeira = (await ultimaImportacao())!;
    await importar([t('b', -2000, 'Dois'), t('p', 1, 'Pagamento recebido')], '2027-02');
    const segunda = (await ultimaImportacao())!;
    await expect(desfazerImportacao(primeira.id)).rejects.toThrow('última');
    await desfazerImportacao(segunda.id);
    expect(await foto()).toEqual(antes);
    expect((await db.faturas.get(['nubank', '2027-01']))?.pagaEm).toBeUndefined();
    expect(await db.importacoes.count()).toBe(1);
  });

  it('lembra a última categoria de cada descrição', async () => {
    await importar([t('a', -1, 'Loja')], '2027-01', [[0, { categoriaId: 'compras' }]]);
    const { itens } = await importar([t('b', -2, 'Loja')]);
    expect(itens[0].categoriaId).toBe('compras');
  });

  it('backup leva regras e importações, e o da versão 1 continua abrindo', async () => {
    await importar([t('a', -1000, 'Um')]);
    await restaurarDados(lerBackup(JSON.stringify(await exportarDados())));
    expect(await db.importacoes.count()).toBe(1);

    const antigo = await exportarDados();
    antigo.versao = 1;
    const dados: Partial<typeof antigo.dados> = antigo.dados;
    delete dados.regras;
    delete dados.importacoes;
    await restaurarDados(lerBackup(JSON.stringify(antigo)));
    expect(await db.importacoes.count()).toBe(0);
    expect(await db.regras.count()).toBeGreaterThan(10);
    expect(TABELAS).toContain('regras');
  });

  it('quem já usava a versão 1 do banco mantém os dados e ganha as regras', async () => {
    await db.delete();
    const antigo = new Dexie('saldo');
    antigo.version(1).stores({
      cartoes: 'id',
      pessoas: 'id',
      categorias: 'id',
      compras: 'id, cartaoId, categoriaId, dataCompra, descricao',
      lancamentos: 'id, compraId, fitId, faturaRef, categoriaId, [cartaoId+faturaRef]',
      divisoes: 'id, lancamentoId, pessoaId, faturaRef',
      recebimentos: 'id, pessoaId, data',
      rendas: 'id',
      gastosFixos: 'id, categoriaId',
      faturas: '[cartaoId+ref], cartaoId, ref',
      config: 'id',
    });
    await antigo.open();
    await antigo.table('pessoas').add({ id: 'bia', nome: 'Bia', cor: '#B07CFF' });
    antigo.close();
    await db.open();
    expect((await db.pessoas.get('bia'))?.nome).toBe('Bia');
    expect(await db.regras.count()).toBeGreaterThan(10);
  });
});
