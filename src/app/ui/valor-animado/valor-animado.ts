import { Component, computed, effect, input, signal, untracked } from '@angular/core';
import { formatarBRL } from '../../dominio/dinheiro';

const DURACAO = 400;

/** Mostra um valor em reais e conta até o novo número quando ele muda. */
@Component({
  selector: 'app-valor-animado',
  template: `
    <span aria-hidden="true">{{ texto() }}</span>
    <span class="visually-hidden">{{ final() }}</span>
  `,
  host: { class: 'valor' },
})
export class ValorAnimado {
  readonly centavos = input.required<number>();

  private readonly exibido = signal<number | null>(null);
  protected readonly texto = computed(() => formatarBRL(this.exibido() ?? this.centavos()));
  protected readonly final = computed(() => formatarBRL(this.centavos()));

  constructor() {
    const semMovimento = matchMedia('(prefers-reduced-motion: reduce)');
    effect((aoLimpar) => {
      const destino = this.centavos();
      const origem = untracked(this.exibido);
      if (origem === null || origem === destino || semMovimento.matches || document.hidden) {
        this.exibido.set(destino);
        return;
      }
      let quadro = 0;
      const inicio = performance.now();
      const passo = (agora: number) => {
        const t = Math.min(Math.max((agora - inicio) / DURACAO, 0), 1);
        const suave = 1 - (1 - t) ** 3;
        this.exibido.set(Math.round(origem + (destino - origem) * suave));
        if (t < 1) quadro = requestAnimationFrame(passo);
      };
      quadro = requestAnimationFrame(passo);
      aoLimpar(() => cancelAnimationFrame(quadro));
    });
  }
}
