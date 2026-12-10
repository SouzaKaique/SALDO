import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { consulta } from '../../dados/consulta';
import {
  categoriasPorMemo,
  desfazerImportacao,
  existentesPara,
  importarOfx,
  ultimaImportacao,
} from '../../dados/importacao.repo';
import { lerArquivoOfx } from '../../dados/ler-arquivo-ofx';
import {
  ausentesNoArquivo,
  conciliar,
  conferirTotal,
  creditosDaFaturaAnterior,
  separarParcela,
  sugerirRef,
} from '../../dominio/conciliacao';
import { formatarData, formatarRef, hojeISO, somarMeses } from '../../dominio/datas';
import { formatarBRL, somar } from '../../dominio/dinheiro';
import { Ref } from '../../dominio/modelos';
import { ExtratoOfx } from '../../dominio/ofx-parser';
import {
  Ajuste,
  ItemPrevia,
  montarPrevia,
  problemaNaPrevia,
  temTrabalho,
} from '../../dominio/previa';
import { CadastrosStore } from '../../estado/cadastros.store';
import { FaturaStore } from '../../estado/fatura.store';
import { RelogioService } from '../../estado/relogio.service';
import { LinhaDeslizavel } from '../../ui/deslizar/linha-deslizavel';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';
import { ItemPreviaLinha } from './item-previa';
import { PassoPrevia, PreviaSheet } from './previa-sheet';

interface Arquivo {
  nome: string;
  extrato: ExtratoOfx;
}

interface Grupo {
  titulo: string;
  ajuda?: string;
  itens: ItemPrevia[];
}

@Component({
  selector: 'app-importar-ofx',
  imports: [Icone, ItemPreviaLinha, LinhaDeslizavel, PreviaSheet, RouterLink, Sheet],
  templateUrl: './importar-ofx.html',
  styleUrl: './importar-ofx.scss',
})
export class ImportarOfx {
  protected readonly cadastros = inject(CadastrosStore);
  private readonly faturaStore = inject(FaturaStore);
  private readonly relogio = inject(RelogioService);
  private readonly toasts = inject(ToastService);
  private readonly router = inject(Router);

  protected readonly formatarBRL = formatarBRL;
  protected readonly formatarRef = formatarRef;

  // ------------------------------------------------------------ 1. arquivo

  protected readonly arquivo = signal<Arquivo | null>(null);
  protected readonly lendo = signal(false);
  protected readonly erro = signal('');
  protected readonly arrastando = signal(false);

  protected readonly ultima = consulta(() => null, ultimaImportacao);
  protected readonly resumoUltima = computed(() => {
    const ultima = this.ultima();
    if (!ultima) return '';
    const dia = formatarData(hojeISO(new Date(ultima.feitaEm)));
    return `${ultima.nomeArquivo}, em ${dia}: ${contar(ultima.qtdNovos, 'lançamento', 'lançamentos')} na fatura de ${formatarRef(ultima.faturaRef)}.`;
  });
  protected readonly confirmandoDesfazer = signal(false);

  protected async escolher(campo: HTMLInputElement): Promise<void> {
    const arquivo = campo.files?.[0];
    campo.value = ''; // permite escolher o mesmo arquivo de novo
    if (arquivo) await this.ler(arquivo);
  }

  protected async soltar(evento: DragEvent): Promise<void> {
    evento.preventDefault();
    this.arrastando.set(false);
    const arquivo = evento.dataTransfer?.files[0];
    if (arquivo) await this.ler(arquivo);
  }

  private async ler(arquivo: File): Promise<void> {
    this.erro.set('');
    this.lendo.set(true);
    try {
      const extrato = await lerArquivoOfx(arquivo);
      this.ajustes.set(new Map());
      this.arquivo.set({ nome: arquivo.name, extrato });
    } catch (erro) {
      this.erro.set(erro instanceof Error ? erro.message : 'Não foi possível ler o arquivo.');
    } finally {
      this.lendo.set(false);
    }
  }

  // ------------------------------------------------------------ 2. fatura

