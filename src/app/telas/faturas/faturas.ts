import { Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { atualizarFatura } from '../../dados/faturas.repo';
import { ItemFatura } from '../../dados/compras.repo';
import { formatarData, formatarRef } from '../../dominio/datas';
import { formatarBRL } from '../../dominio/dinheiro';
import { EU } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { FaturaStore } from '../../estado/fatura.store';
import { FolhasService } from '../../estado/folhas.service';
import { RelogioService } from '../../estado/relogio.service';
import { BarraDivisao } from '../../ui/barra-divisao/barra-divisao';
import { CampoValor } from '../../ui/campo-valor/campo-valor';
import { ChipPessoa } from '../../ui/chip-pessoa/chip-pessoa';
import { DeslizarMes } from '../../ui/deslizar/deslizar-mes';
import { LinhaDeslizavel } from '../../ui/deslizar/linha-deslizavel';
import { EstadoVazio } from '../../ui/estado-vazio/estado-vazio';
import { Icone } from '../../ui/icone/icone';
import { ItemFaturaLinha } from '../../ui/item-fatura/item-fatura';
import { CarregarMais, MAXIMO_ANIMADO, POR_VEZ } from '../../ui/lista-suave/carregar-mais';
import { ListaSuave } from '../../ui/lista-suave/lista-suave';
import { ToastService } from '../../ui/toast/toast.service';
import { ValorAnimado } from '../../ui/valor-animado/valor-animado';

interface Filtro {
  id: string;
  nome: string;
  cor?: string;
  aceita: (item: ItemFatura) => boolean;
}

const temOutros = (item: ItemFatura) => [...item.partes.keys()].some((id) => id !== EU);

const FILTROS_FIXOS: Filtro[] = [
  { id: 'todas', nome: 'Todas', aceita: () => true },
  { id: 'minhas', nome: 'Só minhas', aceita: (item) => !temOutros(item) },
  {
    id: 'divididas',
    nome: 'Divididas',
    aceita: (item) => temOutros(item) && item.partes.size > 1,
  },
  {
    id: 'anuladas',
    nome: 'Anuladas',
    aceita: (item) => item.partes.size === 1 && !item.partes.has(EU),
  },
];

const STATUS = { aberta: 'Aberta', fechada: 'Fechada', paga: 'Paga' };

@Component({
  selector: 'app-faturas',
  imports: [
    BarraDivisao,
    CampoValor,
    CarregarMais,
    ChipPessoa,
    DeslizarMes,
    EstadoVazio,
    Icone,
    ItemFaturaLinha,
    LinhaDeslizavel,
    ListaSuave,
    RouterLink,
    ValorAnimado,
  ],
  templateUrl: './faturas.html',
  styleUrl: './faturas.scss',
})
export class Faturas {
  protected readonly store = inject(FaturaStore);
  protected readonly cadastros = inject(CadastrosStore);
  protected readonly folhas = inject(FolhasService);
  private readonly toasts = inject(ToastService);
  private readonly relogio = inject(RelogioService);

  protected readonly EU = EU;
  protected readonly formatarBRL = formatarBRL;
  protected readonly mes = computed(() => formatarRef(this.store.ref()));
  protected readonly statusTexto = computed(() => STATUS[this.store.status()]);
  protected readonly datas = computed(() => {
    const fatura = this.store.fatura();
    if (!fatura) return '';
    if (fatura.pagaEm) return `paga em ${formatarData(fatura.pagaEm)}`;
    return `fecha ${formatarData(fatura.fechaEm)}, vence ${formatarData(fatura.venceEm)}`;
  });

  /** Filtros fixos + só as pessoas e categorias que aparecem nesta fatura. */
  protected readonly filtros = computed<Filtro[]>(() => {
    const itens = this.store.itens();
    const pessoas = this.store
      .segmentos()
      .filter((s) => s.id !== EU)
      .map((s): Filtro => ({
        id: `p:${s.id}`,
        nome: s.nome,
        cor: s.cor,
        aceita: (item) => item.partes.has(s.id),
      }));
    const categorias = [...new Set(itens.map((item) => item.categoriaId))].map((id): Filtro => ({
      id: `c:${id}`,
      nome: this.cadastros.categoria(id).nome,
      aceita: (item) => item.categoriaId === id,
    }));
    return [...FILTROS_FIXOS, ...pessoas, ...categorias];
  });
  private readonly filtroEscolhido = signal('todas');
  /** Se a pessoa ou categoria não existe no mês novo, volta para "Todas". */
  protected readonly filtro = computed(
    () => this.filtros().find((f) => f.id === this.filtroEscolhido()) ?? FILTROS_FIXOS[0],
  );
  protected readonly visiveis = computed(() => this.store.itens().filter(this.filtro().aceita));

  /** Fatura longa é desenhada aos poucos; trocar de mês ou filtro recomeça. */
  private readonly limite = linkedSignal({
    source: () => [this.store.ref(), this.filtro().id],
    computation: () => POR_VEZ,
  });
  protected readonly mostrados = computed(() => this.visiveis().slice(0, this.limite()));
  protected readonly animarSaida = computed(() => this.store.itens().length <= MAXIMO_ANIMADO);

  protected readonly totalOficial = linkedSignal(
    () => this.store.fatura()?.totalOficialCentavos ?? 0,
  );
  protected readonly diferenca = computed(() => this.totalOficial() - this.store.total());

  /** Estorno de uma compra segue a divisão dela, então não tem divisão própria. */
  protected podeDeslizar(item: ItemFatura): boolean {
    return !(item.lancamento.tipo === 'estorno' && item.compra);
  }

  protected carregarMais(): void {
    this.limite.update((limite) => limite + POR_VEZ);
  }

  protected filtrar(id: string): void {
    this.filtroEscolhido.set(id);
  }

  protected async salvarTotalOficial(valor: number): Promise<void> {
    this.totalOficial.set(valor);
    const cartao = this.store.cartao();
    if (!cartao) return;
    await atualizarFatura(cartao, this.store.ref(), { totalOficialCentavos: valor || undefined });
  }

  protected async alternarPaga(): Promise<void> {
    const cartao = this.store.cartao();
    const fatura = this.store.fatura();
    if (!cartao || !fatura) return;
    const ref = this.store.ref();
    const pagaEm = fatura.pagaEm ? undefined : this.relogio.hoje();
    await atualizarFatura(cartao, ref, { pagaEm });
    this.toasts.confirmar(pagaEm ? 'Fatura marcada como paga' : 'Fatura reaberta', () =>
      atualizarFatura(cartao, ref, { pagaEm: fatura.pagaEm }),
    );
  }
}
