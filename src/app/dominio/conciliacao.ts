import { nomesParecidos, valorParecido } from './assinaturas';
import { refDaCompra } from './ciclo-fatura';
import { diasEntre, somarMeses } from './datas';
import { somar } from './dinheiro';
import { Cartao, Compra, DataISO, Fatura, Lancamento, Ref } from './modelos';
import { ExtratoOfx, LancamentoOfx } from './ofx-parser';
import { normalizar } from './texto';

/*
 * Conciliação: comparar o arquivo do banco com o que já está no app e decidir,
 * para cada item, se ele é novo ou se já existe de alguma forma.
 */

export interface Existente {
  lancamento: Lancamento;
  compra?: Compra;
}

export interface Parcela {
  numero: number;
  total: number;
}

export type TipoItem = 'compra' | 'estorno' | 'pagamento';

export type Situacao =
  | 'novo'
  /** Parcela ou assinatura que o app já esperava. */
  | 'prevista'
  /** Parece uma compra que a pessoa digitou à mão. */
  | 'manual'
  /** Já importado, mas o banco mudou o valor. */
  | 'valor-mudou'
  | 'importado';

/** Compra a que um estorno ou IOF pertence: outra linha do arquivo ou uma já salva. */
export type Mae = { indice: number } | { compra: Compra };

export interface ItemConciliado {
  /** Posição no arquivo. */
  indice: number;
  ofx: LancamentoOfx;
  tipo: TipoItem;
  situacao: Situacao;
  /** Descrição do banco sem o "Parcela 2/3". */
  base: string;
  parcela?: Parcela;
  data: DataISO;
  /** Com o sinal do app: compra positiva, estorno negativo. Pagamento é positivo. */
  valorCentavos: number;
  /** Fatura em que ele entra. */
  destino: Ref;
  existente?: Existente;
  mae?: Mae;
}

/** "Loja X - Parcela 2/3" → { base: 'Loja X', parcela: { numero: 2, total: 3 } } */
export function separarParcela(memo: string): { base: string; parcela?: Parcela } {
  const partes = /^(.*?)[\s-]*parcela\s+(\d{1,2})\s*\/\s*(\d{1,2})$/i.exec(memo);
  if (!partes) return { base: memo };
  const [, base, numero, total] = partes;
  const parcela = { numero: Number(numero), total: Number(total) };
  if (parcela.numero < 1 || parcela.numero > parcela.total) return { base: memo };
  return { base: base || memo, parcela };
}

/** Só o texto exato: "Estorno de pagamento (...)" é um crédito, não o pagamento da fatura. */
function ehPagamento({ memo, valorCentavos }: LancamentoOfx): boolean {
  return valorCentavos > 0 && normalizar(memo) === 'pagamento recebido';
}

/**
 * O FITID do Nubank não é único: uma compra e o seu IOF (ou o seu estorno)
 * dividem o mesmo código. Junto com a descrição, aí sim, identifica o item.
 */
function chaveDoBanco(fitId: string, memo: string): string {
  return `${fitId}|${normalizar(memo)}`;
}

/** Vencimento no nome do arquivo ("Nubank_2027-01-08.ofx") ou, sem ele, o fim do período. */
export function sugerirRef(
  extrato: ExtratoOfx,
  nomeArquivo: string,
  cartao: Pick<Cartao, 'diaFechamento' | 'diaVencimento'>,
  gravadas: readonly Fatura[],
): Ref {
  const noNome = /(20\d{2}-(?:0[1-9]|1[0-2]))-\d{2}/.exec(nomeArquivo);
  if (noNome) return noNome[1];
  if (extrato.fim) {
    // DTEND é o próprio dia do fechamento, que já pertence à fatura seguinte.
    const vespera = new Date(Date.parse(extrato.fim) - 86_400_000).toISOString().slice(0, 10);
    return refDaCompra(vespera, cartao, gravadas);
  }
  const datas = extrato.lancamentos.map((l) => l.data).sort();
  return refDaCompra(datas.at(-1)!, cartao, gravadas);
}

