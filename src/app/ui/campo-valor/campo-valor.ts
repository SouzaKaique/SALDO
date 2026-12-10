import { Component, computed, input, model } from '@angular/core';
import { digitosParaCentavos, formatarDecimal } from '../../dominio/dinheiro';

/** Campo de dinheiro com máscara: digitar 1 2 5 0 mostra 0,01 → 0,12 → 1,25 → 12,50. */
@Component({
  selector: 'app-campo-valor',
  template: `
    <span aria-hidden="true">R$</span>
    <input
      #campo
      type="text"
      inputmode="numeric"
      autocomplete="off"
      [id]="idCampo()"
      [attr.aria-label]="rotulo() || null"
      [attr.autofocus]="autofoco() ? '' : null"
      [value]="texto()"
      placeholder="0,00"
      (input)="digitar(campo)"
    />
  `,
  styleUrl: './campo-valor.scss',
})
export class CampoValor {
  readonly centavos = model.required<number>();
  readonly idCampo = input('');
  readonly rotulo = input('');
  /** Recebe o foco quando o painel em que está abrir. */
  readonly autofoco = input(false);

  protected readonly texto = computed(() =>
    this.centavos() ? formatarDecimal(this.centavos()) : '',
  );

  protected digitar(campo: HTMLInputElement): void {
    this.centavos.set(digitosParaCentavos(campo.value));
    // Reescreve sempre: se a pessoa digitou uma letra, o signal não muda.
    campo.value = this.texto();
  }
}
