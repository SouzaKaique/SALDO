import {
  afterNextRender,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { Icone } from '../icone/icone';
import { ligarArrasto } from './arrasto';

/** A partir daqui, soltar o dedo executa a ação. */
const LIMITE = 88;

/**
 * Linha que acompanha o dedo. Esquerda revela "Anular" e direita, "Dividir".
 * É só um atalho: as mesmas ações existem em botões ao tocar na linha.
 */
@Component({
  selector: 'app-linha-deslizavel',
  imports: [Icone],
  template: `
    <div class="fundo" #fundo aria-hidden="true">
      <span><app-icone nome="people" /> Dividir</span>
      <span>Anular <app-icone nome="slash-circle" /></span>
    </div>
    <div class="frente" #frente><ng-content /></div>
  `,
  styleUrl: './linha-deslizavel.scss',
})
export class LinhaDeslizavel {
  readonly ativa = input(true);
  readonly anular = output<void>();
  readonly dividir = output<void>();

  private readonly frente = viewChild.required<ElementRef<HTMLElement>>('frente');
  private readonly fundo = viewChild.required<ElementRef<HTMLElement>>('fundo');
  private passou = false;

  constructor() {
    const aoDestruir = inject(DestroyRef);
    afterNextRender(() => {
      const desligar = ligarArrasto(this.frente().nativeElement, {
        mover: (dx) => this.mover(dx),
        soltar: (dx) => this.soltar(dx),
      });
      aoDestruir.onDestroy(desligar);
    });
  }

  private mover(dx: number): void {
    if (!this.ativa()) return;
    const frente = this.frente().nativeElement;
    const fundo = this.fundo().nativeElement;
    // Depois do limite a linha fica "pesada": anda só um quarto do dedo.
    const distancia = Math.abs(dx);
    const suave = distancia <= LIMITE ? distancia : LIMITE + (distancia - LIMITE) / 4;
    frente.style.transition = 'none';
    frente.style.transform = `translateX(${Math.sign(dx) * suave}px)`;

    fundo.dataset['lado'] = dx > 0 ? 'direita' : 'esquerda';
    const passou = distancia >= LIMITE;
    if (passou && !this.passou) navigator.vibrate?.(10);
    this.passou = passou;
    fundo.classList.toggle('pronta', passou);
  }

  private soltar(dx: number): void {
    if (!this.ativa()) return;
    const { style } = this.frente().nativeElement;
    style.transition = '';
    style.transform = '';
    this.fundo().nativeElement.classList.remove('pronta');
    this.passou = false;
    if (Math.abs(dx) < LIMITE) return;
    if (dx < 0) this.anular.emit();
    else this.dividir.emit();
  }
}
