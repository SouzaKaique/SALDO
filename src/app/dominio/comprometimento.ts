import { FaixasAlerta } from './modelos';

export type Nivel = 'ok' | 'atencao' | 'perigo';

export const FAIXAS_PADRAO: FaixasAlerta = { atencao: 50, perigo: 80 };
/** O limite da categoria fica amarelo quando 80% dele já foi usado. */
const AVISO_DO_LIMITE = 80;

export interface Comprometimento {
  /** Décimos de porcento: 29,1% = 291. */
  decimos: number;
  nivel: Nivel;
}

/**
 * Quanto da renda já tem dono: (minha parte + gastos fixos) ÷ renda do mês.
 * Sem renda não existe porcentagem, então devolve `null`.
 */
export function comprometimento(
  gastos: number,
  renda: number,
  faixas: FaixasAlerta = FAIXAS_PADRAO,
): Comprometimento | null {
  if (renda <= 0) return null;
  const usado = Math.max(gastos, 0);
  return {
    decimos: Math.round((usado * 1000) / renda),
    // Compara sem arredondar: 50,04% já passou de 50%.
    nivel: nivelPorFaixa(usado, renda, faixas),
  };
}

function nivelPorFaixa(valor: number, total: number, { atencao, perigo }: FaixasAlerta): Nivel {
  if (valor * 100 <= total * atencao) return 'ok';
  return valor * 100 <= total * perigo ? 'atencao' : 'perigo';
}

/** Amarelo a partir de 80% do limite; vermelho só quando passa dele. */
export function nivelDoLimite(gasto: number, limite: number): Nivel {
  if (gasto > limite) return 'perigo';
  return gasto * 100 >= limite * AVISO_DO_LIMITE ? 'atencao' : 'ok';
}

export function faixasValidas({ atencao, perigo }: FaixasAlerta): boolean {
  return (
    Number.isInteger(atencao) &&
    Number.isInteger(perigo) &&
    atencao >= 1 &&
    atencao < perigo &&
    perigo <= 100
  );
}

/** 291 → "29,1%" */
export function formatarDecimos(decimos: number): string {
  return `${(decimos / 10).toLocaleString('pt-BR', { minimumFractionDigits: 1 })}%`;
}
