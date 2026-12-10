import {
  Component,
  computed,
  inject,
  input,
  OnInit,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { db } from '../../dados/banco';
import { CORES } from '../../dados/iniciais';
import { novoId } from '../../dados/ids';
import { excluirPessoa } from '../../dados/pessoas.repo';
import { Pessoa } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { EscolherCor } from '../../ui/escolher-cor/escolher-cor';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

@Component({
  selector: 'app-pessoa-sheet',
  imports: [EscolherCor, Sheet],
  template: `
    <app-sheet [titulo]="pessoa() ? 'Editar pessoa' : 'Nova pessoa'" (fechado)="terminar()">
      <div>
        <label class="form-label" for="pessoa-nome">Nome</label>
        <input
          #campoNome
          id="pessoa-nome"
          class="form-control"
          autocomplete="off"
          autofocus
          [value]="nome()"
          (input)="nome.set(campoNome.value)"
        />
      </div>
      <div>
        <label class="form-label" for="pessoa-apelido">Apelido (opcional)</label>
        <input
          #campoApelido
          id="pessoa-apelido"
          class="form-control"
          autocomplete="off"
          [value]="apelido()"
          (input)="apelido.set(campoApelido.value)"
        />
      </div>
      <div>
        <label class="form-label" for="pessoa-telefone">Telefone com DDD (opcional)</label>
        <input
          #campoTelefone
          id="pessoa-telefone"
          class="form-control"
          type="tel"
          autocomplete="off"
          [value]="telefone()"
          (input)="telefone.set(campoTelefone.value)"
        />
      </div>
      <app-escolher-cor [cores]="cores" [(cor)]="cor" />
      @if (aviso()) {
        <p class="texto-alerta" role="alert">{{ aviso() }}</p>
      }
      @if (pessoa()) {
        <button type="button" class="btn btn-perigo" (click)="excluir()">Excluir pessoa</button>
      }
      <button
        rodape
        type="button"
        class="btn btn-primary salvar"
        [disabled]="!valida()"
        (click)="salvar()"
      >
        Salvar
      </button>
    </app-sheet>
  `,
  styles: `
    .salvar {
      width: 100%;
    }
  `,
})
export class PessoaSheet implements OnInit {
  private readonly cadastros = inject(CadastrosStore);
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild.required(Sheet);

  readonly pessoa = input<Pessoa>();
  readonly fechado = output<void>();
  readonly excluida = output<void>();

  protected readonly cores = CORES;
  protected readonly nome = signal('');
  protected readonly apelido = signal('');
  protected readonly telefone = signal('');
  protected readonly cor = signal(CORES[0]);
  protected readonly aviso = signal('');
  protected readonly valida = computed(() => !!this.nome().trim());
  private foiExcluida = false;

  ngOnInit(): void {
    const pessoa = this.pessoa();
    this.nome.set(pessoa?.nome ?? '');
    this.apelido.set(pessoa?.apelido ?? '');
    this.telefone.set(pessoa?.telefone ?? '');
    this.cor.set(pessoa?.cor ?? this.cadastros.proximaCor());
  }

  protected async salvar(): Promise<void> {
    const apelido = this.apelido().trim();
    const telefone = this.telefone().trim();
    await db.pessoas.put({
      id: this.pessoa()?.id ?? novoId(),
      nome: this.nome().trim(),
      cor: this.cor(),
      ...(apelido ? { apelido } : {}),
      ...(telefone ? { telefone } : {}),
    });
    this.toasts.confirmar('Pessoa salva');
    this.sheet().fechar();
  }

  protected async excluir(): Promise<void> {
    const pessoa = this.pessoa()!;
    if (!(await excluirPessoa(pessoa.id))) {
      this.aviso.set(
        'Esta pessoa tem compras, recebimentos, regras ou assinaturas, então não pode ser excluída.',
      );
      return;
    }
    this.foiExcluida = true;
    this.toasts.confirmar('Pessoa excluída', async () => {
      await db.pessoas.put(pessoa);
    });
    this.sheet().fechar();
  }

  protected terminar(): void {
    this.fechado.emit();
    if (this.foiExcluida) this.excluida.emit();
  }
}
