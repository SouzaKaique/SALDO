/** Id fixo da pessoa dona do app. */
export const EU = 'eu';
/** Categoria que sempre existe e recebe as compras de categorias excluídas. */
export const CATEGORIA_OUTROS = 'outros';

/** Data no formato AAAA-MM-DD. Como texto, ordena e compara sem problemas de fuso. */
export type DataISO = string;
/** Mês no formato AAAA-MM. A fatura é identificada pelo mês de vencimento. */
export type Ref = string;

export interface Cartao {
  id: string;
  nome: string;
  bandeira: string;
  /** 0 = limite não informado. */
  limiteCentavos: number;
  diaFechamento: number;
  diaVencimento: number;
  cor: string;
}

export interface Pessoa {
  id: string;
  nome: string;
  apelido?: string;
  telefone?: string;
  cor: string;
}

export interface Categoria {
  id: string;
  nome: string;
  icone: string;
  cor: string;
  limiteMensalCentavos?: number;
}

export type ModoDivisao = 'minha' | 'anulada' | 'igual' | 'porcentagem' | 'valor';

export interface Participante {
  pessoaId: string;
  /**
   * Modo 'porcentagem': centésimos de % (50% = 5000).
   * Modo 'valor': centavos. Nos outros modos não é usado.
   */
  valor?: number;
}

/** O que você escolheu na tela. Os centavos de cada um ficam em `Divisao`. */
export interface DefinicaoDivisao {
  modo: ModoDivisao;
  participantes: Participante[];
}

export interface Compra {
  id: string;
  cartaoId: string;
  descricao: string;
  valorTotalCentavos: number;
  dataCompra: DataISO;
  categoriaId: string;
  parcelas: number;
  recorrente: boolean;
  observacao?: string;
  divisao: DefinicaoDivisao;
  /** Nome que o banco usa, sem o "Parcela 2/3". Só em compras que vieram do OFX. */
  memo?: string;
  /** Cobrança mensal que gerou esta compra. */
  assinaturaId?: string;
}

/** Compra que se repete todo mês. O app lança uma `Compra` por fatura a partir dela. */
export interface Assinatura {
  id: string;
  cartaoId: string;
  descricao: string;
  valorCentavos: number;
  categoriaId: string;
  divisao: DefinicaoDivisao;
  /** Dia do mês da cobrança. */
  dia: number;
  /** Última fatura em que já foi lançada. Excluir um mês não faz ele voltar. */
  lancadaAte: Ref;
  /** Última fatura em que vale; preenchido ao encerrar. */
  fim?: Ref;
  /** Nome no banco, para reconhecer a cobrança no OFX. */
  memo?: string;
}

export type TipoLancamento = 'compra' | 'estorno' | 'pagamento';

/** Uma linha da fatura: uma parcela, um estorno ou um pagamento. */
export interface Lancamento {
  id: string;
  cartaoId: string;
  faturaRef: Ref;
  tipo: TipoLancamento;
  numeroParcela: number;
  /** Positivo em compras, negativo em estornos. */
  valorCentavos: number;
  compraId?: string;
  /** Código do banco. Só é único junto com o `memo`. */
  fitId?: string;
  /** Descrição original do banco, guardada mesmo se a compra for renomeada. */
  memo?: string;
  /** Preenchido quando esta parcela (ou estorno avulso) tem divisão própria. */
  divisao?: DefinicaoDivisao;
  /** Só em estornos, que podem existir sem compra vinculada. */
  descricao?: string;
  data?: DataISO;
  categoriaId?: string;
}

/** Quanto cada pessoa paga de um lançamento. A soma é sempre o valor do lançamento. */
export interface Divisao {
  id: string;
  lancamentoId: string;
  pessoaId: string;
  cartaoId: string;
  faturaRef: Ref;
  valorCentavos: number;
}

export type FormaRecebimento = 'pix' | 'dinheiro' | 'outro';

export interface Recebimento {
  id: string;
  pessoaId: string;
  valorCentavos: number;
  data: DataISO;
  forma: FormaRecebimento;
  observacao?: string;
}

export interface Renda {
  id: string;
  descricao: string;
  valorCentavos: number;
  /** true = entra todo mês (salário); false = só no mês de `data`. */
  recorrente: boolean;
  diaRecebimento?: number;
  data?: DataISO;
}

export interface GastoFixo {
  id: string;
  descricao: string;
  valorCentavos: number;
  diaVencimento: number;
  categoriaId: string;
}

export interface Fatura {
  cartaoId: string;
  ref: Ref;
  /** Datas gravadas: mudar os dias do cartão não altera faturas antigas. */
  fechaEm: DataISO;
  venceEm: DataISO;
  totalOficialCentavos?: number;
  pagaEm?: DataISO;
}

/** "Descrição contém X" → categoria, divisão e nome novo, cada um opcional. */
export interface Regra {
  id: string;
  textoContem: string;
  categoriaId?: string;
  divisaoPadrao?: DefinicaoDivisao;
  novaDescricao?: string;
}

/** Registro de uma importação e o necessário para desfazê-la. */
export interface Importacao {
  id: string;
  nomeArquivo: string;
  cartaoId: string;
  faturaRef: Ref;
  /** Data e hora, para saber qual foi a última. */
  feitaEm: string;
  qtdNovos: number;
  qtdDuplicados: number;
  /** Só a última importação guarda isto. */
  desfazer?: {
    comprasCriadas: string[];
    lancamentosCriados: string[];
    /** Como estavam as compras e os lançamentos que foram alterados. */
    compras: Compra[];
    lancamentos: Lancamento[];
    divisoes: Divisao[];
    faturas: Fatura[];
    assinaturas?: Assinatura[];
  };
}

export type StatusFatura = 'aberta' | 'fechada' | 'paga';
export type Tema = 'escuro' | 'claro' | 'sistema';

/** Em % da renda: até `atencao` é verde, até `perigo` é amarelo, depois vermelho. */
export interface FaixasAlerta {
  atencao: number;
  perigo: number;
}

export interface Config {
  id: 'config';
  tema: Tema;
  faixasAlerta: FaixasAlerta;
  chavePix?: string;
  ultimoBackup?: DataISO;
}
