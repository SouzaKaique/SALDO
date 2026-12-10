const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const DECIMAL = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 137276 → "R$ 1.372,76" */
export function formatarBRL(centavos: number): string {
  return BRL.format(centavos / 100);
}

/** 137276 → "1.372,76" (para dentro dos campos) */
export function formatarDecimal(centavos: number): string {
  return DECIMAL.format(centavos / 100);
}

/** Máscara de digitação: usa só os dígitos. "R$ 123,45" → 12345 centavos. */
export function digitosParaCentavos(texto: string): number {
  const digitos = texto.replace(/\D/g, '').slice(0, 11);
  return digitos ? Number.parseInt(digitos, 10) : 0;
}

export function somar(valores: Iterable<number>): number {
  let total = 0;
  for (const valor of valores) total += valor;
  return total;
}
