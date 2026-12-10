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

export interface DadosPrevisao {
  /** Primeiro mês mostrado. */
  inicio: Ref;
  divisoes: readonly Pick<Divisao, 'faturaRef' | 'pessoaId' | 'valorCentavos'>[];
  rendas: readonly Renda[];
  gastosFixos: number;
}

/**
 * Próximos meses só com o que já está lançado, sem adivinhar compras novas.
 * Mostra 6 meses, ou até a última parcela, com no máximo 12.
 */
export function preverMeses(dados: DadosPrevisao): MesPrevisto[] {
  const { inicio, divisoes, rendas, gastosFixos } = dados;
  const porMes = new Map<Ref, { minhaParte: number; terceiros: number }>();
  for (const { faturaRef, pessoaId, valorCentavos } of divisoes) {
    const mes = porMes.get(faturaRef) ?? { minhaParte: 0, terceiros: 0 };
    mes[pessoaId === EU ? 'minhaParte' : 'terceiros'] += valorCentavos;
    porMes.set(faturaRef, mes);
  }

  const meses: MesPrevisto[] = [];
  for (let i = 0; i < MESES_MAXIMO; i++) {
    const ref = somarMeses(inicio, i);
    const aindaHaParcelas = [...porMes.keys()].some((outra) => outra >= ref);
    if (i >= MESES_MINIMO && !aindaHaParcelas) break;
    const { minhaParte, terceiros } = porMes.get(ref) ?? { minhaParte: 0, terceiros: 0 };
    const saldo = saldoDoMes({ renda: rendaDoMes(rendas, ref), minhaParte, gastosFixos });
    meses.push({ ref, minhaParte, terceiros, saldo });
  }
  return meses;
}
