import { computed, inject, Injectable } from '@angular/core';
import { db } from '../dados/banco';
import { ItemFatura, itensDaFatura, limiteUsado } from '../dados/compras.repo';
import { consulta } from '../dados/consulta';
import { statusDaFatura } from '../dominio/ciclo-fatura';
import { comprometimento, nivelDoLimite } from '../dominio/comprometimento';
import { diasEntre } from '../dominio/datas';
import { somar } from '../dominio/dinheiro';
import { somarPartes } from '../dominio/divisao';
import { EU } from '../dominio/modelos';
import { rendaDoMes, saldoDoMes } from '../dominio/saldo';
import { CadastrosStore } from './cadastros.store';
import { ConfigStore } from './config.store';
import { PessoasStore } from './pessoas.store';
import { RelogioService } from './relogio.service';

const DIAS_ENTRE_BACKUPS = 15;
const COMPRAS_PARA_PRIMEIRO_LEMBRETE = 5;

/** Números do Início, todos do mês da próxima fatura a vencer. */
@Injectable({ providedIn: 'root' })
export class InicioStore {
  private readonly cadastros = inject(CadastrosStore);
  private readonly pessoas = inject(PessoasStore);
  private readonly relogio = inject(RelogioService);
  private readonly config = inject(ConfigStore);

  readonly ref = this.cadastros.refAtual;

  private readonly lidos = consulta(
    () => ({ ref: this.ref(), cartoes: this.cadastros.cartoes().map((c) => c.id) }),
    async ({ ref, cartoes }) => {
      const usados = await Promise.all(
        cartoes.map(async (id) => [id, await limiteUsado(id, ref)] as const),
      );
      return {
        itens: await itensDaFatura(ref),
        usados: new Map(usados),
        qtdCompras: await db.compras.count(),
      };
    },
  );

  readonly carregado = computed(
    () => this.cadastros.carregado() && this.lidos() !== undefined && this.pessoas.carregado(),
  );
  private readonly itens = computed<ItemFatura[]>(() => this.lidos()?.itens ?? []);

  readonly renda = computed(() => rendaDoMes(this.cadastros.rendas(), this.ref()));
  readonly gastosFixos = computed(() =>
    somar(this.cadastros.gastosFixos().map((gasto) => gasto.valorCentavos)),
  );
  readonly minhaParte = computed(() => somar(this.itens().map((item) => item.minhaParte)));
  readonly saldo = computed(() =>
    saldoDoMes({
      renda: this.renda(),
      minhaParte: this.minhaParte(),
      gastosFixos: this.gastosFixos(),
    }),
  );

  readonly faixas = computed(() => this.config.config().faixasAlerta);
  /** % da renda que já tem dono; `null` se não houver renda no mês. */
  readonly comprometido = computed(() =>
    comprometimento(this.minhaParte() + this.gastosFixos(), this.renda(), this.faixas()),
  );

  /** Parte dos outros nesta fatura que ainda não chegou. */
  readonly faltaReceber = computed(() =>
    somar(
      this.pessoas
        .resumos()
        .flatMap((resumo) => resumo.situacoes)
        .filter((situacao) => situacao.ref === this.ref())
        .map((situacao) => situacao.pendente),
    ),
  );
  readonly saldoSeNinguemPagar = computed(() => this.saldo() - this.faltaReceber());

  /** Um cartão na tela para cada cartão cadastrado. */
  readonly faturas = computed(() =>
    this.cadastros.cartoes().map((cartao) => {
      const itens = this.itens().filter((item) => item.lancamento.cartaoId === cartao.id);
      const partes = somarPartes(itens.map((item) => item.partes));
      const fatura = this.cadastros.faturaDe(cartao, this.ref());
      const hoje = this.relogio.hoje();
      const usado = this.lidos()?.usados.get(cartao.id) ?? 0;
      return {
        cartao,
        fatura,
        status: statusDaFatura(fatura, hoje),
        total: somar(itens.map((item) => item.lancamento.valorCentavos)),
        minhaParte: partes.get(EU) ?? 0,
        segmentos: this.cadastros.segmentos(partes),
        diasParaFechar: diasEntre(hoje, fatura.fechaEm),
        diasParaVencer: diasEntre(hoje, fatura.venceEm),
        usado,
        fracaoUsada: cartao.limiteCentavos ? usado / cartao.limiteCentavos : 0,
      };
    }),
  );

  readonly maioresDevedores = computed(() =>
    this.pessoas
      .resumos()
      .filter((resumo) => resumo.pendente > 0)
      .slice(0, 3),
  );
  readonly totalAReceber = this.pessoas.totalPendente;

  private readonly gastoPorCategoria = computed(() =>
    somarPartes(this.itens().map((item) => new Map([[item.categoriaId, item.minhaParte]]))),
  );

  /** Só a minha parte, por categoria, da maior para a menor. */
  readonly porCategoria = computed(() => {
    return [...this.gastoPorCategoria()]
      .filter(([, valor]) => valor > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([id, valor]) => {
        const { nome, cor, icone } = this.cadastros.categoria(id);
        return { id, valor, nome, cor, icone };
      });
  });

  /** Categorias com limite, da mais perto de estourar para a mais folgada. */
  readonly limites = computed(() =>
    this.cadastros
      .categorias()
      .flatMap(({ id, nome, icone, limiteMensalCentavos: limite }) => {
        if (!limite) return [];
        const gasto = Math.max(this.gastoPorCategoria().get(id) ?? 0, 0);
        const nivel = nivelDoLimite(gasto, limite);
        return [{ id, nome, icone, gasto, limite, nivel, fracao: gasto / limite }];
      })
      .sort((a, b) => b.fracao - a.fracao),
  );

  readonly lembrarBackup = computed(() => {
    const ultimo = this.config.config().ultimoBackup;
    const compras = this.lidos()?.qtdCompras ?? 0;
    if (!ultimo) return compras >= COMPRAS_PARA_PRIMEIRO_LEMBRETE;
    return diasEntre(ultimo, this.relogio.hoje()) > DIAS_ENTRE_BACKUPS;
  });
}
