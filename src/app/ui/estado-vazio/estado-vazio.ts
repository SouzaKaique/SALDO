import { Component, input } from '@angular/core';
import { Logo } from '../logo/logo';

@Component({
  selector: 'app-estado-vazio',
  imports: [Logo],
  template: `
    <app-logo [tamanho]="56" />
    <h2>{{ titulo() }}</h2>
    <p class="rotulo">{{ texto() }}</p>
    <ng-content />
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 8px;
      align-items: center;
      padding: 40px 24px;
      text-align: center;
    }
    app-logo {
      margin-bottom: 8px;
      opacity: 0.6;
    }
    p {
      max-width: 36ch;
      margin-bottom: 8px;
    }
  `,
})
export class EstadoVazio {
  readonly titulo = input.required<string>();
  readonly texto = input('');
}
