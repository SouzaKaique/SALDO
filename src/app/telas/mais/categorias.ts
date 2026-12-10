import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { db } from '../../dados/banco';
import { excluirCategoria } from '../../dados/categorias.repo';
import { CORES, ICONES_CATEGORIA } from '../../dados/iniciais';
import { novoId } from '../../dados/ids';
import { formatarBRL } from '../../dominio/dinheiro';
import { Categoria, CATEGORIA_OUTROS } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { CampoValor } from '../../ui/campo-valor/campo-valor';
import { EscolherCor } from '../../ui/escolher-cor/escolher-cor';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

const NOVA = (): Categoria => ({ id: novoId(), nome: '', icone: 'tag', cor: CORES[0] });

@Component({
  selector: 'app-categorias',
  imports: [CampoValor, EscolherCor, Icone, RouterLink, Sheet],
  template: `
    <div class="tela">
      <header class="topo">
        <a class="btn btn-icone" routerLink="/mais" aria-label="Voltar para Mais">
          <app-icone nome="chevron-left" />
        </a>
        <h1>Categorias</h1>
        <button type="button" class="btn btn-icone" aria-label="Nova categoria" (click)="abrir()">
          <app-icone nome="plus-lg" />
        </button>
      </header>
      <ul class="limpa card lista-card">
        @for (categoria of cadastros.categorias(); track categoria.id) {
          <li>
            <button type="button" class="linha" (click)="abrir(categoria)">
              <span class="bolinha" [style.background]="categoria.cor"></span>
              <span class="linha-texto">
                {{ categoria.nome }}
                @if (categoria.limiteMensalCentavos; as limite) {
                  <span class="rotulo bloco valor"
                    >Limite de {{ formatarBRL(limite) }} por mês</span
                  >
                }
              </span>
              <app-icone [nome]="categoria.icone" />
            </button>
          </li>
        }
      </ul>
    </div>

    @if (edicao(); as categoria) {
      <app-sheet
        [titulo]="existe() ? 'Editar categoria' : 'Nova categoria'"
        (fechado)="edicao.set(null)"
      >
        <div>
          <label class="form-label" for="categoria-nome">Nome</label>
          <input
            #nome
            id="categoria-nome"
            class="form-control"
            [value]="categoria.nome"
            (input)="mudar({ nome: nome.value })"
          />
        </div>
        <div>
          <label class="form-label" for="categoria-limite">Limite por mês (opcional)</label>
          <app-campo-valor
            idCampo="categoria-limite"
            [centavos]="categoria.limiteMensalCentavos ?? 0"
            (centavosChange)="mudar({ limiteMensalCentavos: $event || undefined })"
          />
          <p class="rotulo ajuda">Conta só a sua parte no cartão. Gastos fixos ficam de fora.</p>
        </div>
        <div>
          <p class="form-label">Ícone</p>
          <div class="icones" role="radiogroup" aria-label="Ícone">
            @for (icone of icones; track icone; let i = $index) {
              <button
                type="button"
                class="btn btn-icone"
                role="radio"
                [attr.aria-label]="'Ícone ' + (i + 1)"
                [attr.aria-checked]="icone === categoria.icone"
                (click)="mudar({ icone })"
              >
                <app-icone [nome]="icone" />
              </button>
            }
          </div>
        </div>
        <app-escolher-cor
          [cores]="cores()"
          [cor]="categoria.cor"
          (corChange)="mudar({ cor: $event })"
        />
        @if (existe() && categoria.id !== OUTROS) {
          <p class="rotulo">Ao excluir, as compras desta categoria passam para "Outros".</p>
          <button type="button" class="btn btn-perigo" (click)="excluir()">
            Excluir categoria
          </button>
        }
        <button
          rodape
          type="button"
          class="btn btn-primary salvar"
          [disabled]="!categoria.nome.trim()"
          (click)="salvar()"
        >
          Salvar
        </button>
      </app-sheet>
    }
  `,
  styleUrl: './cadastro.scss',
})
export class Categorias {
  protected readonly cadastros = inject(CadastrosStore);
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild(Sheet);

  protected readonly formatarBRL = formatarBRL;
  protected readonly OUTROS = CATEGORIA_OUTROS;
  protected readonly icones = ICONES_CATEGORIA;
  protected readonly edicao = signal<Categoria | null>(null);
  protected readonly existe = computed(() =>
    this.cadastros.categorias().some((c) => c.id === this.edicao()?.id),
  );
  /** Inclui a cor atual mesmo quando ela não está na paleta padrão. */
  protected readonly cores = computed(() => {
    const atuais = this.cadastros.categorias().map((c) => c.cor);
    return [...new Set([...CORES, ...atuais])];
  });

  protected abrir(categoria: Categoria = NOVA()): void {
    this.edicao.set({ ...categoria });
  }

  protected mudar(campos: Partial<Categoria>): void {
    this.edicao.update((categoria) => categoria && { ...categoria, ...campos });
  }

  protected async salvar(): Promise<void> {
    const categoria = this.edicao()!;
    await db.categorias.put({ ...categoria, nome: categoria.nome.trim() });
    this.toasts.confirmar('Categoria salva');
    this.sheet()?.fechar();
  }

  protected async excluir(): Promise<void> {
    await excluirCategoria(this.edicao()!.id);
    this.toasts.confirmar('Categoria excluída');
    this.sheet()?.fechar();
  }
}
