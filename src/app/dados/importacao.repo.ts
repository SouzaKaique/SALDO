import { montarLancamentos, Vaga } from '../dominio/compras';
import { Existente } from '../dominio/conciliacao';
import { somarMeses } from '../dominio/datas';
import { ratear } from '../dominio/divisao';
import { Cartao, Compra, Fatura, Importacao, Lancamento, Ref } from '../dominio/modelos';
import { ItemPrevia, naMesmaProporcao, temTrabalho } from '../dominio/previa';
import { normalizar } from '../dominio/texto';
import { db } from './banco';
import {
  acertarCompra,
  Desfazer,
  exigirCartao,
  partesDe,
  recalcularEstornos,
  trocarDivisoes,
} from './compras.repo';
import { garantirFatura } from './faturas.repo';
import { novoId } from './ids';

const TABELAS = [
  db.compras,
  db.lancamentos,
  db.divisoes,
  db.faturas,
  db.cartoes,
  db.importacoes,
  db.assinaturas,
];

// ------------------------------------------------------------ leitura

/** O que pode corresponder aos itens do arquivo: fatura dele, vizinhas e mesmos códigos. */
export async function existentesPara(
  cartaoId: string,
  ref: Ref,
  fitIds: string[],
): Promise<Existente[]> {
  const [proximos, mesmoCodigo] = await Promise.all([
    db.lancamentos
      .where('[cartaoId+faturaRef]')
      .between([cartaoId, somarMeses(ref, -1)], [cartaoId, somarMeses(ref, 1)], true, true)
      .toArray(),
    db.lancamentos.where('fitId').anyOf(fitIds).toArray(),
  ]);
  const porId = new Map<string, Lancamento>();
  for (const l of [...proximos, ...mesmoCodigo]) if (l.cartaoId === cartaoId) porId.set(l.id, l);

  const lancamentos = [...porId.values()];
  const ids = [...new Set(lancamentos.flatMap((l) => l.compraId ?? []))];
  const compras = new Map((await db.compras.bulkGet(ids)).flatMap((c) => (c ? [[c.id, c]] : [])));
  return lancamentos.map((lancamento) => ({
    lancamento,
    compra: lancamento.compraId ? compras.get(lancamento.compraId) : undefined,
  }));
}

/** Última categoria usada para cada descrição do banco. A chave é o texto normalizado. */
export async function categoriasPorMemo(memos: string[]): Promise<Map<string, string>> {
  const compras = await db.compras.where('memo').anyOf(memos).sortBy('dataCompra');
  return new Map(compras.map((compra) => [normalizar(compra.memo!), compra.categoriaId]));
}

export function ultimaImportacao(): Promise<Importacao | undefined> {
  return db.importacoes.orderBy('feitaEm').last();
}

// ------------------------------------------------------------ importar

export interface PedidoImportacao {
  cartaoId: string;
  ref: Ref;
  nomeArquivo: string;
  /** Total informado pelo banco; vai para "Conferir com o banco". */
  totalBanco?: number;
  itens: readonly ItemPrevia[];
}

/** Grava tudo ou nada: se um item falhar, a transação volta ao que era. */
export async function importarOfx(pedido: PedidoImportacao): Promise<Desfazer> {
  const id = novoId();
  await db.transaction('rw', TABELAS, async () => {
    const cartao = await exigirCartao(pedido.cartaoId);
    const itens = pedido.itens.filter(temTrabalho);
    const alterados = await fotografarAlterados(itens);

    /** Posição no arquivo → compra criada, para ligar os estornos a ela. */
    const comprasCriadas = new Map<number, string>();
    const lancamentosCriados: string[] = [];
    const faturas: Fatura[] = [];

    for (const item of itens) {
      if (item.existente) await confirmarExistente(item, cartao);
      else if (item.tipo === 'compra') {
        comprasCriadas.set(item.indice, await criarCompra(item, cartao));
      }
    }
    for (const item of itens) {
      if (item.existente || item.tipo === 'compra') continue;
      const fatura = await garantirFatura(cartao, item.destino);
      if (item.tipo === 'estorno') {
        lancamentosCriados.push(await criarEstorno(item, cartao, comprasCriadas));
      } else {
        lancamentosCriados.push(await criarPagamento(item, cartao));
        faturas.push(fatura);
        if (!fatura.pagaEm) await db.faturas.put({ ...fatura, pagaEm: item.data });
      }
    }

    const fatura = await garantirFatura(cartao, pedido.ref);
    faturas.push(fatura);
    if (pedido.totalBanco !== undefined) {
      await db.faturas.put({ ...fatura, totalOficialCentavos: pedido.totalBanco });
    }

    // Só a última importação pode ser desfeita; as outras ficam como histórico.
    await db.importacoes.toCollection().modify((antiga) => {
      delete antiga.desfazer;
    });
    await db.importacoes.add({
      id,
      nomeArquivo: pedido.nomeArquivo,
      cartaoId: cartao.id,
      faturaRef: pedido.ref,
      feitaEm: new Date().toISOString(),
      qtdNovos: itens.length,
      qtdDuplicados: pedido.itens.filter((item) => item.situacao === 'importado').length,
      desfazer: {
        comprasCriadas: [...comprasCriadas.values()],
        lancamentosCriados,
        ...alterados,
        faturas,
      },
    });
  });
  return () => desfazerImportacao(id);
}

