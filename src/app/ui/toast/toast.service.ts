import { Injectable, signal } from '@angular/core';
import { Desfazer } from '../../dados/compras.repo';

export interface AcaoAviso {
  nome: string;
  executar: () => Promise<void>;
}

export interface Aviso {
  id: number;
  texto: string;
  acao?: AcaoAviso;
}

const TEMPO_PADRAO = 5000;
const TEMPO_LONGO = 15_000;

@Injectable({ providedIn: 'root' })
export class ToastService {
  private readonly atual = signal<Aviso | null>(null);
  readonly aviso = this.atual.asReadonly();
  private relogio?: ReturnType<typeof setTimeout>;
  private proximoId = 0;

  /** Mostra por 5 segundos. Com `desfazer`, aparece o botão "Desfazer". */
  mostrar(texto: string, desfazer?: Desfazer): void {
    this.abrir(texto, desfazer && { nome: 'Desfazer', executar: desfazer }, TEMPO_PADRAO);
  }

  /** Aviso que chega sem a pessoa pedir: fica mais tempo na tela. */
  mostrarAcao(texto: string, acao: AcaoAviso): void {
    this.abrir(texto, acao, TEMPO_LONGO);
  }

  private abrir(texto: string, acao: AcaoAviso | undefined, tempo: number): void {
    clearTimeout(this.relogio);
    this.atual.set({ id: ++this.proximoId, texto, acao });
    this.relogio = setTimeout(() => this.atual.set(null), tempo);
  }

  /** Para ações concluídas: vibra de leve (onde houver suporte) e avisa. */
  confirmar(texto: string, desfazer?: Desfazer): void {
    navigator.vibrate?.(10);
    this.mostrar(texto, desfazer);
  }

  async executarAcao(): Promise<void> {
    const acao = this.atual()?.acao;
    clearTimeout(this.relogio);
    this.atual.set(null);
    try {
      await acao?.executar();
    } catch {
      this.mostrar('Não foi possível concluir.');
    }
  }
}
