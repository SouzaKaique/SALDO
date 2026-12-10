import { Component, computed, input } from '@angular/core';
import { formatarBRL, somar } from '../../dominio/dinheiro';

export interface Segmento {
  id: string;
  nome: string;
  cor: string;
  valor: number;
}

/**
 * Elemento-assinatura do app. Cada segmento ocupa a barra inteira e só é
 * empurrado para o lado (`translateX`) até o ponto em que começa; o seguinte
 * cobre o resto. Assim a animação usa só transform, sem recalcular o layout.
 */
@Component({
  selector: 'app-barra-divisao',
  template: `
    @for (parte of partes(); track parte.id) {
      <span [style.background]="parte.cor" [style.transform]="parte.posicao"></span>
    }
    <span class="resto" [style.transform]="fim()"></span>
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      height: 16px;
      overflow: hidden;
      background: var(--saldo-surface-2);
      border-radius: var(--raio-pill);
    }
    :host(.mini) {
      height: 4px;
    }
    span {
      position: absolute;
      inset: 0;
      /* A sombra à esquerda faz o espaço entre um segmento e outro. */
      box-shadow: -2px 0 0 var(--fundo-barra, var(--saldo-surface));
      transition: transform 280ms var(--ease-entra);
    }
    .resto {
      background: var(--saldo-surface-2);
    }
    @starting-style {
      span {
        transform: translateX(100%);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      span {
        transition: none;
      }
    }
  `,
  host: {
    role: 'img',
    '[attr.aria-label]': 'descricao()',
  },
})
export class BarraDivisao {
  readonly segmentos = input.required<readonly Segmento[]>();
  /** Quando a divisão ainda não fecha, o que falta aparece vazio no fim. */
  readonly total = input(0);

  private readonly base = computed(() =>
    Math.max(Math.abs(this.total()), somar(this.segmentos().map((s) => Math.abs(s.valor))), 1),
  );

  protected readonly partes = computed(() => {
    let acumulado = 0;
    return this.segmentos().map((segmento) => {
      const posicao = `translateX(${(acumulado / this.base()) * 100}%)`;
      acumulado += Math.abs(segmento.valor);
      return { ...segmento, posicao };
    });
  });

  protected readonly fim = computed(() => {
    const ocupado = somar(this.segmentos().map((s) => Math.abs(s.valor)));
    // Barra cheia: sai de vez, para a sombra não aparecer na ponta direita.
    return ocupado >= this.base()
      ? 'translateX(110%)'
      : `translateX(${(ocupado / this.base()) * 100}%)`;
  });

  protected readonly descricao = computed(() => {
    const textos = this.segmentos().map((s) => `${s.nome}: ${formatarBRL(s.valor)}`);
    return `Divisão. ${textos.join(', ') || 'Sem valores'}`;
  });
}
