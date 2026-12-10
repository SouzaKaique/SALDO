import { Component, input, model } from '@angular/core';

@Component({
  selector: 'app-escolher-cor',
  template: `
    <p class="form-label">Cor</p>
    <div class="cores" role="radiogroup" aria-label="Cor">
      @for (opcao of cores(); track opcao; let i = $index) {
        <button
          type="button"
          role="radio"
          [attr.aria-label]="'Cor ' + (i + 1)"
          [attr.aria-checked]="opcao === cor()"
          [style.--cor]="opcao"
          (click)="cor.set(opcao)"
        ></button>
      }
    </div>
  `,
})
export class EscolherCor {
  readonly cores = input.required<readonly string[]>();
  readonly cor = model.required<string>();
}