/**
 * Da segunda parcela em diante, o arquivo traz a data do início da fatura, não a
 * da compra. Os 8 primeiros dígitos do FITID parecem ser a hora da compra (em
 * segundos, base 16). Como isso não é documentado, só vale se o resultado cair
 * no mês em que a primeira parcela teria sido feita.
 */
export function dataDaCompra({ fitId, data }: LancamentoOfx, parcela?: Parcela): DataISO {
  if (!parcela || parcela.numero === 1 || !/^[\da-f]{8}-/i.test(fitId)) return data;
  const instante = Number.parseInt(fitId.slice(0, 8), 16) * 1000 - 3 * 3_600_000;
  const provavel = new Date(instante).toISOString().slice(0, 10);
  const dias = diasEntre(provavel, data);
  const meses = parcela.numero - 1;
  return dias >= (meses - 1) * 28 - 4 && dias <= meses * 31 + 4 ? provavel : data;
}

const DIAS_DE_FOLGA = 5;

export interface PedidoConciliacao {
  ofx: readonly LancamentoOfx[];
  /** Fatura do arquivo. */
  ref: Ref;
  /** Lançamentos do cartão nesta fatura e nas vizinhas, e todos com os FITIDs do arquivo. */
  existentes: readonly Existente[];
}

export function conciliar({ ofx, ref, existentes }: PedidoConciliacao): ItemConciliado[] {
  const usados = new Set<string>();
  const itens = ofx.map((lancamento, indice) => interpretar(lancamento, indice, ref));

  // Em passadas, da certeza para o palpite: um palpite nunca toma o lugar de uma certeza.
  for (const procurar of [acharImportado, acharPrevista, acharManual]) {
    for (const item of itens) {
      if (item.existente) continue;
      const livres = existentes.filter((e) => !usados.has(e.lancamento.id));
      const achado = procurar(item, livres, ref);
      if (!achado) continue;
      usados.add(achado.existente.lancamento.id);
      Object.assign(item, achado);
      // Já está em alguma fatura: continua nela.
      if (item.situacao === 'importado' || item.situacao === 'valor-mudou') {
        item.destino = achado.existente.lancamento.faturaRef;
      }
    }
  }
  for (const item of itens) item.mae = acharMae(item, itens, existentes);
  return itens;
}

function interpretar(ofx: LancamentoOfx, indice: number, ref: Ref): ItemConciliado {
  const { base, parcela } = separarParcela(ofx.memo);
  const comuns = { indice, ofx, situacao: 'novo' as const, base };
  if (ehPagamento(ofx)) {
    // O pagamento que aparece nesta fatura é o da anterior.
    const destino = somarMeses(ref, -1);
    return {
      ...comuns,
      tipo: 'pagamento',
      data: ofx.data,
      valorCentavos: ofx.valorCentavos,
      destino,
    };
  }
  const tipo = ofx.valorCentavos > 0 ? 'estorno' : 'compra';
  return {
    ...comuns,
    tipo,
    parcela: tipo === 'compra' ? parcela : undefined,
    data: dataDaCompra(ofx, tipo === 'compra' ? parcela : undefined),
    valorCentavos: -ofx.valorCentavos,
    destino: ref,
  };
}

type Achado = { situacao: Situacao; existente: Existente } | undefined;

/** Mesmo código e mesma descrição: é ele, mesmo que tenha sido renomeado no app. */
function acharImportado(item: ItemConciliado, livres: Existente[]): Achado {
  const chave = chaveDoBanco(item.ofx.fitId, item.ofx.memo);
  const existente = livres.find(
    ({ lancamento: l }) => l.fitId && chaveDoBanco(l.fitId, l.memo ?? '') === chave,
  );
  if (!existente) return undefined;
  const mesmoValor = existente.lancamento.valorCentavos === item.valorCentavos;
  return { existente, situacao: mesmoValor ? 'importado' : 'valor-mudou' };
}

