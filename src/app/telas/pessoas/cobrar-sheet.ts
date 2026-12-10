import {
  Component,
  computed,
  ElementRef,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { ItemFatura } from '../../dados/compras.repo';
import {
  ItemCobranca,
  linkWhatsApp,
  montarCobranca,
  telefoneInternacional,
} from '../../dominio/cobranca';
import { formatarRef } from '../../dominio/datas';
import { Pessoa, Ref } from '../../dominio/modelos';
import { SituacaoDivida } from '../../dominio/recebimentos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { ConfigStore } from '../../estado/config.store';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';

/** Mensagem de cobrança pronta, que ainda pode ser editada antes de enviar. */
@Component({
  selector: 'app-cobrar-sheet',
  imports: [Icone, Sheet],
  template: `
    <app-sheet titulo="Cobrar" (fechado)="fechado.emit()">
      @if (faturas().length > 1) {
        <div class="chips" role="radiogroup" aria-label="Fatura">
          @for (fatura of faturas(); track fatura.ref) {
            <button
              type="button"
              class="chip"
              role="radio"
              [attr.aria-checked]="fatura.ref === ref()"
              (click)="ref.set(fatura.ref)"
            >
              {{ formatarRef(fatura.ref) }}
            </button>
          }
        </div>
      }
      <div>
        <label class="form-label" for="cobranca-texto">Mensagem</label>
        <textarea
          #campo
          id="cobranca-texto"
          class="form-control"
          rows="8"
          [value]="texto()"
          (input)="texto.set(campo.value)"
        ></textarea>
      </div>
      @if (!config.config().chavePix) {
        <p class="rotulo">
          Para incluir sua chave Pix, cadastre em Mais, na opção Alertas e cobrança.
        </p>
      }
      @if (!temTelefone()) {
        <p class="rotulo">Sem telefone com DDD cadastrado, o WhatsApp vai pedir o contato.</p>
      }
      <div rodape class="botoes">
        <button type="button" class="btn btn-suave" (click)="copiar()">
          <app-icone [nome]="copiado() ? 'check-lg' : 'clipboard'" />
          <span aria-live="polite">{{ copiado() ? 'Copiado' : 'Copiar' }}</span>
        </button>
        <a class="btn btn-primary" [href]="link()" target="_blank" rel="noopener noreferrer">
          <app-icone nome="whatsapp" /> WhatsApp
        </a>
      </div>
    </app-sheet>
  `,
  styles: `
    .botoes {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    textarea {
      resize: vertical;
    }
  `,
})
export class CobrarSheet {
  private readonly cadastros = inject(CadastrosStore);
  protected readonly config = inject(ConfigStore);
  private readonly campo = viewChild.required<ElementRef<HTMLTextAreaElement>>('campo');

  readonly pessoa = input.required<Pessoa>();
  readonly situacoes = input.required<readonly SituacaoDivida[]>();
  readonly itens = input.required<readonly ItemFatura[]>();
  readonly fechado = output<void>();

  protected readonly formatarRef = formatarRef;
  protected readonly copiado = signal(false);

  /** Faturas com algo a pagar, da mais antiga para a mais nova, somando os cartões. */
  protected readonly faturas = computed(() => {
    const porRef = new Map<Ref, { ref: Ref; pago: number; pendente: number }>();
    for (const { ref, pago, pendente } of this.situacoes()) {
      const soma = porRef.get(ref) ?? { ref, pago: 0, pendente: 0 };
      porRef.set(ref, { ref, pago: soma.pago + pago, pendente: soma.pendente + pendente });
    }
    return [...porRef.values()]
      .filter((fatura) => fatura.pendente > 0)
      .sort((a, b) => a.ref.localeCompare(b.ref));
  });

  /** Começa na fatura atual ou, se ela já foi quitada, na pendente mais próxima. */
  protected readonly ref = linkedSignal(() => {
    const ate = this.faturas().filter((fatura) => fatura.ref <= this.cadastros.refAtual());
    return (ate.at(-1) ?? this.faturas().at(0))?.ref ?? this.cadastros.refAtual();
  });

  protected readonly texto = linkedSignal(() => {
    const ref = this.ref();
    const fatura = this.faturas().find((f) => f.ref === ref);
    return montarCobranca({
      nome: this.cadastros.nomeDe(this.pessoa().id),
      ref,
      itens: this.itensDa(ref),
      pago: fatura?.pago ?? 0,
      pendente: fatura?.pendente ?? 0,
      anteriores: this.faturas().filter((f) => f.ref < ref),
      chavePix: this.config.config().chavePix,
    });
  });

  protected readonly temTelefone = computed(() => !!telefoneInternacional(this.pessoa().telefone));
  protected readonly link = computed(() => linkWhatsApp(this.texto(), this.pessoa().telefone));

  private itensDa(ref: Ref): ItemCobranca[] {
    return this.itens()
      .filter((item) => item.lancamento.faturaRef === ref)
      .map(({ descricao, data, partes, compra, lancamento }) => ({
        descricao,
        data,
        valorCentavos: partes.get(this.pessoa().id) ?? 0,
        parcela:
          lancamento.tipo === 'compra' && compra && compra.parcelas > 1
            ? `${lancamento.numeroParcela}/${compra.parcelas}`
            : undefined,
      }))
      .sort((a, b) => a.data.localeCompare(b.data));
  }

  protected async copiar(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.texto());
    } catch {
      // Sem HTTPS (abrindo pelo IP da rede) ou sem permissão: jeito antigo de copiar.
      this.campo().nativeElement.select();
      if (!document.execCommand('copy')) return; // o texto fica selecionado para copiar à mão
    }
    navigator.vibrate?.(10);
    this.copiado.set(true);
    setTimeout(() => this.copiado.set(false), 2000);
  }
}
