import { Component, computed, inject, input, output } from '@angular/core';
import { formatarDiaMes, formatarRef } from '../../dominio/datas';
import { formatarBRL } from '../../dominio/dinheiro';
import { calcularDivisao, validarDivisao } from '../../dominio/divisao';
import { EU, Ref } from '../../dominio/modelos';
import { ItemPrevia } from '../../dominio/previa';
import { CadastrosStore } from '../../estado/cadastros.store';
import { BarraDivisao } from '../../ui/barra-divisao/barra-divisao';
import { ChipPessoa } from '../../ui/chip-pessoa/chip-pessoa';
import { Icone } from '../../ui/icone/icone';

/** Linha da pré-visualização. Tem a mesma cara da linha da fatura. */
@Component({
  selector: 'app-item-previa',
  imports: [BarraDivisao, ChipPessoa, Icone],
  template: `
    <button type="button" [class.fora]="!item().incluir" (click)="abrir.emit()">
      <span class="categoria" [style.color]="icone().cor">
        <app-icone [nome]="icone().nome" />
      </span>
      <span class="texto">
        <span class="descricao">{{ item().descricao }}</span>
        <span class="rotulo">{{ detalhe() }}</span>
      </span>
      <span class="valores">
        <span class="valor destaque">{{ formatarBRL(item().valorCentavos) }}</span>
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
  styleUrl: '../../ui/item-fatura/item-fatura.scss',
  styles: `
    .fora .descricao,
    .fora .destaque {
      color: var(--saldo-muted);
      text-decoration: line-through;
    }
  `,
})
export class ItemPreviaLinha {
  private readonly cadastros = inject(CadastrosStore);

  readonly item = input.required<ItemPrevia>();
  /** Fatura do arquivo, para avisar quando o item vai para outra. */
  readonly ref = input.required<Ref>();
  readonly abrir = output<void>();

  protected readonly EU = EU;
  protected readonly formatarBRL = formatarBRL;

  protected readonly icone = computed(() => {
    const { tipo, categoriaId } = this.item();
    if (tipo === 'pagamento') return { nome: 'check-circle', cor: 'var(--saldo-receive)' };
    const { icone, cor } = this.cadastros.categoria(categoriaId);
    return { nome: icone, cor };
  });

  protected readonly segmentos = computed(() => {
    const { tipo, totalDividido, divisao } = this.item();
    if (tipo === 'pagamento' || !validarDivisao(totalDividido, divisao).ok) return [];
    return this.cadastros.segmentos(calcularDivisao(totalDividido, divisao));
  });
  protected readonly dividida = computed(() => this.segmentos().some((s) => s.id !== EU));

  protected readonly detalhe = computed(() => {
    const { incluir, data, parcela, tipo, situacao, destino, existente, ofx, categoriaId } =
      this.item();
    if (!incluir) return 'Não será importado';
    const textos = [formatarDiaMes(data)];
    if (parcela && parcela.total > 1) textos.push(`${parcela.numero}/${parcela.total}`);
    if (situacao === 'manual') textos.push(`no banco: ${ofx.memo}`);
    else if (tipo !== 'pagamento') textos.push(this.cadastros.categoria(categoriaId).nome);
    if (situacao === 'valor-mudou' && existente) {
      textos.push(`era ${formatarBRL(existente.lancamento.valorCentavos)}`);
    }
    if (tipo === 'estorno' && destino !== this.ref()) {
      textos.push(`vai para ${formatarRef(destino)}`);
    }
    return textos.join(' · ');
  });
}
