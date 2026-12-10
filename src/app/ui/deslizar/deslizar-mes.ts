import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';
import { ligarArrasto } from './arrasto';

const LIMITE = 60;
/** O bloco anda menos que o dedo: é só um sinal de que o gesto foi entendido. */
const PROPORCAO = 0.25;

/** Deslizar para a esquerda vai para o mês seguinte; para a direita, o anterior. */
@Directive({
  selector: '[appDeslizarMes]',
  host: { class: 'desliza-mes' },
})
export class DeslizarMes {
  readonly mudou = output<1 | -1>({ alias: 'appDeslizarMes' });

  constructor() {
    const elemento = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const { style } = elemento;
    const desligar = ligarArrasto(elemento, {
      mover: (dx) => {
        style.transition = 'none';
        style.transform = `translateX(${dx * PROPORCAO}px)`;
      },
      soltar: (dx) => {
        style.transition = '';
        style.transform = '';
        if (Math.abs(dx) >= LIMITE) this.mudou.emit(dx < 0 ? 1 : -1);
      },
    });
    inject(DestroyRef).onDestroy(desligar);
  }
}
