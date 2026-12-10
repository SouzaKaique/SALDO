import { dataNoMes, mesDe, somarMeses } from './datas';
import { calcularDivisao } from './divisao';
import { Assinatura, Compra, DataISO, Divisao, Ref } from './modelos';
import { normalizar } from './texto';

/** O preço pode mudar de um mês para o outro (dólar, reajuste), mas não tanto. */
const VARIACAO_ACEITA = 0.25;

/** Dia da cobrança dentro de uma fatura: o último "dia 10" antes de ela fechar. */
export function dataDaCobranca(fechaEm: DataISO, dia: number): DataISO {
  const noMesDoFechamento = dataNoMes(mesDe(fechaEm), dia);
  return noMesDoFechamento < fechaEm
    ? noMesDoFechamento
    : dataNoMes(somarMeses(mesDe(fechaEm), -1), dia);
}

/** Faturas em que ela ainda não foi lançada, até a que está aberta. */
export function refsParaLancar({ lancadaAte, fim }: Assinatura, aberta: Ref): Ref[] {
  const ate = fim && fim < aberta ? fim : aberta;
  const refs: Ref[] = [];
  for (let ref = somarMeses(lancadaAte, 1); ref <= ate; ref = somarMeses(ref, 1)) refs.push(ref);
  return refs;
}

/** Valores dos meses em que ela ainda não foi lançada, só para a previsão. */
export function divisoesFuturas(
  assinaturas: readonly Assinatura[],
  de: Ref,
  ate: Ref,
): Pick<Divisao, 'faturaRef' | 'pessoaId' | 'valorCentavos'>[] {
  return assinaturas.flatMap((assinatura) =>
    refsParaLancar(assinatura, ate)
      .filter((ref) => ref >= de)
      .flatMap((faturaRef) =>
        [...calcularDivisao(assinatura.valorCentavos, assinatura.divisao)].map(
          ([pessoaId, valorCentavos]) => ({ faturaRef, pessoaId, valorCentavos }),
        ),
      ),
  );
}

export function valorParecido(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * VARIACAO_ACEITA;
}

/** Esta compra já é a cobrança do mês? Evita lançar de novo algo importado ou digitado. */
export function ehCobrancaDa(
  { memo, descricao, valorCentavos }: Pick<Assinatura, 'memo' | 'descricao' | 'valorCentavos'>,
  compra: Compra,
): boolean {
  if (compra.parcelas !== 1 || !valorParecido(compra.valorTotalCentavos, valorCentavos)) {
    return false;
  }
  if (memo && compra.memo) return normalizar(memo) === normalizar(compra.memo);
  return normalizar(descricao) === normalizar(compra.descricao);
}

/** "Netflix" e "Netflix.com": um nome contém o outro. */
export function nomesParecidos(a: string, b: string): boolean {
  const [x, y] = [normalizar(a), normalizar(b)];
  const menor = Math.min(x.length, y.length);
  return menor >= 3 && (x.includes(y) || y.includes(x));
}
