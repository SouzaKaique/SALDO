import { Lancamento, Ref } from './modelos';
import { normalizar } from './texto';

export interface Busca {
  /** Texto normalizado, para procurar na descrição e no nome das pessoas. */
  termo: string;
  /** Preenchido quando o texto também pode ser um valor: "32,50", "R$ 1.372,76", "100". */
  centavos?: number;
}

export function interpretarBusca(texto: string): Busca | null {
  const termo = normalizar(texto);
  const partes = /^(?:r\$ ?)?(\d{1,3}(?:\.\d{3})+|\d{1,9})(?:[.,](\d{1,2}))?$/.exec(termo);
  if (partes) {
    const reais = Number(partes[1].replace(/\./g, ''));
    const centavos = reais * 100 + Number((partes[2] ?? '').padEnd(2, '0'));
    if (centavos > 0) return { termo, centavos };
  }
  return termo.length >= 2 ? { termo } : null;
}

export function contem(termo: string, ...textos: (string | undefined)[]): boolean {
  return textos.some((texto) => !!texto && normalizar(texto).includes(termo));
}

/**
 * De uma compra parcelada mostra uma linha só: a parcela da fatura atual ou, se
 * não houver, a mais recente que já passou, ou a primeira que vem.
 */
export function umaPorCompra(lancamentos: readonly Lancamento[], refAtual: Ref): Lancamento[] {
  const escolhidos = new Map<string, Lancamento>();
  for (const lancamento of lancamentos) {
    const { id, compraId, tipo } = lancamento;
    const chave = tipo === 'compra' && compraId ? compraId : id;
    const atual = escolhidos.get(chave);
    if (!atual || prefere(lancamento, atual, refAtual)) escolhidos.set(chave, lancamento);
  }
  return [...escolhidos.values()];
}

function prefere(novo: Lancamento, atual: Lancamento, ref: Ref): boolean {
  const novoPassou = novo.faturaRef <= ref;
  const atualPassou = atual.faturaRef <= ref;
  if (novoPassou !== atualPassou) return novoPassou;
  return novoPassou ? novo.faturaRef > atual.faturaRef : novo.faturaRef < atual.faturaRef;
}