/** Parcela ou assinatura que o app lançou sozinho, esperando o banco confirmar. */
function acharPrevista(item: ItemConciliado, livres: Existente[], ref: Ref): Achado {
  const { parcela } = item;
  const candidatos = livres.filter(({ lancamento, compra }) => {
    if (!compra?.memo || normalizar(compra.memo) !== normalizar(item.base)) return false;
    if (parcela) {
      return (
        ehParcela(lancamento, compra, parcela, ref) &&
        diferencaDeValor(lancamento, item) <= parcela.total
      );
    }
    return (
      ehAssinaturaEmAberto({ lancamento, compra }, ref) &&
      valorParecido(lancamento.valorCentavos, item.valorCentavos)
    );
  });
  const existente = maisProximo(candidatos, item);
  return existente && { situacao: 'prevista', existente };
}

/** Compra digitada à mão com o mesmo valor, na mesma época. É um palpite: a pessoa confirma. */
function acharManual(item: ItemConciliado, livres: Existente[], ref: Ref): Achado {
  const { parcela, tipo } = item;
  const candidatos = livres.filter(({ lancamento, compra }) => {
    if (lancamento.fitId || lancamento.tipo !== tipo || compra?.memo) return false;
    if (parcela) {
      return (
        ehParcela(lancamento, compra, parcela, ref) &&
        diferencaDeValor(lancamento, item) <= parcela.total
      );
    }
    if (tipo === 'compra' && compra?.parcelas !== 1) return false;
    const dias = Math.abs(diasEntre(dataDe({ lancamento, compra }), item.data));
    // Assinatura digitada à mão: o nome parecido basta, porque o preço varia.
    if (
      ehAssinaturaEmAberto({ lancamento, compra }, ref) &&
      nomesParecidos(compra!.descricao, item.base) &&
      valorParecido(lancamento.valorCentavos, item.valorCentavos)
    ) {
      return true;
    }
    return lancamento.valorCentavos === item.valorCentavos && dias <= DIAS_DE_FOLGA;
  });
  const existente = maisProximo(candidatos, item);
  return existente && { situacao: 'manual', existente };
}

function ehAssinaturaEmAberto({ lancamento, compra }: Existente, ref: Ref): boolean {
  return (
    !!compra?.assinaturaId &&
    !lancamento.fitId &&
    lancamento.tipo === 'compra' &&
    lancamento.faturaRef === ref
  );
}

function ehParcela(
  lancamento: Lancamento,
  compra: Compra | undefined,
  { numero, total }: Parcela,
  ref: Ref,
): boolean {
  return (
    !lancamento.fitId &&
    lancamento.tipo === 'compra' &&
    lancamento.faturaRef === ref &&
    lancamento.numeroParcela === numero &&
    compra?.parcelas === total
  );
}

/** Entre vários candidatos, o de valor mais parecido e, no empate, o de data mais próxima. */
function maisProximo(candidatos: Existente[], item: ItemConciliado): Existente | undefined {
  const distancia = (e: Existente) => Math.abs(diasEntre(dataDe(e), item.data));
  return [...candidatos].sort(
    (a, b) =>
      diferencaDeValor(a.lancamento, item) - diferencaDeValor(b.lancamento, item) ||
      distancia(a) - distancia(b),
  )[0];
}

function diferencaDeValor(lancamento: Lancamento, item: ItemConciliado): number {
  return Math.abs(lancamento.valorCentavos - item.valorCentavos);
}

function dataDe({ lancamento, compra }: Existente): DataISO {
  return lancamento.data ?? compra?.dataCompra ?? `${lancamento.faturaRef}-01`;
}

