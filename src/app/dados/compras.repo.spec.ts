import 'fake-indexeddb/auto';
import { lerBackup } from '../dominio/backup';
import { EU } from '../dominio/modelos';
import { abaterRecebimentos } from '../dominio/recebimentos';
import { exportarDados, restaurarDados } from './backup.repo';
import { db } from './banco';
import {
  DadosCompra,
  dividirCompra,
  editarLancamento,
  excluirCompra,
  excluirLancamento,
  itensDaFatura,
  salvarCompra,
  salvarEstorno,
} from './compras.repo';
import { salvarCartao } from './faturas.repo';
import { contasDasPessoas, excluirPessoa, registrarRecebimento } from './pessoas.repo';

const base: DadosCompra = {
  cartaoId: 'nubank',
  descricao: 'Tênis',
  valorTotalCentavos: 10000,
  dataCompra: '2026-12-10',
  categoriaId: 'compras',
  parcelas: 3,
  recorrente: false,
  divisao: { modo: 'igual', participantes: [{ pessoaId: EU }, { pessoaId: 'ana' }] },
};
const paraAna = { modo: 'anulada' as const, participantes: [{ pessoaId: 'ana' }] };

async function parteDe(pessoaId: string): Promise<number> {
  const divisoes = await db.divisoes.where('pessoaId').equals(pessoaId).toArray();
  return divisoes.reduce((soma, d) => soma + d.valorCentavos, 0);
}

