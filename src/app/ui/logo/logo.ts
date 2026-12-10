import { Component, input } from '@angular/core';

const TRACO = 'M50 15H25.5a8.5 8.5 0 0 0 0 17h13a8.5 8.5 0 0 1 0 17H14';

/** O "s" cortado ao meio: em cima a minha parte, embaixo o resto da conta. */
@Component({
  selector: 'app-logo',
  template: `
    <svg viewBox="0 0 64 64" [attr.width]="tamanho()" [attr.height]="tamanho()" aria-hidden="true">
      <!-- Cada <svg> interno recorta metade da mesma letra. -->
      <svg width="64" height="30.5" viewBox="0 0 64 30.5">
        <path class="minha" [attr.d]="traco" />
      </svg>
      <svg y="33.5" width="64" height="30.5" viewBox="0 33.5 64 30.5">
        <path class="resto" [attr.d]="traco" />
      </svg>
    </svg>
    @if (comNome()) {
      <span>saldo</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }
    path {
      fill: none;
      stroke-width: 12.5;
    }
    .minha {
      stroke: var(--saldo-accent);
    }
    .resto {
      stroke: var(--saldo-logo-resto);
    }
    span {
      font: 700 1.5rem / 1 var(--fonte-titulo);
      letter-spacing: -0.03em;
    }
  `,
})
export class Logo {
  readonly tamanho = input(28);
  readonly comNome = input(false);
  protected readonly traco = TRACO;
}
