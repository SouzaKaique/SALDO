import { refDaCompra } from '../dominio/ciclo-fatura';
import { criarVagas, montarDivisoes, montarLancamentos, Vaga } from '../dominio/compras';
import { somar } from '../dominio/dinheiro';
import { calcularDivisao, Partes, ratear, SO_MINHA, validarDivisao } from '../dominio/divisao';
import {
  Cartao,
  CATEGORIA_OUTROS,
  Compra,
  DataISO,
  DefinicaoDivisao,
  Divisao,
  EU,
  Lancamento,
  Ref,
} from '../dominio/modelos';
import { db } from './banco';
import { faturasDoCartao, garantirFatura } from './faturas.repo';
import { novoId } from './ids';

/** Toda ação que pode ser desfeita devolve uma função que restaura o estado anterior. */
export type Desfazer = () => Promise<void>;
export type DadosCompra = Omit<Compra, 'id'>;

export interface DadosEstorno {
  cartaoId: string;
  /** Positivo; é gravado como negativo. */
  valorCentavos: number;
  data: DataISO;
  descricao: string;
  categoriaId: string;
  /** Com compra vinculada, a divisão segue a da compra. */
  compraId?: string;
  divisao?: DefinicaoDivisao;
}

const TABELAS = [db.compras, db.lancamentos, db.divisoes, db.faturas, db.cartoes];

// ------------------------------------------------------------ foto e desfazer

type Alvo = { compraId: string } | { lancamentoId: string };

interface Foto {
  compra?: Compra;
  lancamentos: Lancamento[];
  divisoes: Divisao[];
}

async function fotografar(alvo: Alvo): Promise<Foto> {
  const compra = 'compraId' in alvo ? await db.compras.get(alvo.compraId) : undefined;
  const lancamentos =
    'compraId' in alvo
      ? await db.lancamentos.where('compraId').equals(alvo.compraId).toArray()
      : await db.lancamentos.where('id').equals(alvo.lancamentoId).toArray();
  const ids = lancamentos.map((l) => l.id);
  const divisoes = await db.divisoes.where('lancamentoId').anyOf(ids).toArray();
  return { compra, lancamentos, divisoes };
}

async function apagar(foto: Foto): Promise<void> {
  if (foto.compra) await db.compras.delete(foto.compra.id);
  await db.lancamentos.bulkDelete(foto.lancamentos.map((l) => l.id));
  await db.divisoes.bulkDelete(foto.divisoes.map((d) => d.id));
}

/** Executa a ação numa transação e guarda como tudo estava antes. */
async function comDesfazer(alvo: Alvo, acao: (antes: Foto) => Promise<void>): Promise<Desfazer> {
  const antes = await db.transaction('rw', TABELAS, async () => {
    const foto = await fotografar(alvo);
    await acao(foto);
    return foto;
  });
  return () =>
    db.transaction('rw', TABELAS, async () => {
      await apagar(await fotografar(alvo));
      if (antes.compra) await db.compras.put(antes.compra);
      await db.lancamentos.bulkPut(antes.lancamentos);
      await db.divisoes.bulkPut(antes.divisoes);
    });
}

// ------------------------------------------------------------ compras

/** Cria a compra ou, se o id já existir, regrava ela e todas as parcelas. */
export async function salvarCompra(dados: DadosCompra, id = novoId()): Promise<Desfazer> {
  exigirDivisaoValida(dados.valorTotalCentavos, dados.divisao);
  return comDesfazer({ compraId: id }, async (antes) => {
    const { memo, assinaturaId } = antes.compra ?? {};
    const compra: Compra = {
      // O formulário não conhece estes campos; sem isto, editar apagaria o vínculo.
      ...(memo ? { memo } : {}),
      ...(assinaturaId ? { assinaturaId } : {}),
      ...dados,
      recorrente: !!(dados.assinaturaId ?? assinaturaId),
      id,
    };
    const vagas = await definirVagas(compra, antes);
    const linhas = montarLancamentos(compra, vagas);

    const antigas = antes.lancamentos.filter((l) => l.tipo === 'compra').map((l) => l.id);
    await db.lancamentos.bulkDelete(antigas);
    await db.divisoes.where('lancamentoId').anyOf(antigas).delete();

    await db.compras.put(compra);
    await db.lancamentos.bulkPut(linhas.lancamentos);
    await db.divisoes.bulkPut(linhas.divisoes);
    await recalcularEstornos(id);
  });
}