type Alterados = Pick<
  NonNullable<Importacao['desfazer']>,
  'compras' | 'lancamentos' | 'divisoes' | 'assinaturas'
>;

async function fotografarAlterados(itens: readonly ItemPrevia[]): Promise<Alterados> {
  const existentes = itens.flatMap((item) => item.existente ?? []);
  const idsCompra = [...new Set(existentes.flatMap((e) => e.lancamento.compraId ?? []))];
  const avulsos = existentes.filter((e) => !e.lancamento.compraId).map((e) => e.lancamento.id);
  const compras = (await db.compras.bulkGet(idsCompra)).filter((c) => c !== undefined);
  const lancamentos = [
    ...(await db.lancamentos.where('compraId').anyOf(idsCompra).toArray()),
    ...(await db.lancamentos.where('id').anyOf(avulsos).toArray()),
  ];
  const ids = lancamentos.map((l) => l.id);
  const divisoes = await db.divisoes.where('lancamentoId').anyOf(ids).toArray();
  const idsAssinatura = compras.flatMap((compra) => compra.assinaturaId ?? []);
  const assinaturas = (await db.assinaturas.bulkGet(idsAssinatura)).filter((a) => a !== undefined);
  return { compras, lancamentos, divisoes, assinaturas };
}

/** Já estava no app: passa a ter o código do banco e, se preciso, o valor e a fatura dele. */
async function confirmarExistente(item: ItemPrevia, cartao: Cartao): Promise<void> {
  const { lancamento, compra } = item.existente!;
  await garantirFatura(cartao, item.destino);
  const novo: Lancamento = {
    ...lancamento,
    fitId: item.ofx.fitId,
    memo: item.ofx.memo,
    valorCentavos: item.valorCentavos,
    faturaRef: item.destino,
  };
  await db.lancamentos.put(novo);

  // A divisão continua na mesma proporção de antes.
  const atuais = await db.divisoes.where('lancamentoId').equals(lancamento.id).toArray();
  const pesos = new Map(atuais.map((d) => [d.pessoaId, Math.abs(d.valorCentavos)]));
  await trocarDivisoes(novo, ratear(novo.valorCentavos, pesos));

  if (compra) {
    const mudanca: Partial<Compra> = compra.memo ? {} : { memo: item.base };
    if (compra.parcelas === 1) {
      mudanca.divisao = naMesmaProporcao(
        compra.divisao,
        compra.valorTotalCentavos,
        novo.valorCentavos,
      );
    }
    await db.compras.update(compra.id, mudanca);
    if (compra.assinaturaId) await atualizarAssinatura(compra.assinaturaId, item);
    await acertarCompra(compra.id);
  }
}

/** O próximo mês já sai com o preço e o nome que o banco acabou de informar. */
async function atualizarAssinatura(id: string, item: ItemPrevia): Promise<void> {
  const assinatura = await db.assinaturas.get(id);
  // Fatura antiga importada depois não pode trazer o preço velho de volta.
  if (!assinatura || item.destino < assinatura.lancadaAte) return;
  const { valorCentavos, divisao } = assinatura;
  await db.assinaturas.update(id, {
    memo: item.base,
    valorCentavos: item.valorCentavos,
    divisao: naMesmaProporcao(divisao, valorCentavos, item.valorCentavos),
  });
}

