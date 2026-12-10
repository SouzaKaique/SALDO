import { formatarDiaMes, formatarRef } from './datas';
import { formatarBRL, somar } from './dinheiro';
import { DataISO, Ref } from './modelos';

export interface ItemCobranca {
  descricao: string;
  data: DataISO;
  /** Parte da pessoa; negativo em estornos. */
  valorCentavos: number;
  /** "2/3", só em compras parceladas. */
  parcela?: string;
}

export interface DadosCobranca {
  nome: string;
  ref: Ref;
  itens: readonly ItemCobranca[];
  pago: number;
  pendente: number;
  /** Faturas mais antigas que ainda não foram quitadas. */
  anteriores: readonly { ref: Ref; pendente: number }[];
  chavePix?: string;
}

/** Texto pronto para mandar à pessoa. */
export function montarCobranca(dados: DadosCobranca): string {
  const { nome, ref, itens, pago, pendente, anteriores, chavePix } = dados;
  const total = somar(itens.map((item) => item.valorCentavos));
  const lista = itens.map(descreverItem).join(', ');

  const frases = [
    `Oi, ${nome}! Sua parte da fatura de ${formatarRef(ref)} ficou ${reais(total)}: ${lista}.`,
  ];
  if (pago > 0) frases.push(`Já recebi ${reais(pago)}, faltam ${reais(pendente)}.`);
  for (const anterior of anteriores) {
    frases.push(`De ${formatarRef(anterior.ref)} ainda faltam ${reais(anterior.pendente)}.`);
  }
  if (anteriores.length > 0) {
    const tudo = pendente + somar(anteriores.map((anterior) => anterior.pendente));
    frases.push(`No total, ${reais(tudo)}.`);
  }
  if (chavePix?.trim()) frases.push(`Pix: ${chavePix.trim()}`);
  return frases.join(' ');
}

function descreverItem({ descricao, data, parcela, valorCentavos }: ItemCobranca): string {
  const detalhe = parcela ? `, parcela ${parcela}` : '';
  return `${descricao} ${formatarDiaMes(data)}${detalhe} (${reais(valorCentavos)})`;
}

/** Espaço comum no lugar do espaço especial do Intl, que alguns teclados estranham. */
function reais(centavos: number): string {
  return formatarBRL(centavos).replace(/ /g, ' ');
}

/**
 * Número no formato que o wa.me pede: só dígitos, com o 55 do Brasil.
 * Devolve vazio se não parecer um telefone completo.
 */
export function telefoneInternacional(telefone = ''): string {
  const internacional = telefone.trim().startsWith('+');
  const digitos = telefone.replace(/\D/g, '').replace(/^0+/, '');
  if (internacional) return digitos.length >= 8 ? digitos : '';
  // DDD + 8 ou 9 dígitos. Com 12 ou 13, o 55 já foi digitado.
  if (digitos.length === 10 || digitos.length === 11) return `55${digitos}`;
  return /^55\d{10,11}$/.test(digitos) ? digitos : '';
}

/** Sem telefone, o WhatsApp abre pedindo para escolher o contato. */
export function linkWhatsApp(texto: string, telefone?: string): string {
  return `https://wa.me/${telefoneInternacional(telefone)}?text=${encodeURIComponent(texto)}`;
}
