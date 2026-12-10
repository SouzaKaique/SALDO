import { Component, computed, input } from '@angular/core';

/** Círculo com a inicial na cor da pessoa, com ou sem o nome ao lado. */
@Component({
  selector: 'app-chip-pessoa',
  template: `
    <span
      class="circulo"
      [style.background]="cor()"
      [style.width.px]="tamanho()"
      [style.height.px]="tamanho()"
      [style.font-size.px]="tamanho() * 0.5"
      aria-hidden="true"
      >{{ inicial() }}</span
    >
    <span [class.visually-hidden]="soCirculo()">{{ nome() }}</span>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    .circulo {
      display: grid;
      flex: none;
      place-items: center;
      font-weight: 600;
      color: #121117;
      border-radius: 50%;
    }
  `,
})
export class ChipPessoa {
  readonly nome = input.required<string>();
  readonly cor = input.required<string>();
  readonly tamanho = input(24);
  readonly soCirculo = input(false);
  protected readonly inicial = computed(() => this.nome().trim().charAt(0).toUpperCase());
}
