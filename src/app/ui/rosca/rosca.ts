import { Component, computed, input } from '@angular/core';
import { formatarBRL, somar } from '../../dominio/dinheiro';
import { Segmento } from '../barra-divisao/barra-divisao';

const FOLGA = 1.2;

/** Gráfico de rosca em SVG. `pathLength=100` deixa medir os arcos em porcentagem. */
@Component({
  selector: 'app-rosca',
  template: `
    <svg viewBox="0 0 120 120" role="img" [attr.aria-label]="descricao()">
      @for (arco of arcos(); track arco.id) {
        <circle
          cx="60"
          cy="60"
          r="48"
          pathLength="100"
          [attr.stroke]="arco.cor"
          [attr.stroke-dasharray]="arco.traco"
          [attr.stroke-dashoffset]="arco.inicio"
        />
      }
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }
    svg {
      display: block;
      width: 100%;
      transform: rotate(-90deg);
    }
    circle {
      fill: none;
      stroke-width: 18;
    }
  `,
})
export class Rosca {
  readonly fatias = input.required<readonly Segmento[]>();

  protected readonly arcos = computed(() => {
    const fatias = this.fatias();
    const total = somar(fatias.map((f) => f.valor)) || 1;
    const folga = fatias.length > 1 ? FOLGA : 0;
    let acumulado = 0;
    return fatias.map(({ id, cor, valor }) => {
      const tamanho = (valor / total) * 100;
      const inicio = -acumulado;
      acumulado += tamanho;
      return {
        id,
        cor,
        inicio, // Uma fatia só: círculo inteiro, sem emenda.
        traco: folga ? `${Math.max(tamanho - folga, 0.4)} 100` : null,
      };
    });
  });

  protected readonly descricao = computed(
    () =>
      'Meus gastos por categoria. ' +
      this.fatias()
        .map((f) => `${f.nome}: ${formatarBRL(f.valor)}`)
        .join(', '),
  );
}
