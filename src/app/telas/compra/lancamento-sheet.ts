import {
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {
  criarAssinatura,
  dividirAssinatura,
  encerrarAssinatura,
} from '../../dados/assinaturas.repo';
import {
  Desfazer,
  dividirCompra,
  editarLancamento,
  excluirCompra,
  excluirLancamento,
  ItemFatura,
} from '../../dados/compras.repo';
import { formatarData, formatarRef } from '../../dominio/datas';
import { formatarBRL } from '../../dominio/dinheiro';
import { SO_MINHA, validarDivisao } from '../../dominio/divisao';
import { DefinicaoDivisao, EU } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { Escopo, FolhasService, PassoLancamento, PedidoCompra } from '../../estado/folhas.service';
import { BarraDivisao } from '../../ui/barra-divisao/barra-divisao';
import { ChipPessoa } from '../../ui/chip-pessoa/chip-pessoa';
import { DivisaoEditor } from '../../ui/divisao-editor/divisao-editor';
import { EscolherPessoa } from '../../ui/escolher-pessoa/escolher-pessoa';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

const TITULOS: Record<PassoLancamento, string> = {
  detalhe: 'Detalhes',
  anular: 'De quem é esta compra?',
  igual: 'Dividir igual com...',
  personalizado: 'Dividir',
  editar: 'O que você quer editar?',
  excluir: 'O que você quer excluir?',
};

/** Detalhe de uma linha da fatura, com as ações rápidas. */
@Component({
  selector: 'app-lancamento-sheet',
  imports: [BarraDivisao, ChipPessoa, DivisaoEditor, EscolherPessoa, Icone, Sheet],
  templateUrl: './lancamento-sheet.html',
  styleUrl: './lancamento-sheet.scss',
})
export class LancamentoSheet {
  private readonly cadastros = inject(CadastrosStore);
  private readonly folhas = inject(FolhasService);
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild.required(Sheet);

  readonly item = input.required<ItemFatura>();
  readonly passoInicial = input<PassoLancamento>('detalhe');
  readonly fechado = output<void>();

  protected readonly formatarBRL = formatarBRL;
  protected readonly passo = linkedSignal(() => this.passoInicial());
  protected readonly escopo = signal<Escopo>('todas');
  protected readonly divisao = signal<DefinicaoDivisao>(SO_MINHA);
  protected readonly erro = signal('');
  private aoFechar?: () => void;

  protected readonly titulo = computed(() => TITULOS[this.passo()]);
  protected readonly lancamento = computed(() => this.item().lancamento);
  protected readonly estorno = computed(() => this.lancamento().tipo === 'estorno');
  protected readonly estornoVinculado = computed(() => this.estorno() && !!this.item().compra);
  protected readonly parcelada = computed(
    () => !this.estorno() && (this.item().compra?.parcelas ?? 1) > 1,
  );
  protected readonly assinatura = computed(
    () => !this.estorno() && !!this.item().compra?.assinaturaId,
  );
  protected readonly podeRepetir = computed(
    () => !!this.item().compra && !this.estorno() && !this.parcelada() && !this.assinatura(),
  );
  /** Compra que se estende por vários meses: pergunta se a ação vale para todos. */
  protected readonly escopos = computed<{ id: Escopo; nome: string }[]>(() => {
    if (this.parcelada()) {
      return [
        { id: 'todas', nome: 'Todas as parcelas' },
        { id: 'esta', nome: `Só esta (${this.parcela()})` },
      ];
    }
    if (this.assinatura()) {
      return [
        { id: 'todas', nome: 'Daqui para a frente' },
        { id: 'esta', nome: 'Só este mês' },
      ];
    }
    return [];
  });
  protected readonly parcela = computed(
    () => `${this.lancamento().numeroParcela}/${this.item().compra?.parcelas}`,
  );
  protected readonly categoria = computed(() => this.cadastros.categoria(this.item().categoriaId));
  protected readonly segmentos = computed(() => this.cadastros.segmentos(this.item().partes));
  protected readonly soMinha = computed(() => this.segmentos().every((s) => s.id === EU));

  protected readonly resumo = computed(() => {
    const { data, lancamento } = this.item();
    const textos = [formatarData(data), `fatura ${formatarRef(lancamento.faturaRef)}`];
    if (this.parcelada()) textos.push(`parcela ${this.parcela()}`);
    if (this.assinatura()) textos.push('repete todo mês');
    return textos.join(' · ');
  });

  /** Total que está sendo dividido: a compra toda ou só esta linha. */
  protected readonly totalDividido = computed(() => {
    const { compra, lancamento } = this.item();
    return this.porCompra() && compra
      ? compra.valorTotalCentavos
      : Math.abs(lancamento.valorCentavos);
  });
  protected readonly divisaoOk = computed(
    () => validarDivisao(this.totalDividido(), this.divisao()).ok,
  );
  private readonly porCompra = computed(
    () =>
      !this.estorno() && !!this.item().compra && (this.escopo() === 'todas' || this.assinatura()),
  );

  protected personalizar(): void {
    const { compra, lancamento } = this.item();
    const atual = lancamento.divisao ?? compra?.divisao ?? SO_MINHA;
    this.divisao.set(
      atual.modo === 'minha' ? { modo: 'igual', participantes: [{ pessoaId: EU }] } : atual,
    );
    this.passo.set('personalizado');
  }

  protected anularPara(pessoaId: string): void {
    this.aplicar(
      { modo: 'anulada', participantes: [{ pessoaId }] },
      `Anulada: agora é de ${this.cadastros.nomeDe(pessoaId)}`,
    );
  }

  protected dividirCom(pessoaId: string): void {
    this.aplicar(
      { modo: 'igual', participantes: [{ pessoaId: EU }, { pessoaId }] },
      `Dividida com ${this.cadastros.nomeDe(pessoaId)}`,
    );
  }

  protected voltarParaMim(): void {
    this.aplicar(SO_MINHA, 'Agora é só minha');
  }

  protected aplicar(divisao: DefinicaoDivisao, aviso: string): void {
    const { compra, lancamento } = this.item();
    this.executar(aviso, () => {
      if (!compra || !this.porCompra()) {
        const { id, valorCentavos } = lancamento;
        return editarLancamento(id, { valorCentavos, divisao });
      }
      return this.assinatura() && this.escopo() === 'todas'
        ? dividirAssinatura(compra.id, divisao)
        : dividirCompra(compra.id, divisao);
    });
  }

  protected editar(): void {
    if (this.parcelada()) this.passo.set('editar');
    else this.editarEm('todas');
  }

  protected editarEm(escopo: Escopo): void {
    this.trocarPor({ tipo: 'editar', item: this.item(), escopo });
  }

  protected estornar(): void {
    this.trocarPor({ tipo: 'estornar', item: this.item() });
  }

  protected repetir(): void {
    this.executar('Agora repete todo mês', () => criarAssinatura(this.item().compra!.id));
  }

  protected excluir(): void {
    if (this.parcelada() || this.assinatura()) this.passo.set('excluir');
    else this.excluirEm('todas');
  }

  protected excluirEm(escopo: Escopo): void {
    const { compra, lancamento } = this.item();
    const inteira = !this.estorno() && compra && escopo === 'todas';
    const aviso = this.estorno()
      ? 'Estorno excluído'
      : inteira
        ? 'Compra excluída'
        : 'Parcela excluída';
    this.executar(aviso, () =>
      inteira ? excluirCompra(compra.id) : excluirLancamento(lancamento.id),
    );
  }

  /** Exclui a cobrança deste mês e para de lançar as próximas. */
  protected encerrar(): void {
    const { id, assinaturaId } = this.item().compra!;
    this.executar('Assinatura encerrada', async () => {
      const reativar = await encerrarAssinatura(assinaturaId!);
      const devolver = await excluirCompra(id);
      return async () => {
        await devolver();
        await reativar();
      };
    });
  }

  protected terminar(): void {
    this.fechado.emit();
    this.aoFechar?.();
  }

  private trocarPor(pedido: PedidoCompra): void {
    this.aoFechar = () => this.folhas.compra.set(pedido);
    this.sheet().fechar();
  }

  private async executar(aviso: string, acao: () => Promise<Desfazer>): Promise<void> {
    try {
      const desfazer = await acao();
      this.toasts.confirmar(aviso, desfazer);
      this.sheet().fechar();
    } catch (erro) {
      this.erro.set(erro instanceof Error ? erro.message : 'Não foi possível salvar.');
    }
  }
}