/** Mantém fatura, id e valor das parcelas quando só mudou a divisão ou a descrição. */
async function definirVagas(compra: Compra, antes: Foto): Promise<Vaga[]> {
  const antigas = antes.lancamentos
    .filter((l) => l.tipo === 'compra')
    .sort((a, b) => a.numeroParcela - b.numeroParcela);
  // Se veio do banco, quem diz a fatura é o banco, não a data.
  const veioDoBanco = antigas.some((l) => l.fitId);
  const mesmoCalendario =
    antigas.length > 0 &&
    (veioDoBanco || antes.compra?.dataCompra === compra.dataCompra) &&
    antes.compra?.cartaoId === compra.cartaoId &&
    antes.compra.parcelas === compra.parcelas;

  if (mesmoCalendario) {
    const mesmoTotal = somar(antigas.map((l) => l.valorCentavos)) === compra.valorTotalCentavos;
    return antigas.map((l) => ({
      numero: l.numeroParcela,
      ref: l.faturaRef,
      id: l.id,
      fitId: l.fitId,
      memo: l.memo,
      valor: mesmoTotal ? l.valorCentavos : undefined,
    }));
  }

  const cartao = await exigirCartao(compra.cartaoId);
  const refInicial = refDaCompra(compra.dataCompra, cartao, await faturasDoCartao(cartao.id));
  const vagas = criarVagas(compra.parcelas, refInicial, novoId).map((vaga) => {
    const antiga = antigas.find((l) => l.numeroParcela === vaga.numero);
    return antiga ? { ...vaga, id: antiga.id, fitId: antiga.fitId, memo: antiga.memo } : vaga;
  });
  for (const vaga of vagas) await garantirFatura(cartao, vaga.ref);
  return vagas;
}

/** Troca a divisão da compra inteira (todas as parcelas). */
export async function dividirCompra(
  compraId: string,
  divisao: DefinicaoDivisao,
): Promise<Desfazer> {
  const compra = await db.compras.get(compraId);
  if (!compra) throw new Error('Compra não encontrada.');
  return salvarCompra({ ...compra, divisao }, compraId);
}

/** Muda valor e divisão de uma única linha, sem mexer nas outras parcelas. */
export async function editarLancamento(
  lancamentoId: string,
  mudanca: { valorCentavos: number; divisao: DefinicaoDivisao },
): Promise<Desfazer> {
  exigirDivisaoValida(Math.abs(mudanca.valorCentavos), mudanca.divisao);
  const lancamento = await exigirLancamento(lancamentoId);
  return comDesfazer(alvoDe(lancamento), async () => {
    const novo: Lancamento = { ...lancamento, ...mudanca };
    await db.lancamentos.put(novo);
    await trocarDivisoes(novo, partesDe(novo.valorCentavos, mudanca.divisao));
    await acertarCompra(lancamento.compraId);
  });
}

/** Exclui só esta parcela (ou este estorno). */
export async function excluirLancamento(lancamentoId: string): Promise<Desfazer> {
  const lancamento = await exigirLancamento(lancamentoId);
  return comDesfazer(alvoDe(lancamento), async () => {
    await db.lancamentos.delete(lancamentoId);
    await db.divisoes.where('lancamentoId').equals(lancamentoId).delete();
    await acertarCompra(lancamento.compraId);
  });
}

/** Exclui a compra com todas as parcelas e os estornos ligados a ela. */
export function excluirCompra(compraId: string): Promise<Desfazer> {
  return comDesfazer({ compraId }, apagar);
}

// ------------------------------------------------------------ estornos

