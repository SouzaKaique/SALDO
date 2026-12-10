import { Component, inject, output, signal } from '@angular/core';
import { CadastrosStore } from '../../estado/cadastros.store';
import { ChipPessoa } from '../chip-pessoa/chip-pessoa';

/** Lista para escolher uma pessoa com um toque, ou cadastrar uma nova ali mesmo. */
@Component({
  selector: 'app-escolher-pessoa',
  imports: [ChipPessoa],
  template: `
    <ul class="limpa">
      @for (pessoa of cadastros.pessoas(); track pessoa.id) {
        <li>
          <button type="button" class="linha" (click)="escolhida.emit(pessoa.id)">
            <app-chip-pessoa
              [nome]="cadastros.nomeDe(pessoa.id)"
              [cor]="pessoa.cor"
              [tamanho]="32"
            />
          </button>
        </li>
      }
    </ul>
    <form (submit)="$event.preventDefault(); criar()">
      <input
        #nome
        class="form-control"
        aria-label="Nome da nova pessoa"
        placeholder="Nova pessoa"
        [value]="novo()"
        (input)="novo.set(nome.value)"
      />
      <button type="submit" class="btn btn-suave" [disabled]="!novo().trim()">Adicionar</button>
    </form>
  `,
  styles: `
    .linha {
      padding-inline: 0;
    }
    form {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
  `,
})
export class EscolherPessoa {
  protected readonly cadastros = inject(CadastrosStore);
  protected readonly novo = signal('');
  readonly escolhida = output<string>();

  protected async criar(): Promise<void> {
    if (!this.novo().trim()) return;
    const pessoa = await this.cadastros.adicionarPessoa(this.novo());
    this.escolhida.emit(pessoa.id);
  }
}
