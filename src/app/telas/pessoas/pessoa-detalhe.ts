import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { itensDaPessoa } from '../../dados/compras.repo';
import { consulta } from '../../dados/consulta';
import { excluirRecebimento, recebimentosDaPessoa } from '../../dados/pessoas.repo';
import { formatarData, formatarRef } from '../../dominio/datas';
import { formatarBRL } from '../../dominio/dinheiro';
import { Recebimento } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { PessoasStore } from '../../estado/pessoas.store';
import { ChipPessoa } from '../../ui/chip-pessoa/chip-pessoa';
import { Icone } from '../../ui/icone/icone';
import { ItemFaturaLinha } from '../../ui/item-fatura/item-fatura';
import { CarregarMais, MAXIMO_ANIMADO, POR_VEZ } from '../../ui/lista-suave/carregar-mais';
import { ListaSuave } from '../../ui/lista-suave/lista-suave';
import { ToastService } from '../../ui/toast/toast.service';
import { ValorAnimado } from '../../ui/valor-animado/valor-animado';
import { CobrarSheet } from './cobrar-sheet';
import { PessoaSheet } from './pessoa-sheet';
import { RecebimentoSheet } from './recebimento-sheet';

const FORMAS = { pix: 'Pix', dinheiro: 'dinheiro', outro: 'outra forma' };

@Component({
  selector: 'app-pessoa-detalhe',
  imports: [
    CarregarMais,
    ChipPessoa,
    CobrarSheet,
    Icone,
    ItemFaturaLinha,
    ListaSuave,
    PessoaSheet,
    RecebimentoSheet,
    RouterLink,
    ValorAnimado,
  ],
  templateUrl: './pessoa-detalhe.html',
  styleUrl: './pessoa-detalhe.scss',
})
export class PessoaDetalhe {
  private readonly store = inject(PessoasStore);
  private readonly router = inject(Router);
  private readonly toasts = inject(ToastService);
  protected readonly cadastros = inject(CadastrosStore);

  /** Vem da URL: /pessoas/:id */
  readonly id = input.required<string>();

  protected readonly aberto = signal<'editar' | 'receber' | 'cobrar' | null>(null);
  protected readonly formatarBRL = formatarBRL;
  protected readonly formatarRef = formatarRef;
  protected readonly formatarData = formatarData;
  protected readonly FORMAS = FORMAS;

  protected readonly resumo = computed(() =>
    this.store.resumos().find((r) => r.pessoa.id === this.id()),
  );
  protected readonly naoExiste = computed(() => this.store.carregado() && !this.resumo());
  protected readonly nome = computed(() => this.cadastros.nomeDe(this.id()));
  protected readonly variosCartoes = computed(() => this.cadastros.cartoes().length > 1);

  /** Faturas mais recentes primeiro. */
  protected readonly situacoes = computed(() => [...(this.resumo()?.situacoes ?? [])].reverse());

  private readonly historico = consulta(this.id, async (id) => {
    const [itens, recebimentos] = await Promise.all([itensDaPessoa(id), recebimentosDaPessoa(id)]);
    return { itens, recebimentos };
  });

  protected readonly itens = computed(() => this.historico()?.itens ?? []);
  protected readonly podeCobrar = computed(() => {
    const resumo = this.resumo();
    return !!resumo && resumo.pendente + resumo.futuro > 0;
  });

  /** Compras e recebimentos juntos, do mais novo para o mais antigo. */
  protected readonly extrato = computed(() => {
    const { itens, recebimentos } = this.historico() ?? { itens: [], recebimentos: [] };
    return [
      ...itens.map((item) => ({
        tipo: 'item' as const,
        id: item.lancamento.id,
        ordem: `${item.data}|${item.lancamento.faturaRef}`,
        item,
      })),
      ...recebimentos.map((recebimento) => ({
        tipo: 'recebimento' as const,
        id: recebimento.id,
        ordem: recebimento.data,
        recebimento,
      })),
    ].sort((a, b) => b.ordem.localeCompare(a.ordem));
  });

  /** Histórico longo é desenhado aos poucos; trocar de pessoa recomeça. */
  private readonly limite = linkedSignal({ source: this.id, computation: () => POR_VEZ });
  protected readonly mostrados = computed(() => this.extrato().slice(0, this.limite()));
  protected readonly animarSaida = computed(() => this.extrato().length <= MAXIMO_ANIMADO);

  protected carregarMais(): void {
    this.limite.update((limite) => limite + POR_VEZ);
  }

  protected nomeCartao(id: string): string {
    return this.cadastros.cartoes().find((cartao) => cartao.id === id)?.nome ?? '';
  }

  protected async excluir(recebimento: Recebimento): Promise<void> {
    this.toasts.confirmar('Recebimento excluído', await excluirRecebimento(recebimento));
  }

  protected voltar(): void {
    this.router.navigate(['/pessoas']);
  }
}
