import Dexie, { Table } from 'dexie';
import {
  Assinatura,
  Cartao,
  Categoria,
  Compra,
  Config,
  Divisao,
  Fatura,
  GastoFixo,
  Importacao,
  Lancamento,
  Pessoa,
  Recebimento,
  Regra,
  Renda,
} from '../dominio/modelos';
import {
  CARTAO_INICIAL,
  CATEGORIAS_INICIAIS,
  CONFIG_INICIAL,
  REGRAS_INICIAIS,
  RENDA_INICIAL,
} from './iniciais';

/**
 * Banco local (IndexedDB) usado pelo Dexie. Em `stores` só entram a chave e
 * os campos pesquisados; os demais são gravados sem precisar declarar.
 * `[a+b]` é um índice composto: busca pelos dois campos de uma vez.
 *
 * Para mudar os índices no futuro, acrescente um `this.version(2)...`; nunca
 * altere uma versão que já foi usada.
 */
export class BancoSaldo extends Dexie {
  cartoes!: Table<Cartao, string>;
  pessoas!: Table<Pessoa, string>;
  categorias!: Table<Categoria, string>;
  compras!: Table<Compra, string>;
  lancamentos!: Table<Lancamento, string>;
  divisoes!: Table<Divisao, string>;
  recebimentos!: Table<Recebimento, string>;
  rendas!: Table<Renda, string>;
  gastosFixos!: Table<GastoFixo, string>;
  faturas!: Table<Fatura, [string, string]>;
  config!: Table<Config, string>;
  regras!: Table<Regra, string>;
  importacoes!: Table<Importacao, string>;
  assinaturas!: Table<Assinatura, string>;

  constructor() {
    super('saldo');
    this.version(1).stores({
      cartoes: 'id',
      pessoas: 'id',
      categorias: 'id',
      compras: 'id, cartaoId, categoriaId, dataCompra, descricao',
      lancamentos: 'id, compraId, fitId, faturaRef, categoriaId, [cartaoId+faturaRef]',
      divisoes: 'id, lancamentoId, pessoaId, faturaRef',
      recebimentos: 'id, pessoaId, data',
      rendas: 'id',
      gastosFixos: 'id, categoriaId',
      faturas: '[cartaoId+ref], cartaoId, ref',
      config: 'id',
    });
    // Fase 3: importação de OFX. O Dexie atualiza sozinho quem já usava a versão 1;
    // só é preciso declarar as tabelas que mudaram.
    this.version(2)
      .stores({
        compras: 'id, cartaoId, categoriaId, dataCompra, descricao, memo',
        regras: 'id, categoriaId',
        importacoes: 'id, feitaEm',
      })
      .upgrade((tx) => tx.table('regras').bulkAdd(REGRAS_INICIAIS));
    // Assinaturas.
    this.version(3).stores({
      compras: 'id, cartaoId, categoriaId, dataCompra, descricao, memo, assinaturaId',
      assinaturas: 'id, cartaoId, categoriaId',
    });
    // Roda uma única vez, quando o banco é criado do zero.
    this.on('populate', (tx) => {
      tx.table('cartoes').add(CARTAO_INICIAL);
      tx.table('categorias').bulkAdd(CATEGORIAS_INICIAIS);
      tx.table('rendas').add(RENDA_INICIAL);
      tx.table('config').add(CONFIG_INICIAL);
      tx.table('regras').bulkAdd(REGRAS_INICIAIS);
    });
  }
}

export const db = new BancoSaldo();
