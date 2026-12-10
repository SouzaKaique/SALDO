import { Backup, NomeTabela, TABELAS, VERSAO_BACKUP } from '../dominio/backup';
import { hojeISO } from '../dominio/datas';
import { db } from './banco';

/** Lê todas as tabelas numa transação só, para o arquivo sair consistente. */
export async function exportarDados(): Promise<Backup> {
  const tabelas = TABELAS.map((nome) => db.table(nome));
  return db.transaction('r', tabelas, async () => {
    const dados = {} as Record<NomeTabela, Record<string, unknown>[]>;
    for (const nome of TABELAS) dados[nome] = await db.table(nome).toArray();
    return {
      app: 'saldo' as const,
      versao: VERSAO_BACKUP,
      exportadoEm: new Date().toISOString(),
      dados,
    };
  });
}

export async function registrarBackupFeito(): Promise<void> {
  await db.config.update('config', { ultimoBackup: hojeISO() });
}

/** Substitui tudo. Se algo falhar no meio, a transação volta ao que era. */
export async function restaurarDados(backup: Backup): Promise<void> {
  const tabelas = TABELAS.map((nome) => db.table(nome));
  await db.transaction('rw', tabelas, async () => {
    for (const nome of TABELAS) {
      await db.table(nome).clear();
      await db.table(nome).bulkAdd(backup.dados[nome]);
    }
  });
}
