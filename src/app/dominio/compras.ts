import { somarMeses } from './datas';
import { calcularDivisao, Partes, ratearPorParcelas } from './divisao';
import { Compra, Divisao, Lancamento, Ref } from './modelos';

/** R$ 100,00 em 3x → [3334, 3333, 3333]: a diferença vai na primeira. */
export function dividirParcelas(total: number, quantidade: number): number[] {
  const base = Math.floor(total / quantidade);
  const parcelas = Array<number>(quantidade).fill(base);
  parcelas[0] += total - base * quantidade;
  return parcelas;
}

/** Lugar de cada parcela: número, fatura e id do lançamento (reaproveitado na edição). */
export interface Vaga {
  numero: number;
  ref: Ref;
  id: string;
  fitId?: string;
  memo?: string;
  /** Valor já definido; sem ele, o total é dividido em parcelas iguais. */
  valor?: number;
}

export function criarVagas(quantidade: number, refInicial: Ref, novoId: () => string): Vaga[] {
  return Array.from({ length: quantidade }, (_, indice) => ({
    numero: indice + 1,
    ref: somarMeses(refInicial, indice),
    id: novoId(),
  }));
}

export interface LinhasCompra {
  lancamentos: Lancamento[];
  divisoes: Divisao[];
}

/** Gera as linhas da fatura de uma compra, já com a divisão de cada parcela. */
export function montarLancamentos(compra: Compra, vagas: readonly Vaga[]): LinhasCompra {
  const iguais = dividirParcelas(compra.valorTotalCentavos, vagas.length);
  const valores = vagas.map((vaga, indice) => vaga.valor ?? iguais[indice]);
  const partesTotais = calcularDivisao(compra.valorTotalCentavos, compra.divisao);
  const partesPorParcela = ratearPorParcelas(valores, partesTotais);

  const lancamentos = vagas.map((vaga, indice): Lancamento => ({
    id: vaga.id,
    cartaoId: compra.cartaoId,
    faturaRef: vaga.ref,
    tipo: 'compra',
    numeroParcela: vaga.numero,
    valorCentavos: valores[indice],
    compraId: compra.id,
    ...(vaga.fitId ? { fitId: vaga.fitId, memo: vaga.memo } : {}),
  }));
  return {
    lancamentos,
    divisoes: lancamentos.flatMap((l, indice) => montarDivisoes(l, partesPorParcela[indice])),
  };
}

export function montarDivisoes(lancamento: Lancamento, partes: Partes): Divisao[] {
  return [...partes].map(([pessoaId, valorCentavos]) => ({
    id: `${lancamento.id}:${pessoaId}`,
    lancamentoId: lancamento.id,
    pessoaId,
    cartaoId: lancamento.cartaoId,
    faturaRef: lancamento.faturaRef,
    valorCentavos,
  }));
}
