import { Component, computed, inject, input } from '@angular/core';
import { ItemFatura } from '../../dados/compras.repo';
import { formatarDiaMes, formatarRef } from '../../dominio/datas';
import { formatarBRL } from '../../dominio/dinheiro';
import { EU } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { FolhasService } from '../../estado/folhas.service';
import { BarraDivisao } from '../barra-divisao/barra-divisao';
import { ChipPessoa } from '../chip-pessoa/chip-pessoa';
import { Icone } from '../icone/icone';

/** Linha de compra. Tocar abre o painel com as ações. */
@Component({
  selector: 'app-item-fatura',
  imports: [BarraDivisao, ChipPessoa, Icone],
  template: `
    <button type="button" (click)="folhas.lancamento.set({ item: item() })">
      <span class="categoria" [style.color]="categoria().cor">
        <app-icone [nome]="categoria().icone" />
      </span>
      <span class="texto">
        <span class="descricao">{{ item().descricao }}</span>
        <span class="rotulo">{{ detalhe() }}</span>
      </span>
      <span class="valores">
        <span class="valor destaque">{{ destaque() }}</span>
        @if (secundario()) {
          <span class="rotulo valor">{{ secundario() }}</span>
        }
      </span>
      @if (dividida()) {
        <span class="divisao">
          <span class="pessoas">
            @for (s of segmentos(); track s.id) {
              @if (s.id !== EU) {
                <app-chip-pessoa class="rotulo" [nome]="s.nome" [cor]="s.cor" [tamanho]="18" />
              }
            }
          </span>
          <app-barra-divisao class="mini" [segmentos]="segmentos()" />
        </span>
      }
    </button>
  `,
  styleUrl: './item-fatura.scss',
})
export class ItemFaturaLinha {
  private readonly cadastros = inject(CadastrosStore);
  protected readonly folhas = inject(FolhasService);
  protected readonly EU = EU;

  readonly item = input.required<ItemFatura>();
  /** Na tela da pessoa, mostra a parte dela e o mês da fatura. */
  readonly pessoaId = input<string>();
  readonly mostrarFatura = input(false);

  protected readonly categoria = computed(() => this.cadastros.categoria(this.item().categoriaId));
  protected readonly segmentos = computed(() => this.cadastros.segmentos(this.item().partes));
  protected readonly dividida = computed(() => this.segmentos().some((s) => s.id !== EU));

  protected readonly detalhe = computed(() => {
    const { data, compra, lancamento } = this.item();
    const partes = [formatarDiaMes(data)];
    if (lancamento.tipo === 'estorno') partes.push('estorno');
    else if (compra && compra.parcelas > 1) {
      partes.push(`${lancamento.numeroParcela}/${compra.parcelas}`);
      // Criada pela importação; o banco ainda não confirmou.
      if (compra.memo && !lancamento.fitId) partes.push('prevista');
    }
    if (compra?.assinaturaId && lancamento.tipo === 'compra') partes.push('mensal');
    if (this.pessoaId() || this.mostrarFatura())
      partes.push(`fatura ${formatarRef(lancamento.faturaRef)}`);
    return partes.join(' · ');
  });

  protected readonly destaque = computed(() => {
    const pessoaId = this.pessoaId();
    const { partes, lancamento } = this.item();
    return formatarBRL(pessoaId ? (partes.get(pessoaId) ?? 0) : lancamento.valorCentavos);
  });

  protected readonly secundario = computed(() => {
    if (this.pessoaId()) return `de ${formatarBRL(this.item().lancamento.valorCentavos)}`;
    return this.dividida() ? `minha ${formatarBRL(this.item().minhaParte)}` : '';
  });
}
