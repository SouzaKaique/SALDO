import { DataISO } from './modelos';

/** Uma transação do arquivo, com o sinal do banco: compra negativa, crédito positivo. */
export interface LancamentoOfx {
  fitId: string;
  data: DataISO;
  valorCentavos: number;
  memo: string;
}

export interface ExtratoOfx {
  lancamentos: LancamentoOfx[];
  inicio?: DataISO;
  fim?: DataISO;
  /** LEDGERBAL: negativo quando há fatura a pagar. */
  saldoCentavos?: number;
}

/**
 * Bytes → texto. O Nubank declara Windows-1252 no cabeçalho, mas grava em
 * UTF-8, então o cabeçalho não é confiável. UTF-8 tem regras rígidas: se o
 * arquivo inteiro passa nelas, é UTF-8. Se não passa, é Windows-1252 (que no
 * navegador também cobre ISO-8859-1).
 */
export function decodificarOfx(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** Lê OFX 1.x (SGML, com ou sem fechamento nas tags) e 2.x (XML). */
export function lerOfx(texto: string): ExtratoOfx {
  if (!/<OFX[\s>]/i.test(texto)) throw new Error('Este arquivo não é um OFX.');
  if (!/<CREDITCARDMSGSRSV1[\s>]/i.test(texto)) {
    throw new Error(
      'Este OFX não é de cartão de crédito. Exporte a fatura, não o extrato da conta.',
    );
  }

  const extrato: ExtratoOfx = { lancamentos: [] };
  let transacao: Map<string, string> | null = null;

  for (const { tag, fecha, valor } of percorrerTags(texto)) {
    if (tag === 'STMTTRN') {
      if (transacao) extrato.lancamentos.push(montarLancamento(transacao));
      transacao = fecha ? null : new Map();
    } else if (fecha || !valor) {
      continue;
    } else if (transacao) {
      transacao.set(tag, valor);
    } else if (tag === 'DTSTART') extrato.inicio = lerData(valor);
    else if (tag === 'DTEND') extrato.fim = lerData(valor);
    else if (tag === 'BALAMT') extrato.saldoCentavos ??= valorParaCentavos(valor);
  }
  if (extrato.lancamentos.length === 0) throw new Error('Este OFX não tem nenhum lançamento.');
  return extrato;
}

interface Tag {
  tag: string;
  fecha: boolean;
  /** Texto entre esta tag e a próxima: serve para tags com e sem fechamento. */
  valor: string;
}

function* percorrerTags(texto: string): Generator<Tag> {
  const semCdata = texto.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, dentro: string) =>
    dentro.replace(/&/g, '&amp;').replace(/</g, '&lt;'),
  );
  for (const [, barra, nome, valor] of semCdata.matchAll(/<(\/?)([A-Z][\w.]*)[^>]*>([^<]*)/gi)) {
    yield { tag: nome.toUpperCase(), fecha: barra === '/', valor: lerTexto(valor) };
  }
}

const ENTIDADES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function lerTexto(bruto: string): string {
  return bruto
    .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (inteiro, decimal, hexa, nome) => {
      if (nome) return ENTIDADES[nome.toLowerCase()] ?? inteiro;
      return String.fromCodePoint(decimal ? Number(decimal) : Number.parseInt(hexa, 16));
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function montarLancamento(campos: Map<string, string>): LancamentoOfx {
  const fitId = campos.get('FITID');
  const data = campos.get('DTPOSTED');
  const valor = campos.get('TRNAMT');
  if (!fitId || !data || !valor) {
    throw new Error('O arquivo tem um lançamento incompleto. Tente exportar de novo.');
  }
  return {
    fitId,
    data: lerData(data),
    valorCentavos: valorParaCentavos(valor),
    memo: campos.get('MEMO') ?? campos.get('NAME') ?? 'Sem descrição',
  };
}

/** "-1372.76" → -137276. Trabalha com o texto: 1372.76 * 100 em float dá 137275.99. */
export function valorParaCentavos(texto: string): number {
  const partes = /^([+-]?)(\d+)(?:[.,](\d{1,2})0*)?$/.exec(texto.trim());
  if (!partes) throw new Error(`Valor que não consegui ler no arquivo: "${texto}".`);
  const [, sinal, reais, centavos = ''] = partes;
  const total = Number(reais) * 100 + Number(centavos.padEnd(2, '0'));
  return sinal === '-' ? -total : total;
}

const FUSO_BRASILIA = -3;

/**
 * "20261210000000[-3:BRT]" → "2026-12-10". Se vier em outro fuso (por exemplo
 * [0:GMT]), converte para Brasília antes de descartar a hora.
 */
export function lerData(texto: string): DataISO {
  const partes =
    /^(\d{4})(\d{2})(\d{2})(?:(\d{2})(\d{2})\d{0,2}(?:\.\d+)?)?(?:\[([+-]?\d+)[^\]]*\])?/.exec(
      texto.trim(),
    );
  if (!partes) throw new Error(`Data que não consegui ler no arquivo: "${texto}".`);
  const [, ano, mes, dia, hora, minuto, fuso] = partes;
  if (!hora || fuso === undefined) return `${ano}-${mes}-${dia}`;
  const horas = Number(hora) - Number(fuso) + FUSO_BRASILIA;
  return new Date(Date.UTC(+ano, +mes - 1, +dia, horas, +minuto)).toISOString().slice(0, 10);
}
