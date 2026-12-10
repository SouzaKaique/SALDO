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
import { salvarRegraPara } from '../../dados/regras.repo';
import { formatarData, formatarRef, somarMeses } from '../../dominio/datas';
import { formatarBRL } from '../../dominio/dinheiro';
import { SO_MINHA, validarDivisao } from '../../dominio/divisao';
import { CATEGORIA_OUTROS, DefinicaoDivisao, EU, Ref } from '../../dominio/modelos';
import { Ajuste, ItemPrevia } from '../../dominio/previa';
import { CadastrosStore } from '../../estado/cadastros.store';
import { DivisaoEditor } from '../../ui/divisao-editor/divisao-editor';
import { EscolherPessoa } from '../../ui/escolher-pessoa/escolher-pessoa';
import { Sheet } from '../../ui/sheet/sheet';

export type PassoPrevia = 'editar' | 'anular' | 'igual';

const TITULOS: Record<PassoPrevia, string> = {
  editar: 'Conferir lançamento',
  anular: 'De quem é esta compra?',
  igual: 'Dividir igual com...',
};

/** Ajustes de um item antes de importar. Nada é gravado até o botão "Importar". */
@Component({
  selector: 'app-previa-sheet',
  imports: [DivisaoEditor, EscolherPessoa, Sheet],
  templateUrl: './previa-sheet.html',
  styles: `
    .resumo .valor-principal {
      display: block;
    }
    .marcar {
      display: flex;
      gap: 12px;
      align-items: center;
      min-height: 44px;
    }
    .marcar .rotulo {
      display: block;
    }
    .marcar input {
      flex: none;
      width: 24px;
      height: 24px;
      margin: 0;
      accent-color: var(--saldo-accent);
    }
    .grupo {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .salvar {
      width: 100%;
    }
  `,
})
export class PreviaSheet implements OnInit {
  protected readonly cadastros = inject(CadastrosStore);
  private readonly sheet = viewChild.required(Sheet);

  readonly item = input.required<ItemPrevia>();
  readonly passoInicial = input.required<PassoPrevia>();
  /** Fatura do arquivo. */
  readonly ref = input.required<Ref>();
  readonly ajustado = output<Ajuste>();
  readonly fechado = output<void>();

  protected readonly formatarBRL = formatarBRL;
  protected readonly formatarRef = formatarRef;
  protected readonly formatarData = formatarData;
  protected readonly titulo = computed(() => TITULOS[this.passoInicial()]);

  protected readonly incluir = signal(true);
  protected readonly separar = signal(false);
  protected readonly descricao = signal('');
  protected readonly categoriaId = signal(CATEGORIA_OUTROS);
  protected readonly divisao = signal<DefinicaoDivisao>(SO_MINHA);
  protected readonly destino = signal<Ref>('');
  protected readonly criarRegra = signal(false);

  /** Já existe no app ou é pagamento: só dá para escolher se entra ou não. */
  protected readonly editavel = computed(() => {
    const { existente, tipo } = this.item();
    return tipo !== 'pagamento' && !existente;
  });
  protected readonly destinos = computed<Ref[]>(() =>
    this.item().tipo === 'estorno' && this.editavel()
      ? [somarMeses(this.ref(), -1), this.ref()]
      : [],
  );
  protected readonly divisaoOk = computed(
    () =>
      !this.editavel() ||
      this.item().segueCompra ||
      validarDivisao(this.item().totalDividido, this.divisao()).ok,
  );

  ngOnInit(): void {
    const item = this.item();
    this.incluir.set(item.incluir);
    this.descricao.set(item.descricao);
    this.categoriaId.set(item.categoriaId);
    this.divisao.set(item.divisao);
    this.destino.set(item.destino);
  }

  protected escolherPessoa(pessoaId: string): void {
    const divisao: DefinicaoDivisao =
      this.passoInicial() === 'anular'
        ? { modo: 'anulada', participantes: [{ pessoaId }] }
        : { modo: 'igual', participantes: [{ pessoaId: EU }, { pessoaId }] };
    this.ajustado.emit({ divisao });
    this.sheet().fechar();
  }

  protected async salvar(): Promise<void> {
    const item = this.item();
    const ajuste: Ajuste = { incluir: this.incluir() };
    if (this.separar()) ajuste.separar = true;
    if (this.editavel()) {
      // Só guarda o que mudou: o resto continua seguindo as regras e a compra ligada.
      if (this.descricao().trim() !== item.descricao) ajuste.descricao = this.descricao();
      if (this.categoriaId() !== item.categoriaId) ajuste.categoriaId = this.categoriaId();
      if (this.divisao() !== item.divisao) ajuste.divisao = this.divisao();
      if (this.destino() !== item.destino) ajuste.destino = this.destino();
      if (this.criarRegra()) {
        await salvarRegraPara(item.base, {
          categoriaId: this.categoriaId(),
          divisao: this.divisao(),
          descricao: this.descricao(),
        });
      }
    }
    this.ajustado.emit(ajuste);
    this.sheet().fechar();
  }
}
