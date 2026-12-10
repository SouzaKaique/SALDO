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
import {
  Desfazer,
  editarLancamento,
  salvarCompra,
  salvarEstorno,
  sugerirCompras,
} from '../../dados/compras.repo';
import { criarAssinatura } from '../../dados/assinaturas.repo';
import { consulta } from '../../dados/consulta';
import { novoId } from '../../dados/ids';
import { pedirArmazenamentoPermanente } from '../../dados/persistencia';
import { refDaCompra } from '../../dominio/ciclo-fatura';
import { dividirParcelas } from '../../dominio/compras';
import { formatarRef, somarMeses } from '../../dominio/datas';
import { formatarBRL } from '../../dominio/dinheiro';
import { SO_MINHA, validarDivisao } from '../../dominio/divisao';
import { CATEGORIA_OUTROS, Compra, DefinicaoDivisao, Lancamento } from '../../dominio/modelos';
import { regraPara } from '../../dominio/regras';
import { CadastrosStore } from '../../estado/cadastros.store';
import { FaturaStore } from '../../estado/fatura.store';
import { PedidoCompra } from '../../estado/folhas.service';
import { RelogioService } from '../../estado/relogio.service';
import { CampoValor } from '../../ui/campo-valor/campo-valor';
import { DivisaoEditor } from '../../ui/divisao-editor/divisao-editor';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

const MAXIMO_PARCELAS = 36;

/** Formulário de compra e de estorno, para criar e editar. */
@Component({
  selector: 'app-compra-sheet',
  imports: [CampoValor, DivisaoEditor, Icone, Sheet],
  templateUrl: './compra-sheet.html',
  styleUrl: './compra-sheet.scss',
})
export class CompraSheet implements OnInit {
  protected readonly cadastros = inject(CadastrosStore);
  private readonly faturaStore = inject(FaturaStore);
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild.required(Sheet);

  readonly pedido = input.required<PedidoCompra>();
  readonly fechado = output<void>();

  protected readonly opcoesParcelas = Array.from({ length: MAXIMO_PARCELAS }, (_, i) => i + 1);

  // Campos do formulário
  protected readonly tipo = signal<'compra' | 'estorno'>('compra');
  protected readonly valor = signal(0);
  protected readonly descricao = signal('');
  protected readonly data = signal(inject(RelogioService).hoje());
  protected readonly cartaoId = signal('');
  protected readonly categoriaId = signal(CATEGORIA_OUTROS);
  protected readonly parcelas = signal(1);
  protected readonly observacao = signal('');
  protected readonly divisao = signal<DefinicaoDivisao>(SO_MINHA);

  protected readonly repetir = signal(false);
  /** Só compra nova e à vista pode virar assinatura por aqui. */
  protected readonly podeRepetir = computed(
    () => this.criando() && this.tipo() === 'compra' && this.parcelas() === 1,
  );

  protected readonly divisaoAberta = signal(false);
  protected readonly tentouSalvar = signal(false);
  protected readonly erroAoSalvar = signal('');
  private salvando = false;

  /** Registro em edição; vazio ao criar. */
  private compraId?: string;
  private lancamentoId?: string;
  /** Lançamento que veio do OFX: a fatura e as parcelas são as que o banco informou. */
  protected readonly veioDoBanco = computed(() => {
    const pedido = this.pedido();
    if (pedido.tipo !== 'editar') return false;
    return !!pedido.item.compra?.memo || !!pedido.item.lancamento.fitId;
  });

  /** Compra a que o estorno pertence: ele segue a divisão dela. */
  protected readonly compraDoEstorno = signal<Compra | undefined>(undefined);

  protected readonly criando = computed(() => this.pedido().tipo === 'nova');
  protected readonly soEstaParcela = computed(() => {
    const pedido = this.pedido();
    return pedido.tipo === 'editar' && pedido.escopo === 'esta';
  });

  protected readonly titulo = computed(() => {
    const pedido = this.pedido();
    if (pedido.tipo === 'nova') return this.tipo() === 'compra' ? 'Nova compra' : 'Novo estorno';
    if (pedido.tipo === 'estornar') return 'Estornar compra';
    if (this.soEstaParcela()) return `Editar parcela ${pedido.item.lancamento.numeroParcela}`;
    return this.tipo() === 'compra' ? 'Editar compra' : 'Editar estorno';
  });

