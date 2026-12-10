import { lerBackup, TABELAS } from './backup';

function backupCom(dados: Record<string, unknown[]>): string {
  const vazio = Object.fromEntries(TABELAS.map((tabela) => [tabela, [] as unknown[]]));
  return JSON.stringify({
    app: 'saldo',
    versao: 1,
    exportadoEm: 'x',
    dados: { ...vazio, ...dados },
  });
}

describe('lerBackup', () => {
  it('aceita um backup válido', () => {
    expect(lerBackup(backupCom({})).versao).toBe(1);
  });

  it('recusa arquivos estranhos, incompletos ou com valores quebrados', () => {
    expect(() => lerBackup('oi')).toThrow('JSON');
    expect(() => lerBackup('{"a":1}')).toThrow('não é um backup');
    expect(() => lerBackup('{"app":"saldo","versao":1,"dados":{}}')).toThrow('incompleto');
    expect(() => lerBackup(backupCom({ rendas: [{ id: 'a', valorCentavos: 1.5 }] }))).toThrow(
      'rendas',
    );
  });

  it('recusa divisão que não fecha', () => {
    const texto = backupCom({
      lancamentos: [{ id: 'l1', tipo: 'compra', valorCentavos: 100 }],
      divisoes: [{ id: 'd1', lancamentoId: 'l1', valorCentavos: 99 }],
    });
    expect(() => lerBackup(texto)).toThrow('não fecha');
  });
});
