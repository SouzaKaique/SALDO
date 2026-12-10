import { Regra } from './modelos';
import { normalizar } from './texto';

/** Regra que vale para a descrição. Se várias servem, ganha a de texto mais longo. */
export function regraPara(descricao: string, regras: readonly Regra[]): Regra | undefined {
  const alvo = normalizar(descricao);
  return regras
    .filter(({ textoContem }) => {
      const trecho = normalizar(textoContem);
      return trecho !== '' && alvo.includes(trecho);
    })
    .sort((a, b) => normalizar(b.textoContem).length - normalizar(a.textoContem).length)[0];
}
