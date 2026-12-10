import { Component, computed, input } from '@angular/core';
import { Nivel } from '../../dominio/comprometimento';

/**
 * Barra fina de "quanto já foi usado". O texto ao lado sempre diz o mesmo
 * em palavras, então ela é só visual e fica fora do leitor de tela.
 */
@Component({
  selector: 'app-medidor',
  template: `
    <span class="cheio" [class]="nivel()" [style.transform]="posicao()"></span>
    @for (marca of marcas(); track marca) {
      <span class="marca" [style.left.%]="marca"></span>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: block;
      height: 8px;
      overflow: hidden;
      background: var(--saldo-surface-2);
      border-radius: var(--raio-pill);
    }
    :host(.fino) {
      height: 4px;
    }
    .cheio {
      position: absolute;
      inset: 0;
      background: var(--saldo-muted);
      border-radius: inherit;
      transition:
        transform 280ms var(--ease-entra),
        background-color 280ms linear;
    }
    .ok {
      background: var(--saldo-receive);
    }
    .atencao {
      background: var(--saldo-warn);
    }
    .perigo {
      background: var(--saldo-danger);
    }
    /* Pequenos cortes mostram onde cada alerta começa. */
    .marca {
      position: absolute;
      inset-block: 0;
      width: 2px;
      margin-left: -1px;
      background: var(--saldo-bg);
    }
    @media (prefers-reduced-motion: reduce) {
      .cheio {
        transition: none;
      }
    }
  `,
  host: { 'aria-hidden': 'true' },
})
export class Medidor {
  /** De 0 a 1; acima disso a barra fica cheia. */
  readonly fracao = input.required<number>();
  /** Sem nível, a barra é neutra. */
  readonly nivel = input<Nivel | ''>('');
  /** Posições em %, de 0 a 100. */
  readonly marcas = input<readonly number[]>([]);

  protected readonly posicao = computed(() => {
    const fracao = Math.min(Math.max(this.fracao(), 0), 1);
    return `translateX(${(fracao - 1) * 100}%)`;
  });
}
