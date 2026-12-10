import { somar } from './dinheiro';
import { DefinicaoDivisao, EU } from './modelos';

/** Centavos de cada pessoa: Map { 'eu' → 3334, 'ana' → 3333 }. */
export type Partes = Map<string, number>;

export const SO_MINHA: DefinicaoDivisao = { modo: 'minha', participantes: [] };
/** 100% em centésimos de porcento. */
export const CEM_PORCENTO = 10_000;

/** A sobra do arredondamento é minha; se eu não participo, é da primeira pessoa. */
function quemFicaComASobra(ids: readonly string[]): string {
  return ids.includes(EU) ? EU : ids[0];
}

/** Transforma a escolha da tela em centavos por pessoa. A soma é sempre o total. */
export function calcularDivisao(total: number, definicao: DefinicaoDivisao): Partes {
  // Estornos são negativos: calcula positivo e devolve o sinal no final.
  if (total < 0) {
    const positivas = calcularDivisao(-total, definicao);
    return new Map([...positivas].map(([id, valor]) => [id, -valor]));
  }

  const { modo, participantes } = definicao;
  if (modo === 'minha' || participantes.length === 0) return new Map([[EU, total]]);
  if (modo === 'anulada') return new Map([[participantes[0].pessoaId, total]]);
  if (modo === 'valor') {
    return semZeros(new Map(participantes.map((p) => [p.pessoaId, p.valor ?? 0])));
  }

  const ativos = modo === 'igual' ? participantes : participantes.filter((p) => (p.valor ?? 0) > 0);
  if (ativos.length === 0) return new Map([[EU, total]]);

  const partes: Partes = new Map(
    ativos.map((p) => [
      p.pessoaId,
      modo === 'igual'
        ? Math.floor(total / ativos.length)
        : Math.floor((total * (p.valor ?? 0)) / CEM_PORCENTO),
    ]),
  );
  const dono = quemFicaComASobra(ativos.map((p) => p.pessoaId));
  partes.set(dono, partes.get(dono)! + total - somar(partes.values()));
  return semZeros(partes);
}

function semZeros(partes: Partes): Partes {
  return new Map([...partes].filter(([, valor]) => valor !== 0));
}

export interface Validacao {
  ok: boolean;
  /** Positivo = falta distribuir; negativo = passou. Centavos ou centésimos de %. */
  diferenca: number;
  problema?: 'sem-pessoa' | 'falta' | 'passou';
}

export function validarDivisao(total: number, definicao: DefinicaoDivisao): Validacao {
  const { modo, participantes } = definicao;
  if (modo === 'minha') return { ok: true, diferenca: 0 };
  if (participantes.length === 0) return { ok: false, diferenca: 0, problema: 'sem-pessoa' };
  if (modo === 'anulada' || modo === 'igual') return { ok: true, diferenca: 0 };

  const meta = modo === 'porcentagem' ? CEM_PORCENTO : Math.abs(total);
  const diferenca = meta - somar(participantes.map((p) => p.valor ?? 0));
  if (diferenca === 0) return { ok: true, diferenca };
  return { ok: false, diferenca, problema: diferenca > 0 ? 'falta' : 'passou' };
}

/**
 * Reparte `valor` na mesma proporção de `pesos`, sem perder centavos.
 * Ninguém recebe mais do que o próprio peso quando valor ≤ soma dos pesos.
 */
export function ratear(valor: number, pesos: Partes): Partes {
  if (valor < 0) {
    return new Map([...ratear(-valor, pesos)].map(([id, parte]) => [id, -parte]));
  }
  const totalPesos = somar(pesos.values());
  if (totalPesos <= 0) return new Map([[EU, valor]]);

  const linhas = [...pesos].map(([id, peso]) => ({
    id,
    parte: Math.floor((valor * peso) / totalPesos),
    resto: (valor * peso) % totalPesos,
  }));
  let sobra = valor - somar(linhas.map((linha) => linha.parte));
  // Centavos restantes: primeiro para mim, depois para quem teve o maior corte.
  const fila = linhas
    .filter((linha) => linha.resto > 0)
    .sort((a, b) => Number(b.id === EU) - Number(a.id === EU) || b.resto - a.resto);
  for (const linha of fila) {
    if (sobra === 0) break;
    linha.parte += 1;
    sobra -= 1;
  }
  return semZeros(new Map(linhas.map((linha) => [linha.id, linha.parte])));
}

/**
 * Distribui a divisão da compra pelas parcelas. Cada parcela fecha com o seu
 * valor E o total de cada pessoa fecha com a divisão da compra inteira.
 */
export function ratearPorParcelas(parcelas: readonly number[], partes: Partes): Partes[] {
  const restante: Partes = new Map(partes);
  return parcelas.map((valorParcela) => {
    const destaParcela = ratear(valorParcela, restante);
    for (const [id, valor] of destaParcela) {
      restante.set(id, (restante.get(id) ?? 0) - valor);
    }
    return semZeros(destaParcela);
  });
}

/** Junta várias divisões numa só: quanto cada pessoa paga no total. */
export function somarPartes(listas: Iterable<Partes>): Partes {
  const total: Partes = new Map();
  for (const partes of listas) {
    for (const [id, valor] of partes) total.set(id, (total.get(id) ?? 0) + valor);
  }
  return total;
}