/** Cria a compra com esta parcela e as seguintes. As anteriores ficaram para trás. */
async function criarCompra(item: ItemPrevia, cartao: Cartao): Promise<string> {
  const { numero, total } = item.parcela ?? { numero: 1, total: 1 };
  const vagas = Array.from({ length: total - numero + 1 }, (_, i): Vaga => ({
    id: novoId(),
    numero: numero + i,
    ref: somarMeses(item.destino, i),
    valor: item.valorCentavos,
    // Só a desta fatura veio do banco; as próximas são previstas.
    ...(i === 0 ? { fitId: item.ofx.fitId, memo: item.ofx.memo } : {}),
  }));
  const compra: Compra = {
    id: novoId(),
    cartaoId: cartao.id,
    descricao: item.descricao,
    valorTotalCentavos: item.valorCentavos * vagas.length,
    dataCompra: item.data,
    categoriaId: item.categoriaId,
    parcelas: total,
    recorrente: false,
    divisao: item.divisao,
    memo: item.base,
  };
  const { lancamentos, divisoes } = montarLancamentos(compra, vagas);
  for (const vaga of vagas) await garantirFatura(cartao, vaga.ref);
  await db.compras.add(compra);
  await db.lancamentos.bulkAdd(lancamentos);
  await db.divisoes.bulkAdd(divisoes);
  return compra.id;
}

async function criarEstorno(
  item: ItemPrevia,
  cartao: Cartao,
  comprasCriadas: ReadonlyMap<number, string>,
): Promise<string> {
  const { mae } = item;
  const compraId = mae && ('compra' in mae ? mae.compra.id : comprasCriadas.get(mae.indice));
  const estorno: Lancamento = {
    ...linhaDoBanco(item, cartao),
    tipo: 'estorno',
    categoriaId: item.categoriaId,
    ...(compraId ? { compraId } : { divisao: item.divisao }),
  };
  await db.lancamentos.add(estorno);
  if (compraId) await recalcularEstornos(compraId);
  else await trocarDivisoes(estorno, partesDe(estorno.valorCentavos, item.divisao));
  return estorno.id;
}

async function criarPagamento(item: ItemPrevia, cartao: Cartao): Promise<string> {
  const pagamento: Lancamento = { ...linhaDoBanco(item, cartao), tipo: 'pagamento' };
  await db.lancamentos.add(pagamento);
  return pagamento.id;
}

function linhaDoBanco(item: ItemPrevia, cartao: Cartao): Omit<Lancamento, 'tipo'> {
  return {
    id: novoId(),
    cartaoId: cartao.id,
    faturaRef: item.destino,
    numeroParcela: 1,
    valorCentavos: item.valorCentavos,
    fitId: item.ofx.fitId,
    memo: item.ofx.memo,
    descricao: item.descricao,
    data: item.data,
  };
}

// ------------------------------------------------------------ desfazer

/** Remove o que a importação criou e devolve o que ela alterou ao estado anterior. */
export async function desfazerImportacao(id: string): Promise<void> {
  await db.transaction('rw', TABELAS, async () => {
    const importacao = await db.importacoes.get(id);
    const guardado = importacao?.desfazer;
    if (!guardado) throw new Error('Só a última importação pode ser desfeita.');

    const alteradas = new Set(guardado.compras.map((compra) => compra.id));
    const ligados = await db.lancamentos
      .where('compraId')
      .anyOf([...guardado.comprasCriadas, ...alteradas])
      .toArray();
    // Estorno que a pessoa acrescentou depois numa compra antiga continua valendo.
    const ligadosASair = ligados
      .filter((l) => !alteradas.has(l.compraId!) || l.tipo === 'compra')
      .map((l) => l.id);
    const sair = [
      ...ligadosASair,
      ...guardado.lancamentosCriados,
      ...guardado.lancamentos.map((l) => l.id),
    ];
    await db.lancamentos.bulkDelete(sair);
    await db.divisoes.where('lancamentoId').anyOf(sair).delete();
    await db.compras.bulkDelete(guardado.comprasCriadas);

    await db.compras.bulkPut(guardado.compras);
    await db.lancamentos.bulkPut(guardado.lancamentos);
    await db.divisoes.bulkPut(guardado.divisoes);
    for (const compraId of alteradas) await recalcularEstornos(compraId);

    for (const assinatura of guardado.assinaturas ?? []) {
      if (await db.assinaturas.get(assinatura.id)) await db.assinaturas.put(assinatura);
    }

    for (const { cartaoId, ref, pagaEm, totalOficialCentavos } of guardado.faturas) {
      const atual = await db.faturas.get([cartaoId, ref]);
      if (atual) await db.faturas.put({ ...atual, pagaEm, totalOficialCentavos });
    }
    await db.importacoes.delete(id);
  });
}
