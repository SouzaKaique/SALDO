import { interpretarBusca } from '../dominio/busca';
import { EU } from '../dominio/modelos';
import { db } from './banco';
import { buscar } from './busca.repo';
import { salvarCompra, salvarEstorno } from './compras.repo';

const procurar = async (texto: string, pessoas: string[] = []) => {
  const { itens } = await buscar(interpretarBusca(texto)!, pessoas, '2027-01');
  return itens.map((i) => i.descricao);
};
const comprar = (id: string, descricao: string, valor: number, parcelas = 1, comAna = false) =>
  salvarCompra(
    {
      cartaoId: 'nubank',
      descricao,
      valorTotalCentavos: valor,
      dataCompra: '2026-12-10',
      categoriaId: 'outros',
      parcelas,
      recorrente: false,
      divisao: comAna
        ? { modo: 'igual', participantes: [{ pessoaId: EU }, { pessoaId: 'ana' }] }
        : { modo: 'minha', participantes: [] },
    },
    id,
  );

describe('buscar', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    await comprar('c1', 'Açaí da praça', 1090);
    await comprar('c2', 'Tênis', 30000, 3, true);
    await comprar('c3', '99 - NuPay', 490);
    await salvarEstorno({
      cartaoId: 'nubank',
      valorCentavos: 2000,
      data: '2026-12-11',
      descricao: 'Estorno loja',
      categoriaId: 'outros',
    });
  });

  it('por descrição, sem acento, com uma linha por compra parcelada', async () => {
    expect(await procurar('acai')).toEqual(['Açaí da praça']);
    expect(await procurar('tenis')).toEqual(['Tênis']);
    expect(await procurar('loja')).toEqual(['Estorno loja']);
    expect(await procurar('99')).toEqual(['99 - NuPay']);
  });

  it('por valor: o total, a parcela ou o estorno', async () => {
    expect(await procurar('10,90')).toEqual(['Açaí da praça']);
    expect(await procurar('300')).toEqual(['Tênis']);
    expect(await procurar('100')).toEqual(['Tênis']);
    expect(await procurar('20')).toEqual(['Estorno loja']);
  });

  it('por pessoa', async () => {
    expect(await procurar('ana', ['ana'])).toEqual(['Tênis']);
  });
});
