import { computed, inject, Injectable, signal } from '@angular/core';
import { itensDaFatura } from '../dados/compras.repo';
import { consulta } from '../dados/consulta';
import { statusDaFatura } from '../dominio/ciclo-fatura';
import { somarMeses } from '../dominio/datas';
import { somar } from '../dominio/dinheiro';
import { somarPartes } from '../dominio/divisao';
import { EU, Ref } from '../dominio/modelos';
import { CadastrosStore } from './cadastros.store';
import { PessoasStore } from './pessoas.store';
import { RelogioService } from './relogio.service';

/** Fatura que está sendo vista na tela Faturas. */
@Injectable({ providedIn: 'root' })
export class FaturaStore {
  private readonly cadastros = inject(CadastrosStore);
  private readonly pessoas = inject(PessoasStore);
  private readonly relogio = inject(RelogioService);

  private readonly refEscolhida = signal<Ref | null>(null);
  private readonly cartaoEscolhido = signal<string | null>(null);

  readonly ref = computed(() => this.refEscolhida() ?? this.cadastros.refAtual());
  readonly cartao = computed(() => {
    const cartoes = this.cadastros.cartoes();
    return cartoes.find((c) => c.id === this.cartaoEscolhido()) ?? cartoes.at(0);
  });

  private readonly lidos = consulta(
    () => ({ ref: this.ref(), cartaoId: this.cartao()?.id }),
    async ({ ref, cartaoId }) => (cartaoId ? itensDaFatura(ref, cartaoId) : []),
  );
  readonly carregado = computed(() => this.lidos() !== undefined);
  readonly itens = computed(() => this.lidos() ?? []);

  readonly fatura = computed(() => {
    const cartao = this.cartao();
    return cartao && this.cadastros.faturaDe(cartao, this.ref());
  });
  readonly status = computed(() => {
    const fatura = this.fatura();
    return fatura ? statusDaFatura(fatura, this.relogio.hoje()) : 'aberta';
  });

  readonly total = computed(() => somar(this.itens().map((i) => i.lancamento.valorCentavos)));
  readonly partes = computed(() => somarPartes(this.itens().map((item) => item.partes)));
  readonly minhaParte = computed(() => this.partes().get(EU) ?? 0);
  readonly terceiros = computed(() => this.total() - this.minhaParte());
  readonly segmentos = computed(() => this.cadastros.segmentos(this.partes()));
  readonly recebido = computed(() => this.pessoas.recebidoNaFatura(this.ref(), this.cartao()?.id));

  mudarMes(passo: number): void {
    this.refEscolhida.set(somarMeses(this.ref(), passo));
  }

  irPara(ref: Ref | null, cartaoId?: string): void {
    this.refEscolhida.set(ref);
    if (cartaoId) this.cartaoEscolhido.set(cartaoId);
  }
}
