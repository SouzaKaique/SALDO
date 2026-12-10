import { CATEGORIA_OUTROS } from '../dominio/modelos';
import { db } from './banco';

/** Exclui a categoria e passa tudo que era dela para "Outros". */
export async function excluirCategoria(id: string): Promise<void> {
  if (id === CATEGORIA_OUTROS) return;
  const nova = { categoriaId: CATEGORIA_OUTROS };
  const usamCategoria = [db.compras, db.lancamentos, db.gastosFixos, db.regras, db.assinaturas];
  await db.transaction('rw', [db.categorias, ...usamCategoria], async () => {
    await db.compras.where('categoriaId').equals(id).modify(nova);
    await db.lancamentos.where('categoriaId').equals(id).modify(nova);
    await db.gastosFixos.where('categoriaId').equals(id).modify(nova);
    await db.regras.where('categoriaId').equals(id).modify(nova);
    await db.assinaturas.where('categoriaId').equals(id).modify(nova);
    await db.categorias.delete(id);
  });
}
