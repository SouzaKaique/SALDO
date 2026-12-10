import { Component, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { novoId } from '../../dados/ids';
import { registrarRecebimento } from '../../dados/pessoas.repo';
import { formatarBRL } from '../../dominio/dinheiro';
import { FormaRecebimento } from '../../dominio/modelos';
import { RelogioService } from '../../estado/relogio.service';
import { CampoValor } from '../../ui/campo-valor/campo-valor';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

@Component({
  selector: 'app-recebimento-sheet',
  imports: [CampoValor, Sheet],
  template: `
    <app-sheet titulo="Registrar recebimento" (fechado)="fechado.emit()">
      <app-campo-valor
        class="grande"
        rotulo="Valor recebido"
        [autofoco]="true"
        [(centavos)]="valor"
      />
      <p class="rotulo">
        {{ nome() }} deve {{ formatarBRL(pendente()) }}. O valor abate primeiro as faturas mais
        antigas.
      </p>
      <div class="chips" role="radiogroup" aria-label="Forma">
        @for (opcao of formas; track opcao.id) {
          <button
            type="button"
            class="chip"
            role="radio"
            [attr.aria-checked]="forma() === opcao.id"
            (click)="forma.set(opcao.id)"
          >
            {{ opcao.nome }}
          </button>
        }
      </div>
      <div>
        <label class="form-label" for="recebimento-data">Data</label>
        <input
          #campoData
          id="recebimento-data"
          type="date"
          class="form-control"
          [value]="data()"
          (input)="data.set(campoData.value)"
        />
      </div>
      <div>
        <label class="form-label" for="recebimento-obs">Observação (opcional)</label>
        <input
          #campoObs
          id="recebimento-obs"
          class="form-control"
          autocomplete="off"
          [value]="observacao()"
          (input)="observacao.set(campoObs.value)"
        />
      </div>
      <button
        rodape
        type="button"
        class="btn btn-primary salvar"
        [disabled]="!valor() || !data()"
        (click)="salvar()"
      >
        Registrar
      </button>
    </app-sheet>
  `,
  styles: `
    .salvar {
      width: 100%;
    }
  `,
})
export class RecebimentoSheet implements OnInit {
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild.required(Sheet);

  readonly pessoaId = input.required<string>();
  readonly nome = input.required<string>();
  readonly pendente = input.required<number>();
  readonly fechado = output<void>();

  protected readonly formatarBRL = formatarBRL;
  protected readonly formas: { id: FormaRecebimento; nome: string }[] = [
    { id: 'pix', nome: 'Pix' },
    { id: 'dinheiro', nome: 'Dinheiro' },
    { id: 'outro', nome: 'Outro' },
  ];
  protected readonly valor = signal(0);
  protected readonly forma = signal<FormaRecebimento>('pix');
  protected readonly data = signal(inject(RelogioService).hoje());
  protected readonly observacao = signal('');
  private salvando = false;

  ngOnInit(): void {
    this.valor.set(this.pendente());
  }

  protected async salvar(): Promise<void> {
    if (this.salvando) return;
    this.salvando = true;
    const valorCentavos = this.valor();
    const observacao = this.observacao().trim();
    const desfazer = await registrarRecebimento({
      id: novoId(),
      pessoaId: this.pessoaId(),
      valorCentavos,
      data: this.data(),
      forma: this.forma(),
      ...(observacao ? { observacao } : {}),
    });
    this.toasts.confirmar(`${formatarBRL(valorCentavos)} recebidos`, desfazer);
    this.sheet().fechar();
  }
}
