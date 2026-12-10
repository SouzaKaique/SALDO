import { DefinicaoDivisao, Regra } from '../dominio/modelos';
import { normalizar } from '../dominio/texto';
import { db } from './banco';
import { novoId } from './ids';

/** Cria a regra de uma descrição do banco ou atualiza a que já existe para ela. */
export async function salvarRegraPara(
  textoContem: string,
  escolha: { categoriaId: string; divisao: DefinicaoDivisao; descricao: string },
): Promise<void> {
  const { modo } = escolha.divisao;
  const descricao = escolha.descricao.trim();
  await db.transaction('rw', db.regras, async () => {
    const alvo = normalizar(textoContem);
    const atual = (await db.regras.toArray()).find((r) => normalizar(r.textoContem) === alvo);
    const regra: Regra = {
      id: atual?.id ?? novoId(),
      textoContem,
      categoriaId: escolha.categoriaId,
      // Divisão em reais só vale para um total; "só minha" é o padrão e não precisa de regra.
      ...(modo === 'valor' || modo === 'minha' ? {} : { divisaoPadrao: escolha.divisao }),
      ...(descricao && normalizar(descricao) !== alvo ? { novaDescricao: descricao } : {}),
    };
    await db.regras.put(regra);
  });
}
