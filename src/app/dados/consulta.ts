import { effect, signal, Signal } from '@angular/core';
import { liveQuery } from 'dexie';

/**
 * Liga uma consulta do Dexie a um signal. Ela roda de novo sozinha quando:
 *  - os dados lidos mudam no banco (liveQuery), ou
 *  - algum signal usado em `parametros` muda (effect).
 * Enquanto a primeira resposta não chega, o valor é `undefined`.
 */
export function consulta<P, T>(
  parametros: () => P,
  buscar: (parametros: P) => Promise<T>,
): Signal<T | undefined> {
  const resultado = signal<T | undefined>(undefined);
  effect((aoLimpar) => {
    const atuais = parametros();
    const inscricao = liveQuery(() => buscar(atuais)).subscribe({
      next: (valor) => resultado.set(valor),
      error: (erro) => console.error('Falha ao ler o banco local', erro),
    });
    aoLimpar(() => inscricao.unsubscribe());
  });
  return resultado.asReadonly();
}
