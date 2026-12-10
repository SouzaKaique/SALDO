import { dividirParcelas } from './compras';
import { somar } from './dinheiro';
import { calcularDivisao, ratear, ratearPorParcelas, validarDivisao } from './divisao';
import { EU } from './modelos';

const p = (pessoaId: string, valor?: number) => ({ pessoaId, valor });

describe('calcularDivisao', () => {
  it('caso 2: R$ 100 entre eu, Ana e Bia deixa o centavo comigo', () => {
    const partes = calcularDivisao(10000, {
      modo: 'igual',
      participantes: [p(EU), p('ana'), p('bia')],
    });
    expect(Object.fromEntries(partes)).toEqual({ eu: 3334, ana: 3333, bia: 3333 });
  });

  it('caso 3: compra anulada para Ana zera a minha parte', () => {
    const partes = calcularDivisao(8740, { modo: 'anulada', participantes: [p('ana')] });
    expect(partes.get(EU) ?? 0).toBe(0);
    expect(partes.get('ana')).toBe(8740);
  });

  it('sem mim, a sobra vai para a primeira pessoa', () => {
    const partes = calcularDivisao(10000, {
      modo: 'igual',
      participantes: [p('ana'), p('bia'), p('caio')],
    });
    expect(Object.fromEntries(partes)).toEqual({ ana: 3334, bia: 3333, caio: 3333 });
  });

  it('porcentagem quebrada fecha o total', () => {
    const partes = calcularDivisao(999, {
      modo: 'porcentagem',
      participantes: [p('ana', 3333), p(EU, 6667)],
    });
    expect(Object.fromEntries(partes)).toEqual({ ana: 332, eu: 667 });
  });

  it('valor negativo mantém o sinal', () => {
    const partes = calcularDivisao(-2001, { modo: 'igual', participantes: [p(EU), p('ana')] });
    expect(Object.fromEntries(partes)).toEqual({ eu: -1001, ana: -1000 });
  });
});

describe('validarDivisao', () => {
  it('diz quanto falta e quanto passou', () => {
    const def = (a: number, b: number) => ({
      modo: 'valor' as const,
      participantes: [p(EU, a), p('ana', b)],
    });
    expect(validarDivisao(1000, def(400, 500))).toEqual({
      ok: false,
      diferenca: 100,
      problema: 'falta',
    });
    expect(validarDivisao(1000, def(600, 500))).toEqual({
      ok: false,
      diferenca: -100,
      problema: 'passou',
    });
    expect(validarDivisao(1000, def(500, 500)).ok).toBe(true);
  });

  it('porcentagem precisa somar 100%', () => {
    const def = { modo: 'porcentagem' as const, participantes: [p(EU, 5000), p('ana', 4000)] };
    expect(validarDivisao(1000, def)).toMatchObject({ ok: false, diferenca: 1000 });
  });

  it('exige alguém escolhido', () => {
    const def = { modo: 'anulada' as const, participantes: [] };
    expect(validarDivisao(1000, def).problema).toBe('sem-pessoa');
  });
});

describe('ratear', () => {
  it('caso 6: estorno de R$ 20 numa compra 50/50 reduz R$ 10 de cada', () => {
    const pesos = new Map([
      [EU, 5000],
      ['ana', 5000],
    ]);
    expect(Object.fromEntries(ratear(-2000, pesos))).toEqual({ eu: -1000, ana: -1000 });
  });
});

describe('ratearPorParcelas', () => {
  it('metade de R$ 100 em 3x soma exatamente R$ 50', () => {
    const partes = new Map([
      [EU, 5000],
      ['ana', 5000],
    ]);
    const linhas = ratearPorParcelas([3334, 3333, 3333], partes);
    expect(somar(linhas.map((l) => l.get('ana') ?? 0))).toBe(5000);
    expect(somar(linhas.map((l) => l.get(EU) ?? 0))).toBe(5000);
  });

  it('sempre fecha por parcela e por pessoa, sem valores negativos', () => {
    for (let total = 1; total <= 400; total += 7) {
      for (const quantidade of [1, 2, 3, 7, 12]) {
        const parcelas = dividirParcelas(total, quantidade);
        const partes = calcularDivisao(total, {
          modo: 'porcentagem',
          participantes: [p('ana', 3350), p('bia', 150), p('caio', 6500)],
        });
        const linhas = ratearPorParcelas(parcelas, partes);
        linhas.forEach((linha, i) => {
          expect(somar(linha.values())).toBe(parcelas[i]);
          for (const valor of linha.values()) expect(valor).toBeGreaterThan(0);
        });
        for (const [id, valor] of partes) {
          expect(somar(linhas.map((l) => l.get(id) ?? 0))).toBe(valor);
        }
      }
    }
  });
});
