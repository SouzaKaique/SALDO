import { Component, inject } from '@angular/core';
import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast',
  template: `
    <div role="status" aria-live="polite">
      @for (aviso of avisos(); track aviso.id) {
        <div class="aviso" animate.enter="entra" animate.leave="sai">
          <span>{{ aviso.texto }}</span>
          @if (aviso.acao; as acao) {
            <button type="button" class="btn btn-texto" (click)="toasts.executarAcao()">
              {{ acao.nome }}
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    :host {
      position: fixed;
      inset: auto 16px calc(var(--altura-abas) + 32px + env(safe-area-inset-bottom));
      z-index: 20;
      pointer-events: none;
    }
    [role='status'] {
      position: relative;
      display: grid;
      justify-items: center;
    }
    .aviso {
      display: flex;
      grid-area: 1 / 1;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      width: min(100%, 420px);
      min-height: 52px;
      padding: 4px 8px 4px 16px;
      font-size: 0.9375rem;
      pointer-events: auto;
      background: var(--saldo-surface-2);
      border: 1px solid var(--saldo-linha);
      border-radius: var(--raio-controle);
      box-shadow: 0 8px 24px rgb(0 0 0 / 25%);
    }
    /* O aviso que sai fica exatamente atrás do que entra. */
    .aviso.sai {
      position: static;
      width: min(100%, 420px);
    }
    @media (min-width: 768px) {
      :host {
        bottom: 24px;
      }
    }
  `,
})
export class Toast {
  protected readonly toasts = inject(ToastService);
  protected avisos() {
    const aviso = this.toasts.aviso();
    return aviso ? [aviso] : [];
  }
}
