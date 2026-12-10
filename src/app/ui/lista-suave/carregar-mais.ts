import { DestroyRef, Directive, ElementRef, inject, output } from '@angular/core';

/** Quantos itens cada lista desenha de início e acrescenta a cada vez. */
export const POR_VEZ = 30;
/** Acima disso a lista deixa de animar a saída dos itens. */
export const MAXIMO_ANIMADO = 100;

/**
 * Marcador no fim de uma lista longa. Avisa quando está chegando perto da tela,
 * para a lista desenhar mais itens antes de a pessoa ver o fim.
 */
@Directive({ selector: '[appCarregarMais]' })
export class CarregarMais {
  readonly perto = output<void>({ alias: 'appCarregarMais' });

  constructor() {
    const observador = new IntersectionObserver(
      ([marcador]) => marcador.isIntersecting && this.perto.emit(),
      { rootMargin: '1200px' },
    );
    observador.observe(inject<ElementRef<HTMLElement>>(ElementRef).nativeElement);
    inject(DestroyRef).onDestroy(() => observador.disconnect());
  }
}
