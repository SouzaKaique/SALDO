import { Component, computed, inject, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ItemFatura, itensDaFatura } from '../../dados/compras.repo';
import { consulta } from '../../dados/consulta';
import { comprometimento, formatarDecimos } from '../../dominio/comprometimento';
import { formatarData, formatarDiaMes, formatarRef, somarMeses } from '../../dominio/datas';
import { formatarBRL, somar } from '../../dominio/dinheiro';
import { Partes, somarPartes } from '../../dominio/divisao';
import { Ref } from '../../dominio/modelos';
import { Comparacao, comparar, compararCategorias } from '../../dominio/relatorio';
import { rendaDoMes, saldoDoMes } from '../../dominio/saldo';
import { CadastrosStore } from '../../estado/cadastros.store';
import { ConfigStore } from '../../estado/config.store';
import { PessoasStore } from '../../estado/pessoas.store';
import { RelogioService } from '../../estado/relogio.service';
import { ChipPessoa } from '../../ui/chip-pessoa/chip-pessoa';
import { Icone } from '../../ui/icone/icone';
import { Medidor } from '../../ui/medidor/medidor';

const MAIORES_COMPRAS = 5;

/** Resumo de um mês, comparado com o anterior. Feito também para imprimir. */
@Component({
  selector: 'app-relatorio',
  imports: [ChipPessoa, Icone, Medidor, RouterLink],
  templateUrl: './relatorio.html',
  styleUrl: './relatorio.scss',
})
export class Relatorio {
  private readonly cadastros = inject(CadastrosStore);
  private readonly pessoas = inject(PessoasStore);
  private readonly config = inject(ConfigStore);
  private readonly relogio = inject(RelogioService);

  protected readonly formatarBRL = formatarBRL;
  protected readonly formatarDiaMes = formatarDiaMes;

  protected readonly ref = linkedSignal<Ref>(() => this.cadastros.refAtual());
  private readonly refAnterior = computed(() => somarMeses(this.ref(), -1));
  protected readonly mes = computed(() => formatarRef(this.ref()));
  protected readonly mesAnterior = computed(() => formatarRef(this.refAnterior()));
  protected readonly feitoEm = computed(() => formatarData(this.relogio.hoje()));

  private readonly lidos = consulta(this.ref, async (ref) => {
    const [atual, anterior] = await Promise.all([
      itensDaFatura(ref),
      itensDaFatura(somarMeses(ref, -1)),
    ]);
    return { atual, anterior };
  });
  protected readonly carregado = computed(
    () => this.cadastros.carregado() && this.pessoas.carregado() && this.lidos() !== undefined,
  );
  private readonly atual = computed(() => this.resumir(this.ref(), this.lidos()?.atual ?? []));
  private readonly anterior = computed(() =>
    this.resumir(this.refAnterior(), this.lidos()?.anterior ?? []),
  );
  /** Sem compras no mês passado, comparar só confundiria. */
  protected readonly temAnterior = computed(() =>
    (this.lidos()?.anterior ?? []).some((item) => item.lancamento.tipo === 'compra'),
  );

  protected readonly saldo = computed(() => comparar(this.atual().saldo, this.anterior().saldo));
  protected readonly linhas = computed(() => [
    { nome: 'Renda', ...comparar(this.atual().renda, this.anterior().renda) },
    {
      nome: 'Minha parte da fatura',
      ...comparar(this.atual().minhaParte, this.anterior().minhaParte),
    },
    { nome: 'Gastos fixos', ...comparar(this.atual().gastosFixos, this.anterior().gastosFixos) },
  ]);
  protected readonly comprometido = computed(() => {
    const { minhaParte, gastosFixos, renda } = this.atual();
    const resultado = comprometimento(
      minhaParte + gastosFixos,
      renda,
      this.config.config().faixasAlerta,
    );
    return resultado && formatarDecimos(resultado.decimos);
  });

  protected readonly categorias = computed(() => {
    const anterior: Partes = this.temAnterior() ? this.anterior().porCategoria : new Map();
    return compararCategorias(this.atual().porCategoria, anterior).map((linha) => {
      const { nome, cor } = this.cadastros.categoria(linha.id);
      return { ...linha, nome, cor };
    });
  });

  protected readonly maiores = computed(() =>
    (this.lidos()?.atual ?? [])
      .filter((item) => item.minhaParte > 0)
      .sort((a, b) => b.minhaParte - a.minhaParte)
      .slice(0, MAIORES_COMPRAS)
      .map((item) => ({
        id: item.lancamento.id,
        data: item.data,
        descricao: item.descricao,
        parcela:
          item.compra && item.compra.parcelas > 1
            ? `${item.lancamento.numeroParcela}/${item.compra.parcelas}`
            : '',
        valor: item.minhaParte,
      })),
  );

  /** Parte de cada pessoa nesta fatura, somando os cartões. */
  protected readonly terceiros = computed(() =>
    this.pessoas
      .resumos()
      .map(({ pessoa, situacoes }) => {
        const doMes = situacoes.filter((situacao) => situacao.ref === this.ref());
        return {
          id: pessoa.id,
          nome: this.cadastros.nomeDe(pessoa.id),
          cor: pessoa.cor,
          devido: somar(doMes.map((s) => s.devido)),
          pago: somar(doMes.map((s) => s.pago)),
          pendente: somar(doMes.map((s) => s.pendente)),
        };
      })
      .filter((linha) => linha.devido !== 0)
      .sort((a, b) => b.devido - a.devido),
  );

  private resumir(ref: Ref, itens: readonly ItemFatura[]) {
    const renda = rendaDoMes(this.cadastros.rendas(), ref);
    const gastosFixos = somar(this.cadastros.gastosFixos().map((gasto) => gasto.valorCentavos));
    const minhaParte = somar(itens.map((item) => item.minhaParte));
    return {
      renda,
      gastosFixos,
      minhaParte,
      saldo: saldoDoMes({ renda, minhaParte, gastosFixos }),
      porCategoria: somarPartes(itens.map((i) => new Map([[i.categoriaId, i.minhaParte]]))),
    };
  }

  /** "+R$ 50,00 (+12,5%)" */
  protected diferenca({ diferenca, variacao }: Comparacao): string {
    if (diferenca === 0) return 'igual';
    const sinal = diferenca > 0 ? '+' : '';
    const porcento = variacao === null ? '' : ` (${sinal}${formatarDecimos(variacao)})`;
    return `${sinal}${formatarBRL(diferenca)}${porcento}`;
  }

  protected mudarMes(passo: number): void {
    this.ref.update((ref) => somarMeses(ref, passo));
  }

  protected imprimir(): void {
    window.print();
  }
}
