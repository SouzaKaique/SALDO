import { cicloDaRef, refDaCompra } from '../dominio/ciclo-fatura';
import { hojeISO, somarMeses } from '../dominio/datas';
import { Cartao, Fatura, Ref } from '../dominio/modelos';
import { db } from './banco';

/** Grava as datas da fatura na primeira vez em que ela é usada. */
export async function garantirFatura(cartao: Cartao, ref: Ref): Promise<Fatura> {
  const existente = await db.faturas.get([cartao.id, ref]);
  if (existente) return existente;
  const nova: Fatura = { cartaoId: cartao.id, ...cicloDaRef(ref, cartao) };
  await db.faturas.put(nova);
  return nova;
}

export function faturasDoCartao(cartaoId: string): Promise<Fatura[]> {
  return db.faturas.where('cartaoId').equals(cartaoId).toArray();
}

/** Marca como paga ou grava o total informado pelo banco. */
export async function atualizarFatura(
  cartao: Cartao,
  ref: Ref,
  mudanca: Partial<Pick<Fatura, 'pagaEm' | 'totalOficialCentavos'>>,
): Promise<void> {
  await db.transaction('rw', db.faturas, async () => {
    const fatura = await garantirFatura(cartao, ref);
    await db.faturas.put({ ...fatura, ...mudanca });
  });
}

/**
 * Salva o cartão. Se os dias mudaram, congela as datas do último ano e da
 * fatura aberta, e só então aplica a regra nova às faturas futuras.
 */
export async function salvarCartao(cartao: Cartao, hoje = hojeISO()): Promise<void> {
  await db.transaction('rw', db.cartoes, db.faturas, async () => {
    const anterior = await db.cartoes.get(cartao.id);
    if (
      anterior &&
      (anterior.diaFechamento !== cartao.diaFechamento ||
        anterior.diaVencimento !== cartao.diaVencimento)
    ) {
      const gravadas = await faturasDoCartao(cartao.id);
      const aberta = refDaCompra(hoje, anterior, gravadas);
      for (let i = 12; i >= 0; i--) await garantirFatura(anterior, somarMeses(aberta, -i));
      const futuras = gravadas.filter((fatura) => fatura.ref > aberta);
      await db.faturas.bulkPut(futuras.map((f) => ({ ...f, ...cicloDaRef(f.ref, cartao) })));
    }
    await db.cartoes.put(cartao);
  });
}

/** Só exclui cartão sem lançamentos nem assinaturas. Devolve false se ele estiver em uso. */
export async function excluirCartao(id: string): Promise<boolean> {
  return db.transaction('rw', db.cartoes, db.faturas, db.lancamentos, db.assinaturas, async () => {
    const assinaturas = await db.assinaturas.where('cartaoId').equals(id).count();
    const emUso = await db.lancamentos
      .where('[cartaoId+faturaRef]')
      .between([id, ''], [id, '￿'])
      .count();
    if (emUso + assinaturas > 0) return false;
    await db.faturas.where('cartaoId').equals(id).delete();
    await db.cartoes.delete(id);
    return true;
  });
}
