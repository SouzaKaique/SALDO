import { Injectable, signal } from '@angular/core';
import { ItemFatura } from '../dados/compras.repo';

export type Escopo = 'todas' | 'esta';

export type PedidoCompra =
  | { tipo: 'nova' }
  | { tipo: 'editar'; item: ItemFatura; escopo: Escopo }
  | { tipo: 'estornar'; item: ItemFatura };

export type PassoLancamento =
  'detalhe' | 'anular' | 'igual' | 'personalizado' | 'editar' | 'excluir';

export interface PedidoLancamento {
  item: ItemFatura;
  /** Os gestos de deslizar abrem direto na escolha da pessoa. */
  passo?: PassoLancamento;
}

/** Painéis que podem abrir de qualquer tela. Quem desenha é o `App`. */
@Injectable({ providedIn: 'root' })
export class FolhasService {
  readonly compra = signal<PedidoCompra | null>(null);
  readonly lancamento = signal<PedidoLancamento | null>(null);

  novaCompra(): void {
    this.compra.set({ tipo: 'nova' });
  }
}
