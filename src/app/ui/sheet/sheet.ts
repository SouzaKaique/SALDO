import {
  afterNextRender,
  Component,
  ElementRef,
  inject,
  input,
  OnDestroy,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Icone } from '../icone/icone';

const SAIDA = 200;
const ARRASTE_PARA_FECHAR = 100;

/**
 * Painel que sobe de baixo no celular e vira modal centralizado no desktop.
 * Usa o <dialog> nativo: o navegador já prende o foco dentro dele, fecha com
 * Esc (ou o botão voltar do Android) e bloqueia o que está atrás.
 *
 * Quem usa mostra com @if e remove quando `fechado` for emitido.
 */
@Component({
  selector: 'app-sheet',
  imports: [Icone],
  template: `
    <dialog
      #caixa
      [class.saindo]="saindo()"
      aria-labelledby="sheet-titulo"
      (cancel)="$event.preventDefault(); fechar()"
      (pointerdown)="tocarFora($event)"
    >
      <header
        (pointerdown)="comecar($event)"
        (pointermove)="arrastar($event)"
        (pointerup)="soltar()"
        (pointercancel)="soltar()"
      >
        <span class="alca" aria-hidden="true"></span>
        <h2 id="sheet-titulo">{{ titulo() }}</h2>
        <button type="button" class="btn btn-icone" aria-label="Fechar" (click)="fechar()">
          <app-icone nome="x-lg" [tamanho]="18" />
        </button>
      </header>
      <div class="corpo"><ng-content /></div>
      <footer><ng-content select="[rodape]" /></footer>
    </dialog>
  `,
  styleUrl: './sheet.scss',
})
export class Sheet implements OnDestroy {
  readonly titulo = input.required<string>();
  readonly fechado = output<void>();

  private readonly caixa = viewChild.required<ElementRef<HTMLDialogElement>>('caixa');
  private readonly focoAnterior = inject(ElementRef).nativeElement.ownerDocument.activeElement;
  protected readonly saindo = signal(false);
  private inicioY: number | null = null;
  private deslocamento = 0;

  constructor() {
    afterNextRender(() => {
      this.caixa().nativeElement.showModal();
      document.body.style.overflow = 'hidden';
    });
  }

  ngOnDestroy(): void {
    document.body.style.overflow = '';
    if (this.focoAnterior instanceof HTMLElement) this.focoAnterior.focus({ preventScroll: true });
  }

  fechar(): void {
    if (this.saindo()) return;
    const caixa = this.caixa().nativeElement;
    caixa.style.setProperty('--arraste', `${this.deslocamento}px`);
    this.saindo.set(true);
    setTimeout(() => {
      caixa.close();
      this.fechado.emit();
    }, SAIDA);
  }

  /** Clique no fundo escurecido chega ao <dialog>, mas fora do retângulo dele. */
  protected tocarFora(evento: PointerEvent): void {
    if (evento.target !== this.caixa().nativeElement) return;
    const area = this.caixa().nativeElement.getBoundingClientRect();
    const dentro =
      evento.clientX >= area.left &&
      evento.clientX <= area.right &&
      evento.clientY >= area.top &&
      evento.clientY <= area.bottom;
    if (!dentro) this.fechar();
  }

  protected comecar(evento: PointerEvent): void {
    if (evento.pointerType === 'mouse' || (evento.target as Element).closest('button')) return;
    this.inicioY = evento.clientY;
    (evento.currentTarget as Element).setPointerCapture(evento.pointerId);
  }

  protected arrastar(evento: PointerEvent): void {
    if (this.inicioY === null) return;
    this.deslocamento = Math.max(evento.clientY - this.inicioY, 0);
    const { style } = this.caixa().nativeElement;
    style.transition = 'none';
    style.transform = `translateY(${this.deslocamento}px)`;
  }

  protected soltar(): void {
    if (this.inicioY === null) return;
    this.inicioY = null;
    if (this.deslocamento > ARRASTE_PARA_FECHAR) return this.fechar();
    this.deslocamento = 0;
    const { style } = this.caixa().nativeElement;
    style.transition = '';
    style.transform = '';
  }
}
