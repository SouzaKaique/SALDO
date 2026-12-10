export const VERSAO_BACKUP = 3;
export const TABELAS = [
  'cartoes',
  'pessoas',
  'categorias',
  'compras',
  'lancamentos',
  'divisoes',
  'recebimentos',
  'rendas',
  'gastosFixos',
  'faturas',
  'config',
  'regras',
  'importacoes',
  'assinaturas',
] as const;
export type NomeTabela = (typeof TABELAS)[number];

/** Versão do backup em que cada tabela nova apareceu. As outras existem desde a 1. */
const DESDE: Partial<Record<NomeTabela, number>> = {
  regras: 2,
  importacoes: 2,
  assinaturas: 3,
};

type Linha = Record<string, unknown>;

export interface Backup {
  app: 'saldo';
  versao: number;
  exportadoEm: string;
  /** Backups antigos podem não ter as tabelas mais novas. */
  dados: Record<NomeTabela, Linha[]>;
}

const CAMPO_CENTAVOS: Partial<Record<NomeTabela, string>> = {
  compras: 'valorTotalCentavos',
  lancamentos: 'valorCentavos',
  divisoes: 'valorCentavos',
  recebimentos: 'valorCentavos',
  rendas: 'valorCentavos',
  gastosFixos: 'valorCentavos',
  assinaturas: 'valorCentavos',
};

/** Confere o arquivo antes de apagar qualquer coisa. Lança erro com texto para a tela. */
export function lerBackup(texto: string): Backup {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    throw new Error('O arquivo não é um JSON válido.');
  }
  if (!ehObjeto(bruto) || bruto['app'] !== 'saldo' || !ehObjeto(bruto['dados'])) {
    throw new Error('Este arquivo não é um backup do Saldo.');
  }
  if (typeof bruto['versao'] !== 'number' || bruto['versao'] > VERSAO_BACKUP) {
    throw new Error('Este backup foi feito por uma versão mais nova do Saldo.');
  }
  for (const tabela of TABELAS) {
    if (bruto['versao'] < (DESDE[tabela] ?? 1)) continue;
    const linhas = bruto['dados'][tabela];
    if (!Array.isArray(linhas)) throw new Error(`O backup está incompleto: falta "${tabela}".`);
    for (const linha of linhas) conferirLinha(tabela, linha);
  }
  const backup = bruto as unknown as Backup;
  conferirSomas(backup.dados);
  return backup;
}

function conferirLinha(tabela: NomeTabela, linha: unknown): void {
  const chave = tabela === 'faturas' ? 'ref' : 'id';
  const campo = CAMPO_CENTAVOS[tabela];
  if (
    !ehObjeto(linha) ||
    typeof linha[chave] !== 'string' ||
    (campo && !Number.isSafeInteger(linha[campo]))
  ) {
    throw new Error(`O backup tem um registro inválido em "${tabela}".`);
  }
}

/** A divisão de cada lançamento precisa somar o valor dele. */
function conferirSomas(dados: Backup['dados']): void {
  const somas = new Map<unknown, number>();
  for (const divisao of dados.divisoes) {
    const id = divisao['lancamentoId'];
    somas.set(id, (somas.get(id) ?? 0) + (divisao['valorCentavos'] as number));
  }
  for (const lancamento of dados.lancamentos) {
    if (lancamento['tipo'] === 'pagamento') continue;
    if ((somas.get(lancamento['id']) ?? 0) !== lancamento['valorCentavos']) {
      throw new Error('O backup tem uma compra cuja divisão não fecha com o valor.');
    }
  }
}

function ehObjeto(valor: unknown): valor is Linha {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}