  protected readonly cartao = linkedSignal(
    () => this.faturaStore.cartao() ?? this.cadastros.cartoes().at(0),
  );
  /** Começa na fatura sugerida pelo arquivo; as setas mudam. */
  protected readonly ref = linkedSignal<Ref>(() => {
    const arquivo = this.arquivo();
    const cartao = this.cartao();
    if (!arquivo || !cartao) return this.cadastros.refAtual();
    const gravadas = this.cadastros.faturasDe(cartao.id);
    return sugerirRef(arquivo.extrato, arquivo.nome, cartao, gravadas);
  });
  protected readonly refAnterior = computed(() => somarMeses(this.ref(), -1));

  protected mudarMes(passo: number): void {
    this.ref.update((ref) => somarMeses(ref, passo));
  }

  // ------------------------------------------------------------ 3. prévia

  private readonly ajustes = signal<ReadonlyMap<number, Ajuste>>(new Map());

  private readonly noApp = consulta(
    () => ({ arquivo: this.arquivo(), cartaoId: this.cartao()?.id, ref: this.ref() }),
    async ({ arquivo, cartaoId, ref }) => {
      if (!arquivo || !cartaoId) return null;
      const { lancamentos } = arquivo.extrato;
      const [existentes, categorias] = await Promise.all([
        existentesPara(
          cartaoId,
          ref,
          lancamentos.map((l) => l.fitId),
        ),
        categoriasPorMemo(lancamentos.map((l) => separarParcela(l.memo).base)),
      ]);
      return { ref, existentes, categorias };
    },
  );

  private readonly conciliados = computed(() => {
    const ofx = this.arquivo()?.extrato.lancamentos;
    const noApp = this.noApp();
    return ofx && noApp ? conciliar({ ofx, ref: noApp.ref, existentes: noApp.existentes }) : [];
  });

  private readonly saldoBanco = computed(() => this.arquivo()?.extrato.saldoCentavos);

  /** Créditos que explicam a diferença com o banco: vão para a fatura anterior. */
  protected readonly creditosAntigos = computed(
    () => new Set(creditosDaFaturaAnterior(this.conciliados(), this.ref(), this.saldoBanco())),
  );

  protected readonly itens = computed<ItemPrevia[]>(() => {
    const ajustes = new Map(this.ajustes());
    for (const indice of this.creditosAntigos()) {
      ajustes.set(indice, { destino: this.refAnterior(), ...ajustes.get(indice) });
    }
    return montarPrevia(this.conciliados(), {
      ajustes,
      regras: this.cadastros.regras(),
      categoriasAnteriores: this.noApp()?.categorias ?? new Map(),
      categorias: new Set(this.cadastros.categorias().map((categoria) => categoria.id)),
    });
  });

  protected readonly grupos = computed<Grupo[]>(() => {
    const itens = this.itens();
    const com = (filtro: (item: ItemPrevia) => boolean) => itens.filter(filtro);
    return [
      {
        titulo: 'Você já digitou?',
        ajuda: 'Têm o mesmo valor de algo que está no app. Toque para conferir.',
        itens: com((i) => i.situacao === 'manual'),
      },
      {
        titulo: 'Mudaram de valor no banco',
        itens: com((i) => i.situacao === 'valor-mudou'),
      },
      {
        titulo: 'Compras novas',
        ajuda: 'Toque para dividir, renomear ou trocar a categoria.',
        itens: com((i) => i.situacao === 'novo' && i.tipo === 'compra'),
      },
      {
        titulo: 'Estornos e créditos',
        itens: com((i) => i.situacao === 'novo' && i.tipo === 'estorno'),
      },
      {
        titulo: 'Parcelas que o app já esperava',
        itens: com((i) => i.situacao === 'prevista'),
      },
      {
        titulo: 'Pagamento da fatura',
        ajuda: `Marca ${formatarRef(this.refAnterior())} como paga. Não entra nos gastos.`,
        itens: com((i) => i.tipo === 'pagamento' && i.situacao === 'novo'),
      },
    ].filter((grupo) => grupo.itens.length > 0);
  });

