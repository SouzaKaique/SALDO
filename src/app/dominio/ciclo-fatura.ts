import { dataNoMes, mesDe, somarMeses } from './datas';
import { Cartao, DataISO, Fatura, Ref, StatusFatura } from './modelos';

type DiasCartao = Pick<Cartao, 'diaFechamento' | 'diaVencimento'>;
export type Ciclo = Pick<Fatura, 'ref' | 'fechaEm' | 'venceEm'>;

/** Datas da fatura que vence no mês `ref`, pelos dias atuais do cartão. */
export function cicloDaRef(ref: Ref, cartao: DiasCartao): Ciclo {
  // Fecha dia 1 e vence dia 8: mesmo mês. Fecha dia 25 e vence dia 5: fecha no mês anterior.
  const mesFechamento = cartao.diaVencimento > cartao.diaFechamento ? ref : somarMeses(ref, -1);
  return {
    ref,
    fechaEm: dataNoMes(mesFechamento, cartao.diaFechamento),
    venceEm: dataNoMes(ref, cartao.diaVencimento),
  };
}

/** Usa as datas já gravadas da fatura; sem registro, calcula pelo cartão. */
export function cicloEfetivo(ref: Ref, cartao: DiasCartao, gravadas: readonly Ciclo[]): Ciclo {
  return gravadas.find((fatura) => fatura.ref === ref) ?? cicloDaRef(ref, cartao);
}

/**
 * Fatura em que a compra entra: a primeira que fecha DEPOIS da data.
 * Compra no próprio dia do fechamento já vai para a seguinte.
 */
export function refDaCompra(
  data: DataISO,
  cartao: DiasCartao,
  gravadas: readonly Ciclo[] = [],
): Ref {
  let ref = somarMeses(mesDe(data), -1);
  while (cicloEfetivo(ref, cartao, gravadas).fechaEm <= data) ref = somarMeses(ref, 1);
  return ref;
}

/** Próxima fatura a vencer (no dia do vencimento ainda é ela). */
export function proximaRefAVencer(
  hoje: DataISO,
  cartao: DiasCartao,
  gravadas: readonly Ciclo[] = [],
): Ref {
  let ref = mesDe(hoje);
  while (cicloEfetivo(ref, cartao, gravadas).venceEm < hoje) ref = somarMeses(ref, 1);
  return ref;
}

export function statusDaFatura(
  fatura: Pick<Fatura, 'fechaEm' | 'pagaEm'>,
  hoje: DataISO,
): StatusFatura {
  if (fatura.pagaEm) return 'paga';
  return hoje < fatura.fechaEm ? 'aberta' : 'fechada';
}
