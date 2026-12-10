import { linkWhatsApp, montarCobranca, telefoneInternacional } from './cobranca';

const base = {
  nome: 'Ana',
  ref: '2027-01',
  itens: [
    { descricao: 'iFood', data: '2026-12-12', valorCentavos: 3250 },
    { descricao: 'Uber', data: '2026-12-15', valorCentavos: 5490 },
  ],
  pago: 0,
  pendente: 8740,
  anteriores: [],
  chavePix: 'ana@exemplo.com',
};

describe('montarCobranca', () => {
  it('segue o exemplo da especificação', () => {
    expect(montarCobranca(base)).toBe(
      'Oi, Ana! Sua parte da fatura de jan/2027 ficou R$ 87,40: ' +
        'iFood 12/12 (R$ 32,50), Uber 15/12 (R$ 54,90). Pix: ana@exemplo.com',
    );
  });

  it('conta pagamento parcial, meses anteriores, parcelas e estornos', () => {
    const texto = montarCobranca({
      ...base,
      itens: [
        { descricao: 'Tênis', data: '2026-12-10', valorCentavos: 10000, parcela: '1/3' },
        { descricao: 'Estorno Pizza', data: '2026-12-11', valorCentavos: -1000 },
      ],
      pago: 6000,
      pendente: 3000,
      anteriores: [{ ref: '2026-12', pendente: 2000 }],
      chavePix: undefined,
    });
    expect(texto).toBe(
      'Oi, Ana! Sua parte da fatura de jan/2027 ficou R$ 90,00: ' +
        'Tênis 10/12, parcela 1/3 (R$ 100,00), Estorno Pizza 11/12 (-R$ 10,00). ' +
        'Já recebi R$ 60,00, faltam R$ 30,00. De dez/2026 ainda faltam R$ 20,00. ' +
        'No total, R$ 50,00.',
    );
  });
});

describe('telefone e link', () => {
  it('completa com o 55 e aceita os jeitos comuns de escrever', () => {
    expect(telefoneInternacional('(11) 98888-7777')).toBe('5511988887777');
    expect(telefoneInternacional('011 98888-7777')).toBe('5511988887777');
    expect(telefoneInternacional('55 11 98888-7777')).toBe('5511988887777');
    expect(telefoneInternacional('+351 912 345 678')).toBe('351912345678');
    expect(telefoneInternacional('98888-7777')).toBe('');
    expect(telefoneInternacional()).toBe('');
  });

  it('DDD 55 (Santa Maria) não é confundido com o código do país', () => {
    expect(telefoneInternacional('(55) 98888-7777')).toBe('5555988887777');
  });

  it('codifica o texto', () => {
    expect(linkWhatsApp('Oi, R$ 5 & até')).toBe(
      'https://wa.me/?text=Oi%2C%20R%24%205%20%26%20at%C3%A9',
    );
  });
});