  protected readonly jaImportados = computed(
    () => this.itens().filter((item) => item.situacao === 'importado').length,
  );
  protected readonly paraImportar = computed(() => this.itens().filter(temTrabalho));
  protected readonly botao = computed(() => {
    const total = this.paraImportar().length;
    return total
      ? `Importar ${contar(total, 'lançamento', 'lançamentos')}`
      : 'Nada novo para importar';
  });

  protected readonly conferencia = computed(() =>
    conferirTotal(
      this.itens().filter((item) => item.incluir),
      this.ref(),
      this.saldoBanco(),
    ),
  );
  protected readonly textoCreditos = computed(() => {
    const anterior = this.refAnterior();
    const levados = this.itens().filter(
      (item) => this.creditosAntigos().has(item.indice) && item.destino === anterior,
    );
    if (levados.length === 0) return '';
    const valor = formatarBRL(-somar(levados.map((item) => item.valorCentavos)));
    const [sujeito, verbo] =
      levados.length === 1 ? ['1 crédito', 'vai'] : [`${levados.length} créditos`, 'vão'];
    return `O banco não conta ${sujeito} (${valor}) no total. Pela data, devem ter abatido ${formatarRef(anterior)}, então ${verbo} para lá.`;
  });

  protected readonly ausentes = computed(() => {
    const fim = this.arquivo()?.extrato.fim;
    const fechada = !!fim && fim <= this.relogio.hoje();
    const ausentes = ausentesNoArquivo(
      this.conciliados(),
      this.noApp()?.existentes ?? [],
      this.ref(),
      fechada,
    );
    return ausentes.map(({ lancamento, compra }) => ({
      id: lancamento.id,
      texto: `${lancamento.descricao ?? compra?.descricao} (${formatarBRL(lancamento.valorCentavos)})`,
    }));
  });

  // ------------------------------------------------------------ ajustes

  protected readonly aberto = signal<{ indice: number; passo: PassoPrevia } | null>(null);
  protected readonly itemAberto = computed(() =>
    this.itens().find((item) => item.indice === this.aberto()?.indice),
  );

  protected podeDividir(item: ItemPrevia): boolean {
    return !item.existente && !item.segueCompra && item.tipo !== 'pagamento';
  }

  protected abrir(item: ItemPrevia, passo: PassoPrevia = 'editar'): void {
    this.aberto.set({ indice: item.indice, passo });
  }

  protected ajustar(indice: number, ajuste: Ajuste): void {
    this.ajustes.update((atuais) =>
      new Map(atuais).set(indice, { ...atuais.get(indice), ...ajuste }),
    );
  }

  // ------------------------------------------------------------ 4. importar

  private importando = false;

  protected async importar(): Promise<void> {
    const arquivo = this.arquivo();
    const cartao = this.cartao();
    if (!arquivo || !cartao || this.importando) return;
    const problema = problemaNaPrevia(this.itens());
    if (problema) {
      this.erro.set(`A divisão de "${problema.descricao}" não fecha com o total.`);
      this.abrir(problema);
      return;
    }
    this.importando = true;
    this.erro.set('');
    const ref = this.ref();
    const total = this.paraImportar().length;
    try {
      const desfazer = await importarOfx({
        cartaoId: cartao.id,
        ref,
        nomeArquivo: arquivo.nome,
        totalBanco: this.conferencia().totalBanco,
        itens: this.itens(),
      });
      this.toasts.confirmar(
        `${contar(total, 'lançamento importado', 'lançamentos importados')}`,
        desfazer,
      );
      this.faturaStore.irPara(ref, cartao.id);
      await this.router.navigate(['/faturas']);
    } catch {
      this.erro.set('Não foi possível importar. Nada foi alterado.');
    } finally {
      this.importando = false;
    }
  }

  protected async desfazerUltima(sheet: Sheet): Promise<void> {
    const ultima = this.ultima();
    try {
      if (ultima) await desfazerImportacao(ultima.id);
      this.toasts.confirmar('Importação desfeita');
    } catch {
      this.erro.set('Não foi possível desfazer. Seus dados continuam como estavam.');
    }
    sheet.fechar();
  }
}

function contar(quantidade: number, um: string, varios: string): string {
  return `${quantidade} ${quantidade === 1 ? um : varios}`;
}
