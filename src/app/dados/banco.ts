import Dexie, { Table } from 'dexie';
import {
  Cartao,
  Categoria,
  Compra,
  Config,
  Divisao,
  Fatura,
  GastoFixo,
  Lancamento,
  Pessoa,
  Recebimento,
  Renda,
} from '../dominio/modelos';
import { CARTAO_INICIAL, CATEGORIAS_INICIAIS, CONFIG_INICIAL, RENDA_INICIAL } from './iniciais';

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
    // Roda uma única vez, quando o banco é criado.
    this.on('populate', (tx) => {
      tx.table('cartoes').add(CARTAO_INICIAL);
      tx.table('categorias').bulkAdd(CATEGORIAS_INICIAIS);
      tx.table('rendas').add(RENDA_INICIAL);
      tx.table('config').add(CONFIG_INICIAL);
    });
  }
}

export const db = new BancoSaldo();