describe('compras no banco', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await db.pessoas.add({ id: 'ana', nome: 'Ana', cor: '#5B8CFF' });
  });

  it('cria o cartão, o salário e as categorias iniciais', async () => {
    expect(await db.cartoes.get('nubank')).toMatchObject({ diaFechamento: 1, diaVencimento: 8 });
    expect((await db.rendas.get('salario'))?.valorCentavos).toBe(137276);
    expect(await db.categorias.count()).toBe(10);
  });

  it('lança as parcelas nas faturas certas e desfaz', async () => {
    const desfazer = await salvarCompra(base, 'c1');
    const [item] = await itensDaFatura('2027-01', 'nubank');
    expect(item.lancamento.valorCentavos).toBe(3334);
    expect(await itensDaFatura('2027-03')).toHaveLength(1);
    expect(await parteDe('ana')).toBe(5000);
    await desfazer();
    expect(await db.lancamentos.count()).toBe(0);
    expect(await db.divisoes.count()).toBe(0);
    expect(await db.compras.count()).toBe(0);
  });

  it('anula a compra inteira e volta ao que era ao desfazer', async () => {
    await salvarCompra(base, 'c1');
    const desfazer = await dividirCompra('c1', paraAna);
    expect(await parteDe(EU)).toBe(0);
    expect(await parteDe('ana')).toBe(10000);
    await desfazer();
    expect(await parteDe(EU)).toBe(5000);
  });

  it('edita só uma parcela sem mexer nas outras', async () => {
    await salvarCompra(base, 'c1');
    const [item] = await itensDaFatura('2027-02');
    await editarLancamento(item.lancamento.id, {
      valorCentavos: 4000,
      divisao: { modo: 'minha', participantes: [] },
    });
    expect((await db.compras.get('c1'))?.valorTotalCentavos).toBe(10667);
    expect((await itensDaFatura('2027-01'))[0].minhaParte).toBe(1667);
    expect((await itensDaFatura('2027-02'))[0].minhaParte).toBe(4000);
  });

  it('exclui uma parcela, e a compra some junto com a última', async () => {
    await salvarCompra({ ...base, parcelas: 2 }, 'c1');
    const [um] = await itensDaFatura('2027-01');
    const [dois] = await itensDaFatura('2027-02');
    await excluirLancamento(um.lancamento.id);
    expect((await db.compras.get('c1'))?.valorTotalCentavos).toBe(5000);
    const desfazer = await excluirLancamento(dois.lancamento.id);
    expect(await db.compras.count()).toBe(0);
    await desfazer();
    expect(await db.compras.count()).toBe(1);
  });

  it('aumentar as parcelas cria as novas faturas', async () => {
    await salvarCompra({ ...base, parcelas: 1 }, 'c1');
    await salvarCompra({ ...base, parcelas: 4 }, 'c1');
    expect(await db.lancamentos.count()).toBe(4);
    expect((await itensDaFatura('2027-04'))[0].lancamento.valorCentavos).toBe(2500);
  });

  it('estorno vinculado segue a divisão da compra, mesmo se ela mudar', async () => {
    await salvarCompra({ ...base, parcelas: 1 }, 'c1');
    await salvarEstorno({
      cartaoId: 'nubank',
      valorCentavos: 2000,
      data: '2026-12-12',
      descricao: 'Estorno Tênis',
      categoriaId: 'compras',
      compraId: 'c1',
    });
    expect(await parteDe('ana')).toBe(4000);
    expect(await parteDe(EU)).toBe(4000);
    await dividirCompra('c1', paraAna);
    expect(await parteDe('ana')).toBe(8000);
    await excluirCompra('c1');
    expect(await db.lancamentos.count()).toBe(0);
  });

  it('estorno avulso dividido por valor reduz cada parte', async () => {
    await salvarEstorno({
      cartaoId: 'nubank',
      valorCentavos: 1000,
      data: '2026-12-12',
      descricao: 'Crédito',
      categoriaId: 'outros',
      divisao: {
        modo: 'valor',
        participantes: [
          { pessoaId: EU, valor: 300 },
          { pessoaId: 'ana', valor: 700 },
        ],
      },
    });
    expect(await parteDe(EU)).toBe(-300);
    expect(await parteDe('ana')).toBe(-700);
  });

  it('recusa divisão que não fecha', async () => {
    const divisao = { modo: 'valor' as const, participantes: [{ pessoaId: EU, valor: 1 }] };
    await expect(salvarCompra({ ...base, divisao })).rejects.toThrow('não fecha');
  });

  it('mudar o fechamento não altera a fatura aberta nem as passadas', async () => {
    await salvarCompra(base, 'c1');
    const cartao = (await db.cartoes.get('nubank'))!;
    await salvarCartao({ ...cartao, diaFechamento: 20, diaVencimento: 27 }, '2026-12-10');
    expect((await db.faturas.get(['nubank', '2027-01']))?.venceEm).toBe('2027-01-08');
    expect((await db.faturas.get(['nubank', '2027-02']))?.venceEm).toBe('2027-02-27');
    await salvarCompra({ ...base, parcelas: 1, dataCompra: '2026-12-15' }, 'c2');
    expect((await itensDaFatura('2027-01')).map((i) => i.compra?.id)).toContain('c2');
  });

  it('abate recebimentos e protege pessoa em uso', async () => {
    await salvarCompra({ ...base, parcelas: 2 }, 'c1');
    await registrarRecebimento({
      id: 'r1',
      pessoaId: 'ana',
      valorCentavos: 3000,
      data: '2027-01-05',
      forma: 'pix',
    });
    const conta = (await contasDasPessoas(['ana'])).get('ana')!;
    const { situacoes } = abaterRecebimentos(conta.dividas, conta.totalRecebido);
    expect(situacoes.map((s) => s.pendente)).toEqual([0, 2000]);
    expect(await excluirPessoa('ana')).toBe(false);
  });

  it('backup exporta, valida e restaura tudo', async () => {
    await salvarCompra(base, 'c1');
    const texto = JSON.stringify(await exportarDados());
    await excluirCompra('c1');
    await restaurarDados(lerBackup(texto));
    expect(await parteDe('ana')).toBe(5000);
    expect((await db.faturas.get(['nubank', '2027-01']))?.venceEm).toBe('2027-01-08');
  });
});
