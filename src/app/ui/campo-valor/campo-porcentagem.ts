import { Component, effect, ElementRef, input, model, viewChild } from '@angular/core';

/** Campo de porcentagem em centésimos: "33,5" ↔ 3350. */
@Component({
  selector: 'app-campo-porcentagem',
  template: `
    <input
      #campo
      type="text"
      inputmode="decimal"
      autocomplete="off"
      placeholder="0"
      [attr.aria-label]="rotulo()"
      (input)="digitar(campo)"
      (blur)="campo.value = formatar(centesimos())"
    />
    <span aria-hidden="true">%</span>
  `,
  styleUrl: './campo-valor.scss',
})
export class CampoPorcentagem {
  readonly centesimos = model.required<number>();
  readonly rotulo = input.required<string>();
  private readonly campo = viewChild.required<ElementRef<HTMLInputElement>>('campo');

  constructor() {
    effect(() => {
      const valor = this.centesimos();
      const campo = this.campo().nativeElement;
      // Não mexe no texto enquanto ele já representa o mesmo número ("33," e "33").
      if (this.ler(campo.value) !== valor) campo.value = this.formatar(valor);
    });
  }

  protected digitar(campo: HTMLInputElement): void {
    campo.value = campo.value.replace(/[^\d.,]/g, '');
    this.centesimos.set(this.ler(campo.value));
  }

  protected formatar(valor: number): string {
    return valor ? String(valor / 100).replace('.', ',') : '';
  }

  private ler(texto: string): number {
    const [inteiro = '', decimal = ''] = texto.replace('.', ',').split(',');
    return Number(inteiro.slice(0, 3) || 0) * 100 + Number(decimal.padEnd(2, '0').slice(0, 2));
  }
}
