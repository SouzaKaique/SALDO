import { computed, inject, Injectable } from '@angular/core';
import { consulta } from '../dados/consulta';
import { contasDasPessoas } from '../dados/pessoas.repo';
import { somar } from '../dominio/dinheiro';
import { Pessoa } from '../dominio/modelos';
import { abaterRecebimentos, SituacaoDivida } from '../dominio/recebimentos';
import { CadastrosStore } from './cadastros.store';

export interface ResumoPessoa {
  pessoa: Pessoa;
  situacoes: SituacaoDivida[];
  /** Falta pagar até a fatura atual. */
  pendente: number;
  /** Parcelas que ainda vão vencer depois dela. */
  futuro: number;
  credito: number;
}

@Injectable({ providedIn: 'root' })
export class PessoasStore {
  private readonly cadastros = inject(CadastrosStore);
  private readonly contas = consulta(
    () => this.cadastros.pessoas().map((pessoa) => pessoa.id),
    contasDasPessoas,
  );

  readonly carregado = computed(() => this.contas() !== undefined);

  /** Todas as pessoas, de quem me deve mais para quem me deve menos. */
  readonly resumos = computed<ResumoPessoa[]>(() => {
    const refAtual = this.cadastros.refAtual();
    return this.cadastros
      .pessoas()
      .map((pessoa) => {
        const conta = this.contas()?.get(pessoa.id) ?? { dividas: [], totalRecebido: 0 };
        const { situacoes, credito } = abaterRecebimentos(conta.dividas, conta.totalRecebido);
        const pendente = somar(situacoes.filter((s) => s.ref <= refAtual).map((s) => s.pendente));
        const futuro = somar(situacoes.map((s) => s.pendente)) - pendente;
        return { pessoa, situacoes, pendente, futuro, credito };
      })
      .sort((a, b) => b.pendente - a.pendente || b.futuro - a.futuro);
  });

  readonly totalPendente = computed(() => somar(this.resumos().map((r) => r.pendente)));

  /** Quanto as pessoas já pagaram de uma fatura. */
  recebidoNaFatura(ref: string, cartaoId?: string): number {
    return somar(
      this.resumos()
        .flatMap((resumo) => resumo.situacoes)
        .filter((s) => s.ref === ref && (!cartaoId || s.cartaoId === cartaoId))
        .map((s) => s.pago),
    );
  }
}