/** O mesmo FITID em duas linhas liga o estorno (ou o IOF) à compra dele. */
function acharMae(
  item: ItemConciliado,
  itens: readonly ItemConciliado[],
  existentes: readonly Existente[],
): Mae | undefined {
  const ehIof = item.tipo === 'compra' && /^iof\b/i.test(item.base);
  if (item.tipo !== 'estorno' && !ehIof) return undefined;

  const noArquivo = itens.find(
    (outro) =>
      outro !== item &&
      outro.tipo === 'compra' &&
      outro.ofx.fitId === item.ofx.fitId &&
      !/^iof\b/i.test(outro.base),
  );
  // Se a compra já existe no app, é a ela que o item se liga.
  if (noArquivo?.existente?.compra) return { compra: noArquivo.existente.compra };
  if (noArquivo) return { indice: noArquivo.indice };
  const salva = existentes.find(
    ({ lancamento }) => lancamento.tipo === 'compra' && lancamento.fitId === item.ofx.fitId,
  );
  return salva?.compra && { compra: salva.compra };
}

// ------------------------------------------------------------ conferência

export interface Conferencia {
  /** Soma dos itens do arquivo que ficam nesta fatura. */
  soma: number;
  /** Total que o banco informou (LEDGERBAL), positivo. */
  totalBanco?: number;
  /** Banco menos soma. */
  diferenca: number;
}

type ItemSomavel = Pick<ItemConciliado, 'tipo' | 'valorCentavos' | 'destino'>;

export function conferirTotal(
  itens: readonly ItemSomavel[],
  ref: Ref,
  saldoCentavos?: number,
): Conferencia {
  const soma = somar(
    itens
      .filter((item) => item.tipo !== 'pagamento' && item.destino === ref)
      .map((item) => item.valorCentavos),
  );
  if (saldoCentavos === undefined) return { soma, diferenca: 0 };
  return { soma, totalBanco: -saldoCentavos, diferenca: -saldoCentavos - soma };
}

const MAXIMO_DE_CREDITOS = 12;

/**
 * Créditos que chegam antes do pagamento costumam abater a fatura anterior. O
 * arquivo os lista, mas o total do banco não os conta. Se a diferença for
 * exatamente a soma de um grupo de créditos, devolve quais são.
 */
export function creditosDaFaturaAnterior(
  itens: readonly ItemConciliado[],
  ref: Ref,
  saldoCentavos?: number,
): number[] {
  const { diferenca } = conferirTotal(itens, ref, saldoCentavos);
  const creditos = itens.filter(
    (item) => item.tipo === 'estorno' && item.destino === ref && item.situacao === 'novo',
  );
  if (diferenca <= 0 || creditos.length === 0) return [];
  const fecha = (grupo: ItemConciliado[]) =>
    -somar(grupo.map((item) => item.valorCentavos)) === diferenca;

  // Primeiro o caso mais provável: todos os que vieram até o dia do pagamento.
  const pagamento = itens.find((item) => item.tipo === 'pagamento');
  if (pagamento) {
    const antes = creditos.filter((item) => item.data <= pagamento.data);
    if (fecha(antes)) return antes.map((item) => item.indice);
  }

  // Senão, procura um grupo que feche. Se houver mais de um, não dá para saber qual é.
  if (creditos.length > MAXIMO_DE_CREDITOS) return [];
  const grupos: ItemConciliado[][] = [];
  for (let escolha = 1; escolha < 1 << creditos.length; escolha++) {
    const grupo = creditos.filter((_, i) => escolha & (1 << i));
    if (fecha(grupo)) grupos.push(grupo);
  }
  return grupos.length === 1 ? grupos[0].map((item) => item.indice) : [];
}

/**
 * Lançamentos da fatura que o arquivo não trouxe. Com a fatura ainda aberta, só
 * estranha os que já tinham vindo do banco; depois de fechada, qualquer um.
 */
export function ausentesNoArquivo(
  itens: readonly ItemConciliado[],
  existentes: readonly Existente[],
  ref: Ref,
  fechada: boolean,
): Existente[] {
  const achados = new Set(itens.flatMap((item) => item.existente?.lancamento.id ?? []));
  return existentes.filter(
    ({ lancamento }) =>
      lancamento.faturaRef === ref &&
      lancamento.tipo !== 'pagamento' &&
      !achados.has(lancamento.id) &&
      (fechada || !!lancamento.fitId),
  );
}
