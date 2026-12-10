import { Partes } from './divisao';

export interface Comparacao {
  atual: number;
  anterior: number;
  diferenca: number;
  /** Décimos de porcento; `null` quando o mês anterior é zero ou negativo. */
  variacao: number | null;
}

export function comparar(atual: number, anterior: number): Comparacao {
  const diferenca = atual - anterior;
  return {
    atual,
    anterior,
    diferenca,
    variacao: anterior > 0 ? Math.round((diferenca * 1000) / anterior) : null,
  };
}

export interface CategoriaComparada extends Comparacao {
  id: string;
  /** Tamanho da barra, de 0 a 1, em relação à maior categoria do mês. */
  fracao: number;
}

/** Categorias dos dois meses, da que mais gastou agora para a que menos gastou. */
export function compararCategorias(atual: Partes, anterior: Partes): CategoriaComparada[] {
  const ids = new Set([...atual.keys(), ...anterior.keys()]);
  const maior = Math.max(...atual.values(), 1);
  return [...ids]
    .map((id) => {
      const comparacao = comparar(atual.get(id) ?? 0, anterior.get(id) ?? 0);
      return { id, ...comparacao, fracao: Math.max(comparacao.atual, 0) / maior };
    })
    .filter((categoria) => categoria.atual !== 0 || categoria.anterior !== 0)
    .sort((a, b) => b.atual - a.atual || b.anterior - a.anterior);
}
