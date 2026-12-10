import { somarMeses } from './datas';
import { preverMeses } from './previsao';

const salario = { id: 's', descricao: 'Salário', valorCentavos: 137276, recorrente: true };
const d = (faturaRef: string, pessoaId: string, valorCentavos: number) => ({
  faturaRef,
  pessoaId,
  valorCentavos,
});

describe('preverMeses', () => {
  it('separa a minha parte e calcula o saldo só com o que já foi lançado', () => {
    const [fevereiro, marco] = preverMeses({
      inicio: '2027-02',
      divisoes: [d('2027-02', 'eu', 30000), d('2027-02', 'eu', 10000), d('2027-02', 'ana', 5000)],
      rendas: [
        salario,
        { ...salario, id: 'x', valorCentavos: 10000, recorrente: false, data: '2027-03-10' },
      ],
      gastosFixos: 5000,
    });
    expect(fevereiro).toEqual({
      ref: '2027-02',
      minhaParte: 40000,
      terceiros: 5000,
      saldo: 92276,
    });
    expect(marco.saldo).toBe(137276 + 10000 - 5000);
  });

  it('mostra 6 meses, estica até a última parcela e para em 12', () => {
    const quantos = (ultimo: number) =>
      preverMeses({
        inicio: '2027-02',
        divisoes: [d(somarMeses('2027-02', ultimo - 1), 'eu', 100)],
        rendas: [salario],
        gastosFixos: 0,
      }).length;
    expect(quantos(1)).toBe(6);
    expect(quantos(9)).toBe(9);
    expect(quantos(30)).toBe(12);
  });
});
