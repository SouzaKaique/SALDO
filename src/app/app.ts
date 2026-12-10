import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AssinaturasService } from './estado/assinaturas.service';
import { AtualizacaoService } from './estado/atualizacao.service';
import { ConfigStore } from './estado/config.store';
import { FolhasService } from './estado/folhas.service';
import { Navegacao } from './layout/navegacao';
import { CompraSheet } from './telas/compra/compra-sheet';
import { LancamentoSheet } from './telas/compra/lancamento-sheet';
import { Toast } from './ui/toast/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Navegacao, Toast, CompraSheet, LancamentoSheet],
  template: `
    <app-navegacao />
    <main><router-outlet /></main>
    <app-toast />

    <!-- @defer: o código dos painéis só é baixado quando o primeiro abre. -->
    @if (folhas.lancamento(); as pedido) {
      @defer (on immediate) {
        <app-lancamento-sheet
          [item]="pedido.item"
          [passoInicial]="pedido.passo ?? 'detalhe'"
          (fechado)="folhas.lancamento.set(null)"
        />
      }
    }
    @if (folhas.compra(); as pedido) {
      @defer (on immediate) {
        <app-compra-sheet [pedido]="pedido" (fechado)="folhas.compra.set(null)" />
      }
    }
  `,
  styles: `
    main {
      max-width: 992px;
      padding: calc(12px + env(safe-area-inset-top)) 16px
        calc(var(--altura-abas) + 48px + env(safe-area-inset-bottom));
      margin: 0 auto;
      /* O gesto de trocar de mês não pode criar rolagem lateral. */
      overflow-x: clip;
    }
    @media (min-width: 768px) {
      :host {
        display: block;
        padding-left: 232px;
      }
      main {
        padding-top: 32px;
        padding-bottom: 48px;
      }
    }
  `,
})
export class App {
  protected readonly folhas = inject(FolhasService);

  constructor() {
    inject(ConfigStore); // liga o tema logo no começo
    inject(AtualizacaoService);
    inject(AssinaturasService);
  }
}
