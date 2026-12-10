import { somar } from '../dominio/dinheiro';
import { DefinicaoDivisao, Recebimento } from '../dominio/modelos';
import { Divida } from '../dominio/recebimentos';
import { db } from './banco';
import { Desfazer } from './compras.repo';

export interface ContaPessoa {
  dividas: Divida[];
  totalRecebido: number;
}

/** Dívida por fatura e total já recebido, para cada pessoa. */
export async function contasDasPessoas(ids: string[]): Promise<Map<string, ContaPessoa>> {
  const contas = await Promise.all(
    ids.map(async (id) => {
      const [divisoes, recebimentos] = await Promise.all([
        db.divisoes.where('pessoaId').equals(id).toArray(),
        recebimentosDaPessoa(id),
      ]);
      const porFatura = new Map<string, Divida>();
      for (const { cartaoId, faturaRef, valorCentavos } of divisoes) {
        const chave = `${faturaRef}|${cartaoId}`;
        const divida = porFatura.get(chave) ?? { ref: faturaRef, cartaoId, valorCentavos: 0 };
        divida.valorCentavos += valorCentavos;
        porFatura.set(chave, divida);
      }
      const conta: ContaPessoa = {
        dividas: [...porFatura.values()],
        totalRecebido: somar(recebimentos.map((r) => r.valorCentavos)),
      };
      return [id, conta] as const;
    }),
  );
  return new Map(contas);
}

export function recebimentosDaPessoa(pessoaId: string): Promise<Recebimento[]> {
  return db.recebimentos.where('pessoaId').equals(pessoaId).toArray();
}

/** Só exclui quem não aparece em nada. Devolve false se aparecer. */
export async function excluirPessoa(id: string): Promise<boolean> {
  return db.transaction(
    'rw',
    [db.pessoas, db.divisoes, db.recebimentos, db.regras, db.assinaturas],
    async () => {
      const participa = (divisao?: DefinicaoDivisao) =>
        !!divisao?.participantes.some((p) => p.pessoaId === id);
      const compras = await db.divisoes.where('pessoaId').equals(id).count();
      const recebimentos = await db.recebimentos.where('pessoaId').equals(id).count();
      const regras = await db.regras.filter((regra) => participa(regra.divisaoPadrao)).count();
      const assinaturas = await db.assinaturas.filter((a) => participa(a.divisao)).count();
      if (compras + recebimentos + regras + assinaturas > 0) return false;
      await db.pessoas.delete(id);
      return true;
    },
  );
}

export async function registrarRecebimento(recebimento: Recebimento): Promise<Desfazer> {
  await db.recebimentos.put(recebimento);
  return async () => {
    await db.recebimentos.delete(recebimento.id);
  };
}

export async function excluirRecebimento(recebimento: Recebimento): Promise<Desfazer> {
  await db.recebimentos.delete(recebimento.id);
  return async () => {
    await db.recebimentos.put(recebimento);
  };
}
