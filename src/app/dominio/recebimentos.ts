import { Ref } from './modelos';

export interface Divida {
  ref: Ref;
  cartaoId: string;
  valorCentavos: number;
}

export interface SituacaoDivida {
  ref: Ref;
  cartaoId: string;
  devido: number;
  pago: number;
  pendente: number;
}

export interface Abatimento {
  situacoes: SituacaoDivida[];
  /** Pagou a mais: fica guardado para as próximas faturas. */
  credito: number;
}

/** Abate o que a pessoa já pagou, começando pelas faturas mais antigas. */
export function abaterRecebimentos(dividas: readonly Divida[], totalRecebido: number): Abatimento {
  let caixa = totalRecebido;
  // Fatura em que os estornos passaram das compras vira crédito da pessoa.
  for (const divida of dividas) if (divida.valorCentavos < 0) caixa -= divida.valorCentavos;

  const situacoes = [...dividas]
    .sort((a, b) => a.ref.localeCompare(b.ref) || a.cartaoId.localeCompare(b.cartaoId))
    .map(({ ref, cartaoId, valorCentavos }): SituacaoDivida => {
      const cobravel = Math.max(valorCentavos, 0);
      const pago = Math.min(caixa, cobravel);
      caixa -= pago;
      return { ref, cartaoId, devido: valorCentavos, pago, pendente: cobravel - pago };
    });
  return { situacoes, credito: caixa };
}