export async function salvarEstorno(dados: DadosEstorno, id = novoId()): Promise<Desfazer> {
  const { valorCentavos, compraId, divisao = SO_MINHA } = dados;
  exigirDivisaoValida(valorCentavos, compraId ? SO_MINHA : divisao);

  return comDesfazer({ lancamentoId: id }, async () => {
    const cartao = await exigirCartao(dados.cartaoId);
    const antigo = await db.lancamentos.get(id);
    const ref = antigo?.fitId
      ? antigo.faturaRef // veio do banco: a fatura é a que ele disse
      : refDaCompra(dados.data, cartao, await faturasDoCartao(cartao.id));
    await garantirFatura(cartao, ref);
    const estorno: Lancamento = {
      id,
      cartaoId: cartao.id,
      faturaRef: ref,
      tipo: 'estorno',
      numeroParcela: 1,
      valorCentavos: -valorCentavos,
      descricao: dados.descricao,
      data: dados.data,
      categoriaId: dados.categoriaId,
      ...(antigo?.fitId ? { fitId: antigo.fitId, memo: antigo.memo } : {}),
      ...(compraId ? { compraId } : { divisao }),
    };
    await db.lancamentos.put(estorno);
    if (compraId) await recalcularEstornos(compraId);
    else await trocarDivisoes(estorno, partesDe(estorno.valorCentavos, divisao));
  });
}

/** Divisão de um valor que pode ser negativo: os campos da tela são sempre positivos. */
export function partesDe(valor: number, divisao: DefinicaoDivisao): Partes {
  const partes = calcularDivisao(Math.abs(valor), divisao);
  return valor < 0 ? new Map([...partes].map(([id, parte]) => [id, -parte])) : partes;
}

/** Estorno vinculado acompanha a proporção atual da compra. */
export async function recalcularEstornos(compraId: string): Promise<void> {
  const linhas = await db.lancamentos.where('compraId').equals(compraId).toArray();
  const estornos = linhas.filter((l) => l.tipo === 'estorno');
  if (estornos.length === 0) return;

  const parcelas = linhas.filter((l) => l.tipo === 'compra').map((l) => l.id);
  const pesos: Partes = new Map();
  for (const d of await db.divisoes.where('lancamentoId').anyOf(parcelas).toArray()) {
    pesos.set(d.pessoaId, (pesos.get(d.pessoaId) ?? 0) + d.valorCentavos);
  }
  for (const estorno of estornos) {
    await trocarDivisoes(estorno, ratear(estorno.valorCentavos, pesos));
  }
}

// ------------------------------------------------------------ leitura

/** Linha pronta para a tela: lançamento + compra + quanto cada um paga. */
export interface ItemFatura {
  lancamento: Lancamento;
  compra?: Compra;
  descricao: string;
  data: DataISO;
  categoriaId: string;
  partes: Partes;
  minhaParte: number;
}

export async function itensDaFatura(ref: Ref, cartaoId?: string): Promise<ItemFatura[]> {
  const lancamentos = cartaoId
    ? await db.lancamentos.where('[cartaoId+faturaRef]').equals([cartaoId, ref]).toArray()
    : await db.lancamentos.where('faturaRef').equals(ref).toArray();
  return montarItens(lancamentos);
}

/** Divisões das faturas de um período, pelo índice `faturaRef`. */
export function divisoesEntre(de: Ref, ate: Ref): Promise<Divisao[]> {
  return db.divisoes.where('faturaRef').between(de, ate, true, true).toArray();
}

/** Tudo em que a pessoa participa: compras divididas, anuladas e estornos. */
export async function itensDaPessoa(pessoaId: string): Promise<ItemFatura[]> {
  const divisoes = await db.divisoes.where('pessoaId').equals(pessoaId).toArray();
  const lancamentos = await db.lancamentos.bulkGet(divisoes.map((d) => d.lancamentoId));
  return montarItens(lancamentos.filter((l) => l !== undefined));
}

