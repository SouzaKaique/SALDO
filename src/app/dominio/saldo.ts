import { mesDe } from './datas';
import { somar } from './dinheiro';
import { Ref, Renda } from './modelos';

/** Rendas fixas mais as extras que caem no mês. */
export function rendaDoMes(rendas: readonly Renda[], ref: Ref): number {
  return somar(
    rendas
      .filter((renda) => renda.recorrente || (!!renda.data && mesDe(renda.data) === ref))
      .map((renda) => renda.valorCentavos),
  );
}

export interface ParcelasDoSaldo {
  renda: number;
  minhaParte: number;
  gastosFixos: number;
}

/**
 * Valores de terceiros não entram: descontar só a minha parte já supõe que
 * cada um paga a sua. Somar o recebimento contaria o dinheiro duas vezes.
 */
export function saldoDoMes({ renda, minhaParte, gastosFixos }: ParcelasDoSaldo): number {
  return renda - minhaParte - gastosFixos;
}