  private readonly descricaoEscolhida = signal('');
  /** Regra usada para preencher a categoria e a divisão. */
  protected readonly textoDaRegra = signal('');
  private readonly encontradas = consulta(
    () => (this.criando() && this.tipo() === 'compra' ? this.descricao() : ''),
    (texto) => sugerirCompras(texto),
  );
  protected readonly sugestoes = computed(() =>
    this.descricao() === this.descricaoEscolhida() ? [] : (this.encontradas() ?? []),
  );

  /** "3x de R$ 100,00, de jan/2027 a mar/2027" */
  protected readonly previa = computed(() => {
    const cartao = this.cadastros.cartoes().find((c) => c.id === this.cartaoId());
    if (!cartao || !this.data()) return '';
    if (this.veioDoBanco()) return 'A fatura e as parcelas são as que vieram do banco.';
    const ref = refDaCompra(this.data(), cartao, this.cadastros.faturasDe(cartao.id));
    const vezes = this.tipo() === 'compra' ? this.parcelas() : 1;
    if (vezes === 1) return `Entra na fatura de ${formatarRef(ref)}.`;
    const fim = formatarRef(somarMeses(ref, vezes - 1));
    const [primeira, outras] = dividirParcelas(this.valor(), vezes);
    const valores =
      primeira === outras
        ? `${vezes}x de ${formatarBRL(outras)}`
        : `1x de ${formatarBRL(primeira)} e ${vezes - 1}x de ${formatarBRL(outras)}`;
    return `${valores}, de ${formatarRef(ref)} a ${fim}.`;
  });

  protected readonly resumoDivisao = computed(() => {
    const { modo, participantes } = this.divisao();
    if (modo === 'minha') return 'Só minha';
    const nomes = participantes.map((p) => this.cadastros.nomeDe(p.pessoaId)).join(', ');
    return modo === 'anulada' ? `100% de ${nomes || '...'}` : nomes || 'Escolha quem participa';
  });

  protected readonly erros = computed(() => ({
    valor: this.valor() > 0 ? '' : 'Informe o valor.',
    descricao: this.soEstaParcela() || this.descricao().trim() ? '' : 'Informe a descrição.',
    data: this.soEstaParcela() || this.data() ? '' : 'Informe a data.',
    divisao:
      this.compraDoEstorno() || validarDivisao(this.valor(), this.divisao()).ok
        ? ''
        : 'A divisão ainda não fecha com o total.',
  }));
  private readonly valido = computed(() => Object.values(this.erros()).every((erro) => !erro));

  ngOnInit(): void {
    const pedido = this.pedido();
    this.cartaoId.set(this.faturaStore.cartao()?.id ?? '');
    if (pedido.tipo === 'nova') return;

    const { lancamento, compra } = pedido.item;
    this.cartaoId.set(lancamento.cartaoId);
    this.categoriaId.set(pedido.item.categoriaId);

    if (pedido.tipo === 'estornar') {
      this.tipo.set('estorno');
      this.compraDoEstorno.set(compra);
      this.valor.set(compra?.valorTotalCentavos ?? lancamento.valorCentavos);
      this.descricao.set(`Estorno ${pedido.item.descricao}`);
      return;
    }

    this.lancamentoId = lancamento.id;
    this.data.set(pedido.item.data);
    this.descricao.set(pedido.item.descricao);
    if (lancamento.tipo === 'estorno') {
      this.tipo.set('estorno');
      this.compraDoEstorno.set(compra);
      this.valor.set(-lancamento.valorCentavos);
      this.divisao.set(lancamento.divisao ?? SO_MINHA);
    } else if (pedido.escopo === 'esta') {
      this.valor.set(lancamento.valorCentavos);
      this.divisao.set(divisaoDaParcela(pedido.item.partes, lancamento, compra));
    } else if (compra) {
      this.compraId = compra.id;
      this.valor.set(compra.valorTotalCentavos);
      this.parcelas.set(compra.parcelas);
      this.observacao.set(compra.observacao ?? '');
      this.divisao.set(compra.divisao);
    }
    this.divisaoAberta.set(this.divisao().modo !== 'minha' || this.soEstaParcela());
  }

