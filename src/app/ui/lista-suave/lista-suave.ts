import {
  afterNextRender,
  Directive,
  ElementRef,
  inject,
  Injector,
  input,
  OnChanges,
} from '@angular/core';

/**
 * Colapso suave: quando um item sai, os de baixo deslizam até o novo lugar.
 *
 * Técnica FLIP: mede onde cada item estava, deixa o navegador reposicionar e
 * anima da posição antiga para a nova usando só `transform`.
 */
@Directive({ selector: '[appListaSuave]' })
export class ListaSuave implements OnChanges {
  /** A própria lista mostrada: quando ela muda, os itens podem ter andado. */
  readonly itens = input.required<readonly unknown[]>({ alias: 'appListaSuave' });

  private readonly lista = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly semMovimento = matchMedia('(prefers-reduced-motion: reduce)');

  /** Roda antes de o Angular mexer nos itens: ainda dá para medir o lugar antigo. */
  ngOnChanges(): void {
    if (this.semMovimento.matches) return;
    const antes = this.medir();
    if (antes.size === 0) return;
    afterNextRender({ read: () => this.animar(antes) }, { injector: this.injector });
  }

  private medir(): Map<HTMLElement, number> {
    const itens = [...this.lista.children] as HTMLElement[];
    return new Map(itens.map((item) => [item, item.offsetTop] as const));
  }

  private animar(antes: Map<HTMLElement, number>): void {
    const inicio = this.lista.getBoundingClientRect().top;
    for (const [item, topo] of this.medir()) {
      const distancia = (antes.get(item) ?? topo) - topo;
      if (distancia === 0 || item.classList.contains('sai')) continue;
      // Fora da tela ninguém vê o movimento.
      if (inicio + topo > innerHeight || inicio + topo + item.offsetHeight < 0) continue;
      item.animate([{ transform: `translateY(${distancia}px)` }, { transform: 'none' }], {
        duration: 220,
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
      });
    }
  }
}
