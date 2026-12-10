import { comprometimento, faixasValidas, formatarDecimos, nivelDoLimite } from './comprometimento';

describe('comprometimento', () => {
  it('caso 7: R$ 400 de R$ 1.372,76 = 29,1%', () => {
    const resultado = comprometimento(40000, 137276)!;
    expect(formatarDecimos(resultado.decimos)).toBe('29,1%');
    expect(resultado.nivel).toBe('ok');
  });

  it('os limites das faixas pertencem à faixa de baixo', () => {
    const nivel = (gastos: number) => comprometimento(gastos, 100000)!.nivel;
    expect(nivel(50000)).toBe('ok');
    expect(nivel(50001)).toBe('atencao');
    expect(nivel(80000)).toBe('atencao');
    expect(nivel(80001)).toBe('perigo');
  });

  it('usa as faixas escolhidas', () => {
    expect(comprometimento(400, 1000, { atencao: 30, perigo: 60 })!.nivel).toBe('atencao');
  });

  it('sem renda não há porcentagem, e crédito não vira número negativo', () => {
    expect(comprometimento(400, 0)).toBeNull();
    expect(comprometimento(-400, 1000)!.decimos).toBe(0);
  });

  it('valida as faixas', () => {
    expect(faixasValidas({ atencao: 50, perigo: 80 })).toBe(true);
    expect(faixasValidas({ atencao: 80, perigo: 80 })).toBe(false);
    expect(faixasValidas({ atencao: 0, perigo: 80 })).toBe(false);
    expect(faixasValidas({ atencao: 50, perigo: 101 })).toBe(false);
  });
});

describe('nivelDoLimite', () => {
  it('avisa com 80% e só fica vermelho quando passa', () => {
    expect(nivelDoLimite(7999, 10000)).toBe('ok');
    expect(nivelDoLimite(8000, 10000)).toBe('atencao');
    expect(nivelDoLimite(10000, 10000)).toBe('atencao');
    expect(nivelDoLimite(10001, 10000)).toBe('perigo');
  });
});
