import { ItemConciliado } from './conciliacao';
import { calcularDivisao, ratear, SO_MINHA, validarDivisao } from './divisao';
import { CATEGORIA_OUTROS, DefinicaoDivisao, Ref, Regra } from './modelos';
import { regraPara } from './regras';
import { normalizar } from './texto';

/** O que a pessoa mudou na pré-visualização, por item. */
export interface Ajuste {
  descricao?: string;
  categoriaId?: string;
  divisao?: DefinicaoDivisao;
  incluir?: boolean;
  destino?: Ref;
  /** "Não é a mesma compra": trata o palpite como item novo. */
  separar?: boolean;
}

/** Item pronto para a tela e para ser gravado. */
export interface ItemPrevia extends ItemConciliado {
  descricao: string;
  categoriaId: string;
  divisao: DefinicaoDivisao;
  incluir: boolean;
  /** Estorno ou IOF: acompanha a divisão da compra dele. */
  segueCompra: boolean;
  /** Total que está sendo dividido: a parcela vezes as que faltam. */
  totalDividido: number;
}

export interface ContextoPrevia {
  ajustes: ReadonlyMap<number, Ajuste>;
  regras: readonly Regra[];
  /** Última categoria usada para cada descrição do banco (texto normalizado). */
  categoriasAnteriores: ReadonlyMap<string, string>;
  /** Categorias que ainda existem. */
  categorias: ReadonlySet<string>;
}

/** Junta, nesta ordem de força: ajuste da pessoa, compra já existente, regra e histórico. */
export function montarPrevia(
  itens: readonly ItemConciliado[],
  contexto: ContextoPrevia,
): ItemPrevia[] {
  const previa = itens.map((item) => montarItem(item, contexto));
  return previa.map((item) => acompanharCompra(item, previa, contexto.ajustes.get(item.indice)));
}

function montarItem(original: ItemConciliado, contexto: ContextoPrevia): ItemPrevia {
  const ajuste = contexto.ajustes.get(original.indice) ?? {};
  const item: ItemConciliado =
    ajuste.separar && original.situacao === 'manual'
      ? { ...original, situacao: 'novo', existente: undefined }
      : original;

  const restantes = item.parcela ? item.parcela.total - item.parcela.numero + 1 : 1;
  const comuns = {
    ...item,
    destino: ajuste.destino ?? item.destino,
    incluir: ajuste.incluir ?? true,
    segueCompra: !!item.mae,
    totalDividido: Math.abs(item.valorCentavos) * restantes,
  };

  if (item.existente) {
    const { lancamento, compra } = item.existente;
    return {
      ...comuns,
      descricao: lancamento.descricao ?? compra?.descricao ?? item.base,
      categoriaId: lancamento.categoriaId ?? compra?.categoriaId ?? CATEGORIA_OUTROS,
      divisao: lancamento.divisao ?? compra?.divisao ?? SO_MINHA,
    };
  }

  const regra = regraPara(item.ofx.memo, contexto.regras);
  const sugerida = regra?.categoriaId ?? contexto.categoriasAnteriores.get(normalizar(item.base));
  return {
    ...comuns,
    descricao: ajuste.descricao?.trim() || regra?.novaDescricao || item.base,
    categoriaId:
      ajuste.categoriaId ??
      (sugerida && contexto.categorias.has(sugerida) ? sugerida : CATEGORIA_OUTROS),
    divisao: ajuste.divisao ?? regra?.divisaoPadrao ?? SO_MINHA,
  };
}

function acompanharCompra(
  item: ItemPrevia,
  previa: readonly ItemPrevia[],
  ajuste: Ajuste = {},
): ItemPrevia {
  if (!item.mae || item.existente) return item;
  const mae = 'compra' in item.mae ? item.mae.compra : previa[item.mae.indice];
  // Sem a compra, o estorno fica avulso.
  if ('incluir' in mae && !mae.incluir) return { ...item, mae: undefined, segueCompra: false };
  return {
    ...item,
    descricao:
      ajuste.descricao?.trim() ||
      (item.tipo === 'compra' ? `IOF de ${mae.descricao}` : `Estorno ${mae.descricao}`),
    categoriaId: mae.categoriaId,
    divisao: naMesmaProporcao(
      mae.divisao,
      'totalDividido' in mae ? mae.totalDividido : mae.valorTotalCentavos,
      item.totalDividido,
    ),
  };
}

/** Divisão em reais só serve para o total dela; em outro valor, vira a mesma proporção. */
export function naMesmaProporcao(
  divisao: DefinicaoDivisao,
  de: number,
  para: number,
): DefinicaoDivisao {
  if (divisao.modo !== 'valor' || !validarDivisao(de, divisao).ok) return divisao;
  const partes = ratear(para, calcularDivisao(de, divisao));
  return {
    modo: 'valor',
    participantes: [...partes].map(([pessoaId, valor]) => ({ pessoaId, valor })),
  };
}

/** Item que ainda vai mudar alguma coisa no app. */
export function temTrabalho(item: ItemPrevia): boolean {
  return item.incluir && item.situacao !== 'importado';
}

/** Primeiro problema que impede importar, se houver. */
export function problemaNaPrevia(itens: readonly ItemPrevia[]): ItemPrevia | undefined {
  return itens.find(
    (item) =>
      temTrabalho(item) &&
      item.tipo !== 'pagamento' &&
      !item.segueCompra &&
      !item.existente &&
      !validarDivisao(item.totalDividido, item.divisao).ok,
  );
}
