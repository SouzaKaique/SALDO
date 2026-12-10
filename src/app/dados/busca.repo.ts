import { Busca, contem, umaPorCompra } from '../dominio/busca';
import { Lancamento, Ref } from '../dominio/modelos';
import { db } from './banco';
import { ItemFatura, montarItens } from './compras.repo';

const LIMITE = 50;

export interface ResultadoBusca {
  itens: ItemFatura[];
  /** Há mais do que cabe; a pessoa precisa refinar. */
  temMais: boolean;
}

/**
 * Procura por descrição, pessoa e valor. "Contém" não tem índice, então o Dexie
 * percorre a tabela registro por registro (`filter`) e só guarda na memória os
 * que servem, parando no limite.
 */
export async function buscar(
  { termo, centavos }: Busca,
  pessoaIds: string[],
  refAtual: Ref,
): Promise<ResultadoBusca> {
  const maximo = LIMITE + 1;
  const [compras, avulsos, daPessoa] = await Promise.all([
    db.compras
      .orderBy('dataCompra')
      .reverse()
      .filter(
        (c) =>
          contem(termo, c.descricao, c.memo) || (!!centavos && c.valorTotalCentavos === centavos),
      )
      .limit(maximo)
      .primaryKeys(),
    // Estornos pelo texto e qualquer parcela pelo valor.
    db.lancamentos
      .orderBy('faturaRef')
      .reverse()
      .filter(
        (l) =>
          l.tipo !== 'pagamento' &&
          ((l.tipo === 'estorno' && contem(termo, l.descricao, l.memo)) ||
            (!!centavos && Math.abs(l.valorCentavos) === centavos)),
      )
      .limit(maximo)
      .toArray(),
    lancamentosDe(pessoaIds, maximo, refAtual),
  ]);
  const dasCompras = await db.lancamentos
    .where('compraId')
    .anyOf(compras)
    .filter((l) => l.tipo === 'compra')
    .toArray();

  const unicos = new Map([...dasCompras, ...avulsos, ...daPessoa].map((l) => [l.id, l]));
  const itens = await montarItens(umaPorCompra([...unicos.values()], refAtual));
  return { itens: itens.slice(0, LIMITE), temMais: itens.length > LIMITE };
}

async function lancamentosDe(ids: string[], maximo: number, refAtual: Ref): Promise<Lancamento[]> {
  if (ids.length === 0) return [];
  const divisoes = await db.divisoes.where('pessoaId').anyOf(ids).toArray();
  const lancamentos = await db.lancamentos.bulkGet(divisoes.map((d) => d.lancamentoId));
  return umaPorCompra(
    lancamentos.filter((l) => l !== undefined),
    refAtual,
  )
    .sort((a, b) => b.faturaRef.localeCompare(a.faturaRef))
    .slice(0, maximo);
}
