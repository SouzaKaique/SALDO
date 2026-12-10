import { somarMeses } from './datas';
import { Divisao, EU, Ref, Renda } from './modelos';
import { rendaDoMes, saldoDoMes } from './saldo';

export const MESES_MINIMO = 6;
export const MESES_MAXIMO = 12;

export interface MesPrevisto {
  ref: Ref;
  minhaParte: number;
  terceiros: number;
  saldo: number;
}

type ParteFutura = Pick<Divisao, 'faturaRef' | 'pessoaId' | 'valorCentavos'>;

export interface DadosPrevisao {
  /** Primeiro mês mostrado. */
  inicio: Ref;
  divisoes: readonly ParteFutura[];
  rendas: readonly Renda[];
  gastosFixos: number;
  /** Assinaturas nos meses em que ainda não foram lançadas. Não esticam a lista. */
  mensais?: readonly ParteFutura[];
}

/**
 * Próximos meses só com parcelas e assinaturas, sem adivinhar compras novas.
 * Mostra 6 meses, ou até a última parcela, com no máximo 12.
 */
export function preverMeses(dados: DadosPrevisao): MesPrevisto[] {
  const { inicio, divisoes, rendas, gastosFixos, mensais = [] } = dados;
  const ultimaParcela = divisoes.reduce(
    (maior, d) => (d.faturaRef > maior ? d.faturaRef : maior),
    '',
  );
  const porMes = new Map<Ref, { minhaParte: number; terceiros: number }>();
  for (const { faturaRef, pessoaId, valorCentavos } of [...divisoes, ...mensais]) {
    const mes = porMes.get(faturaRef) ?? { minhaParte: 0, terceiros: 0 };
    mes[pessoaId === EU ? 'minhaParte' : 'terceiros'] += valorCentavos;
    porMes.set(faturaRef, mes);
  }

  const meses: MesPrevisto[] = [];
  for (let i = 0; i < MESES_MAXIMO; i++) {
    const ref = somarMeses(inicio, i);
    if (i >= MESES_MINIMO && ref > ultimaParcela) break;
    const { minhaParte, terceiros } = porMes.get(ref) ?? { minhaParte: 0, terceiros: 0 };
    const saldo = saldoDoMes({ renda: rendaDoMes(rendas, ref), minhaParte, gastosFixos });
    meses.push({ ref, minhaParte, terceiros, saldo });
  }
  return meses;
}
