import { Component, computed, input } from '@angular/core';
import { ICONES } from './icones';

@Component({
  selector: 'app-icone',
  template: `
    <svg viewBox="0 0 16 16" [attr.width]="tamanho()" [attr.height]="tamanho()" aria-hidden="true">
      @for (caminho of caminhos(); track $index) {
        <path [attr.d]="caminho.d" [attr.fill-rule]="caminho.vazado ? 'evenodd' : null" />
      }
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }
    svg {
      fill: currentColor;
    }
  `,
})
export class Icone {
  readonly nome = input.required<string>();
  readonly tamanho = input(20);
  protected readonly caminhos = computed(() => ICONES[this.nome()] ?? ICONES['tag']);
}
