import { dataDaCobranca, ehCobrancaDa, refsParaLancar } from '../dominio/assinaturas';
import { refDaCompra } from '../dominio/ciclo-fatura';
import { montarLancamentos } from '../dominio/compras';
import { hojeISO, somarMeses } from '../dominio/datas';
import { Assinatura, Compra, DataISO, DefinicaoDivisao, Ref } from '../dominio/modelos';
import { naMesmaProporcao } from '../dominio/previa';
import { db } from './banco';
import { Desfazer, dividirCompra, exigirCartao, salvarCompra } from './compras.repo';
import { faturasDoCartao, garantirFatura } from './faturas.repo';
import { novoId } from './ids';

const TABELAS = [db.assinaturas, db.compras, db.lancamentos, db.divisoes, db.faturas, db.cartoes];

// ------------------------------------------------------------ lançar

/**
 * Lança as assinaturas nas faturas que abriram desde a última vez. Roda ao
 * abrir o app; como cada uma guarda até onde já foi, rodar de novo não repete.
 */
export async function lancarAssinaturas(hoje = hojeISO()): Promise<void> {
  if ((await db.assinaturas.count()) === 0) return;
  await db.transaction('rw', TABELAS, async () => {
    for (const assinatura of await db.assinaturas.toArray()) await lancar(assinatura, hoje);
  });
}

/** Devolve os ids das compras criadas. */
async function lancar(assinatura: Assinatura, hoje: DataISO): Promise<string[]> {
  const aberta = await faturaAberta(assinatura.cartaoId, hoje);
  const refs = refsParaLancar(assinatura, aberta);
  const criadas: string[] = [];
  for (const ref of refs) {
    const naFatura = await comprasDaFatura(assinatura.cartaoId, ref);
    if (naFatura.some((compra) => compra.assinaturaId === assinatura.id)) continue;
    // Já foi importada ou digitada: só liga à assinatura, sem lançar outra.
    const pronta = naFatura.find((c) => !c.assinaturaId && ehCobrancaDa(assinatura, c));
    if (pronta) {
      await db.compras.update(pronta.id, { assinaturaId: assinatura.id, recorrente: true });
    } else {
      criadas.push(await criarCobranca(assinatura, ref));
    }
  }
  const ultima = refs.at(-1);
  if (ultima) await db.assinaturas.update(assinatura.id, { lancadaAte: ultima });
  return criadas;
}

async function criarCobranca(assinatura: Assinatura, ref: Ref): Promise<string> {
  const { id, cartaoId, descricao, valorCentavos, categoriaId, divisao, dia, memo } = assinatura;
  const fatura = await garantirFatura(await exigirCartao(cartaoId), ref);
  const compra: Compra = {
    id: novoId(),
    cartaoId,
    descricao,
    valorTotalCentavos: valorCentavos,
    dataCompra: dataDaCobranca(fatura.fechaEm, dia),
    categoriaId,
    parcelas: 1,
    recorrente: true,
    divisao,
    assinaturaId: id,
    ...(memo ? { memo } : {}),
  };
  const linhas = montarLancamentos(compra, [{ id: novoId(), numero: 1, ref }]);
  await db.compras.add(compra);
  await db.lancamentos.bulkAdd(linhas.lancamentos);
  await db.divisoes.bulkAdd(linhas.divisoes);
  return compra.id;
}

// ------------------------------------------------------------ criar e mudar

/** Transforma uma compra à vista em cobrança mensal. */
export async function criarAssinatura(compraId: string, hoje = hojeISO()): Promise<Desfazer> {
  const id = novoId();
  const criadas = await db.transaction('rw', TABELAS, async () => {
    const compra = await db.compras.get(compraId);
    const lancamento = await lancamentoDa(compraId);
    if (!compra || !lancamento || compra.parcelas !== 1 || compra.assinaturaId) {
      throw new Error('Só uma compra à vista pode virar assinatura.');
    }
    const assinatura: Assinatura = {
      id,
      cartaoId: compra.cartaoId,
      descricao: compra.descricao,
      valorCentavos: compra.valorTotalCentavos,
      categoriaId: compra.categoriaId,
      divisao: compra.divisao,
      dia: Number(compra.dataCompra.slice(8)),
      lancadaAte: lancamento.faturaRef,
      ...(compra.memo ? { memo: compra.memo } : {}),
    };
    await db.assinaturas.add(assinatura);
    await db.compras.update(compraId, { assinaturaId: id, recorrente: true });
    return lancar(assinatura, hoje);
  });
  return () =>
    db.transaction('rw', TABELAS, async () => {
      await apagarCompras(criadas);
      await desligarCompras(id);
      await db.assinaturas.delete(id);
    });
}

/** Salva as mudanças e já as aplica à cobrança que ainda vai acontecer. */
export async function editarAssinatura(nova: Assinatura, hoje = hojeISO()): Promise<void> {
  await db.transaction('rw', TABELAS, async () => {
    await db.assinaturas.put(nova);
    for (const compra of await cobrancasPorVir(nova.id, hoje)) {
      const { faturaRef } = (await lancamentoDa(compra.id))!;
      const { fechaEm } = await garantirFatura(await exigirCartao(nova.cartaoId), faturaRef);
      await salvarCompra(
        {
          ...compra,
          descricao: nova.descricao,
          valorTotalCentavos: nova.valorCentavos,
          categoriaId: nova.categoriaId,
          divisao: nova.divisao,
          dataCompra: dataDaCobranca(fechaEm, nova.dia),
        },
        compra.id,
      );
    }
  });
}