  /** Ao sair do campo de descrição. Não mexe no que a pessoa já escolheu. */
  protected aplicarRegra(): void {
    if (!this.criando() || this.descricao() === this.descricaoEscolhida()) return;
    const regra = regraPara(this.descricao(), this.cadastros.regras());
    if (!regra) return;
    const semEscolha = this.categoriaId() === CATEGORIA_OUTROS && this.divisao().modo === 'minha';
    if (!semEscolha) return;
    if (regra.categoriaId) this.categoriaId.set(regra.categoriaId);
    if (regra.divisaoPadrao) {
      this.divisao.set(regra.divisaoPadrao);
      this.divisaoAberta.set(true);
    }
    if (regra.categoriaId || regra.divisaoPadrao) this.textoDaRegra.set(regra.textoContem);
  }

  /** Repete a categoria e a divisão usadas da última vez. */
  protected usarSugestao(compra: Compra): void {
    this.descricao.set(compra.descricao);
    this.descricaoEscolhida.set(compra.descricao);
    this.categoriaId.set(compra.categoriaId);
    const { modo, participantes } = compra.divisao;
    // Valores em reais só servem para aquele total; aqui viram partes iguais.
    this.divisao.set(
      modo === 'valor'
        ? { modo: 'igual', participantes: participantes.map(({ pessoaId }) => ({ pessoaId })) }
        : compra.divisao,
    );
    if (modo !== 'minha') this.divisaoAberta.set(true);
  }

  protected async salvar(): Promise<void> {
    this.tentouSalvar.set(true);
    if (!this.valido()) {
      if (this.erros().divisao) this.divisaoAberta.set(true);
      return;
    }
    if (this.salvando) return;
    this.salvando = true;
    try {
      const desfazer = await this.gravar();
      this.toasts.confirmar(this.avisoFinal(), desfazer);
      void pedirArmazenamentoPermanente();
      this.sheet().fechar();
    } catch (erro) {
      this.erroAoSalvar.set(erro instanceof Error ? erro.message : 'Não foi possível salvar.');
      this.salvando = false;
    }
  }

  private async gravar(): Promise<Desfazer> {
    const comuns = {
      cartaoId: this.cartaoId(),
      descricao: this.descricao().trim(),
      categoriaId: this.categoriaId(),
      divisao: this.divisao(),
    };
    if (this.soEstaParcela()) {
      return editarLancamento(this.lancamentoId!, {
        valorCentavos: this.valor(),
        divisao: this.divisao(),
      });
    }
    if (this.tipo() === 'estorno') {
      return salvarEstorno(
        {
          ...comuns,
          valorCentavos: this.valor(),
          data: this.data(),
          compraId: this.compraDoEstorno()?.id,
        },
        this.lancamentoId,
      );
    }
    const id = this.compraId ?? novoId();
    const desfazerCompra = await salvarCompra(
      {
        ...comuns,
        valorTotalCentavos: this.valor(),
        dataCompra: this.data(),
        parcelas: this.parcelas(),
        recorrente: false,
        ...(this.observacao().trim() ? { observacao: this.observacao().trim() } : {}),
      },
      id,
    );
    if (!this.repetir() || !this.podeRepetir()) return desfazerCompra;
    const desfazerAssinatura = await criarAssinatura(id);
    return async () => {
      await desfazerAssinatura();
      await desfazerCompra();
    };
  }

  private avisoFinal(): string {
    if (this.pedido().tipo === 'editar') return 'Alterações salvas';
    return this.tipo() === 'compra' ? 'Compra adicionada' : 'Estorno adicionado';
  }
}

/** Divisão para começar a editar uma parcela sozinha. */
function divisaoDaParcela(
  partes: Map<string, number>,
  lancamento: Lancamento,
  compra: Compra | undefined,
): DefinicaoDivisao {
  if (lancamento.divisao) return lancamento.divisao;
  if (!compra) return SO_MINHA;
  if (compra.divisao.modo !== 'valor') return compra.divisao;
  return {
    modo: 'valor',
    participantes: [...partes].map(([pessoaId, valor]) => ({ pessoaId, valor })),
  };
}