export async function montarItens(lancamentos: Lancamento[]): Promise<ItemFatura[]> {
  const idsCompra = [...new Set(lancamentos.flatMap((l) => l.compraId ?? []))];
  const idsLancamento = lancamentos.map((l) => l.id);
  const [compras, divisoes] = await Promise.all([
    db.compras.bulkGet(idsCompra),
    db.divisoes.where('lancamentoId').anyOf(idsLancamento).toArray(),
  ]);
  const compraPorId = new Map(compras.flatMap((c) => (c ? [[c.id, c] as const] : [])));
  const partesPorLancamento = new Map<string, Partes>();
  for (const d of divisoes) {
    const partes: Partes = partesPorLancamento.get(d.lancamentoId) ?? new Map();
    partesPorLancamento.set(d.lancamentoId, partes.set(d.pessoaId, d.valorCentavos));
  }

  return lancamentos
    .filter((lancamento) => lancamento.tipo !== 'pagamento')
    .map((lancamento): ItemFatura => {
      const compra = lancamento.compraId ? compraPorId.get(lancamento.compraId) : undefined;
      const partes: Partes = partesPorLancamento.get(lancamento.id) ?? new Map();
      return {
        lancamento,
        compra,
        descricao: lancamento.descricao ?? compra?.descricao ?? 'Sem descrição',
        data: lancamento.data ?? compra?.dataCompra ?? `${lancamento.faturaRef}-01`,
        categoriaId: lancamento.categoriaId ?? compra?.categoriaId ?? CATEGORIA_OUTROS,
        partes,
        minhaParte: partes.get(EU) ?? 0,
      };
    })
    .sort((a, b) => b.data.localeCompare(a.data) || a.descricao.localeCompare(b.descricao));
}

/** Últimas compras cuja descrição começa com o texto, uma por descrição. */
export async function sugerirCompras(inicio: string, limite = 4): Promise<Compra[]> {
  const texto = inicio.trim();
  if (texto.length < 2) return [];
  const encontradas = await db.compras.where('descricao').startsWithIgnoreCase(texto).toArray();
  const porDescricao = new Map<string, Compra>();
  for (const compra of encontradas.sort((a, b) => b.dataCompra.localeCompare(a.dataCompra))) {
    const chave = compra.descricao.toLocaleLowerCase('pt-BR');
    if (!porDescricao.has(chave)) porDescricao.set(chave, compra);
  }
  return [...porDescricao.values()].slice(0, limite);
}

/** Limite tomado: tudo que ainda vai ser cobrado, incluindo parcelas futuras. */
export async function limiteUsado(cartaoId: string, desde: Ref): Promise<number> {
  const [lancamentos, faturas] = await Promise.all([
    db.lancamentos
      .where('[cartaoId+faturaRef]')
      .between([cartaoId, desde], [cartaoId, '￿'])
      .toArray(),
    faturasDoCartao(cartaoId),
  ]);
  const pagas = new Set(faturas.filter((f) => f.pagaEm).map((f) => f.ref));
  return somar(
    lancamentos
      .filter((l) => l.tipo !== 'pagamento' && !pagas.has(l.faturaRef))
      .map((l) => l.valorCentavos),
  );
}

// ------------------------------------------------------------ apoio

function alvoDe({ id, compraId }: Lancamento): Alvo {
  return compraId ? { compraId } : { lancamentoId: id };
}

export async function trocarDivisoes(lancamento: Lancamento, partes: Partes): Promise<void> {
  await db.divisoes.where('lancamentoId').equals(lancamento.id).delete();
  await db.divisoes.bulkPut(montarDivisoes(lancamento, partes));
}

/** Depois de mexer numa parcela: total da compra = soma do que restou. */
export async function acertarCompra(compraId: string | undefined): Promise<void> {
  if (!compraId) return;
  const linhas = await db.lancamentos.where('compraId').equals(compraId).toArray();
  const parcelas = linhas.filter((l) => l.tipo === 'compra');
  if (parcelas.length === 0) return apagar(await fotografar({ compraId }));
  const valorTotalCentavos = somar(parcelas.map((l) => l.valorCentavos));
  await db.compras.update(compraId, { valorTotalCentavos });
  await recalcularEstornos(compraId);
}

function exigirDivisaoValida(total: number, divisao: DefinicaoDivisao): void {
  if (!Number.isSafeInteger(total) || total <= 0) throw new Error('Informe um valor.');
  if (!validarDivisao(total, divisao).ok) throw new Error('A divisão não fecha com o total.');
}

export async function exigirCartao(id: string): Promise<Cartao> {
  const cartao = await db.cartoes.get(id);
  if (!cartao) throw new Error('Cartão não encontrado.');
  return cartao;
}

async function exigirLancamento(id: string): Promise<Lancamento> {
  const lancamento = await db.lancamentos.get(id);
  if (!lancamento) throw new Error('Lançamento não encontrado.');
  return lancamento;
}