/** Para de lançar. A cobrança deste mês sai se ainda não tiver acontecido. */
export async function encerrarAssinatura(id: string, hoje = hojeISO()): Promise<Desfazer> {
  return db.transaction('rw', TABELAS, async () => {
    const assinatura = await exigirAssinatura(id);
    const compras = await cobrancasPorVir(id, hoje);
    const ids = compras.map((compra) => compra.id);
    const lancamentos = await db.lancamentos.where('compraId').anyOf(ids).toArray();
    const divisoes = await db.divisoes
      .where('lancamentoId')
      .anyOf(lancamentos.map((l) => l.id))
      .toArray();
    await apagarCompras(ids);
    await db.assinaturas.put({ ...assinatura, fim: assinatura.lancadaAte });
    return () =>
      db.transaction('rw', TABELAS, async () => {
        await db.assinaturas.put(assinatura);
        await db.compras.bulkPut(compras);
        await db.lancamentos.bulkPut(lancamentos);
        await db.divisoes.bulkPut(divisoes);
      });
  });
}

/** Volta a lançar a partir da fatura aberta, sem preencher os meses parados. */
export async function reativarAssinatura(id: string, hoje = hojeISO()): Promise<void> {
  await db.transaction('rw', TABELAS, async () => {
    const { fim, ...assinatura } = await exigirAssinatura(id);
    if (!fim) return;
    const aberta = await faturaAberta(assinatura.cartaoId, hoje);
    const reaberta: Assinatura = { ...assinatura, lancadaAte: somarMeses(aberta, -1) };
    await db.assinaturas.put(reaberta);
    await lancar(reaberta, hoje);
  });
}

/** Tira da lista. As compras que ela já lançou continuam como compras comuns. */
export async function excluirAssinatura(id: string): Promise<Desfazer> {
  return db.transaction('rw', TABELAS, async () => {
    const assinatura = await exigirAssinatura(id);
    const ligadas = await desligarCompras(id);
    await db.assinaturas.delete(id);
    return () =>
      db.transaction('rw', TABELAS, async () => {
        await db.assinaturas.put(assinatura);
        for (const compraId of ligadas) {
          await db.compras.update(compraId, { assinaturaId: id, recorrente: true });
        }
      });
  });
}

/** Troca a divisão desta cobrança e de todas as seguintes. */
export async function dividirAssinatura(
  compraId: string,
  divisao: DefinicaoDivisao,
): Promise<Desfazer> {
  return db.transaction('rw', TABELAS, async () => {
    const compra = await db.compras.get(compraId);
    const atual = await lancamentoDa(compraId);
    if (!compra?.assinaturaId || !atual) throw new Error('Assinatura não encontrada.');
    const assinatura = await exigirAssinatura(compra.assinaturaId);
    const proporcional = (valor: number) =>
      naMesmaProporcao(divisao, compra.valorTotalCentavos, valor);

    const desfazer: Desfazer[] = [];
    const irmas = await db.compras.where('assinaturaId').equals(assinatura.id).toArray();
    for (const irma of irmas) {
      const lancamento = await lancamentoDa(irma.id);
      if (!lancamento || lancamento.faturaRef < atual.faturaRef) continue;
      desfazer.push(await dividirCompra(irma.id, proporcional(irma.valorTotalCentavos)));
    }
    await db.assinaturas.update(assinatura.id, { divisao: proporcional(assinatura.valorCentavos) });
    return async () => {
      for (const voltar of desfazer) await voltar();
      await db.assinaturas.update(assinatura.id, { divisao: assinatura.divisao });
    };
  });
}

// ------------------------------------------------------------ apoio

async function faturaAberta(cartaoId: string, hoje: DataISO): Promise<Ref> {
  const cartao = await exigirCartao(cartaoId);
  return refDaCompra(hoje, cartao, await faturasDoCartao(cartaoId));
}

async function comprasDaFatura(cartaoId: string, ref: Ref): Promise<Compra[]> {
  const lancamentos = await db.lancamentos
    .where('[cartaoId+faturaRef]')
    .equals([cartaoId, ref])
    .filter((l) => l.tipo === 'compra')
    .toArray();
  const compras = await db.compras.bulkGet(lancamentos.flatMap((l) => l.compraId ?? []));
  return compras.filter((compra) => compra !== undefined);
}

/** Lançadas pelo app, com data depois de hoje e ainda não confirmadas pelo banco. */
async function cobrancasPorVir(assinaturaId: string, hoje: DataISO): Promise<Compra[]> {
  const compras = await db.compras.where('assinaturaId').equals(assinaturaId).toArray();
  const porVir: Compra[] = [];
  for (const compra of compras.filter((c) => c.dataCompra > hoje)) {
    if (!(await lancamentoDa(compra.id))?.fitId) porVir.push(compra);
  }
  return porVir;
}

function lancamentoDa(compraId: string) {
  return db.lancamentos
    .where('compraId')
    .equals(compraId)
    .filter((l) => l.tipo === 'compra')
    .first();
}

async function apagarCompras(ids: string[]): Promise<void> {
  const lancamentos = await db.lancamentos.where('compraId').anyOf(ids).primaryKeys();
  await db.divisoes.where('lancamentoId').anyOf(lancamentos).delete();
  await db.lancamentos.bulkDelete(lancamentos);
  await db.compras.bulkDelete(ids);
}

async function desligarCompras(assinaturaId: string): Promise<string[]> {
  const ids = await db.compras.where('assinaturaId').equals(assinaturaId).primaryKeys();
  await db.compras
    .where('id')
    .anyOf(ids)
    .modify((compra) => {
      delete compra.assinaturaId;
      compra.recorrente = false;
    });
  return ids;
}

async function exigirAssinatura(id: string): Promise<Assinatura> {
  const assinatura = await db.assinaturas.get(id);
  if (!assinatura) throw new Error('Assinatura não encontrada.');
  return assinatura;
}
