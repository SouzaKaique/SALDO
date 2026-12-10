import { computed, inject, Injectable } from '@angular/core';
import { db } from '../dados/banco';
import { consulta } from '../dados/consulta';
import { CATEGORIAS_INICIAIS, CORES } from '../dados/iniciais';
import { novoId } from '../dados/ids';
import { cicloDaRef, proximaRefAVencer } from '../dominio/ciclo-fatura';
import { mesDe } from '../dominio/datas';
import { Partes } from '../dominio/divisao';
import { Cartao, CATEGORIA_OUTROS, Categoria, EU, Fatura, Pessoa, Ref } from '../dominio/modelos';
import { Segmento } from '../ui/barra-divisao/barra-divisao';
import { RelogioService } from './relogio.service';

const OUTROS = CATEGORIAS_INICIAIS.find((c) => c.id === CATEGORIA_OUTROS)!;
const porDescricao = (a: { descricao: string }, b: { descricao: string }) =>
  a.descricao.localeCompare(b.descricao, 'pt-BR');
const porNome = (a: { nome: string }, b: { nome: string }) => a.nome.localeCompare(b.nome, 'pt-BR');

/** Listas pequenas usadas em todas as telas: cartões, pessoas, categorias, rendas. */
@Injectable({ providedIn: 'root' })
export class CadastrosStore {
  private readonly relogio = inject(RelogioService);

  private readonly dados = consulta(
    () => null,
    async () => {
      const [cartoes, pessoas, categorias, rendas, gastosFixos, faturas, regras, assinaturas] =
        await Promise.all([
          db.cartoes.toArray(),
          db.pessoas.toArray(),
          db.categorias.toArray(),
          db.rendas.toArray(),
          db.gastosFixos.toArray(),
          db.faturas.toArray(),
          db.regras.toArray(),
          db.assinaturas.toArray(),
        ]);
      return {
        cartoes,
        pessoas: pessoas.sort(porNome),
        categorias,
        rendas,
        gastosFixos,
        faturas,
        regras,
        assinaturas,
      };
    },
  );

  readonly carregado = computed(() => this.dados() !== undefined);
  readonly cartoes = computed(() => this.dados()?.cartoes ?? []);
  readonly pessoas = computed(() => this.dados()?.pessoas ?? []);
  readonly categorias = computed(() => [...(this.dados()?.categorias ?? [])].sort(porNome));
  readonly rendas = computed(() => this.dados()?.rendas ?? []);
  readonly gastosFixos = computed(() => this.dados()?.gastosFixos ?? []);
  readonly faturas = computed(() => this.dados()?.faturas ?? []);
  readonly regras = computed(() => this.dados()?.regras ?? []);
  readonly assinaturas = computed(() => [...(this.dados()?.assinaturas ?? [])].sort(porDescricao));

  private readonly pessoaPorId = computed(() => new Map(this.pessoas().map((p) => [p.id, p])));
  private readonly categoriaPorId = computed(
    () => new Map(this.categorias().map((c) => [c.id, c])),
  );

  /** Mês que o app mostra ao abrir: o da próxima fatura a vencer. */
  readonly refAtual = computed<Ref>(() => {
    const hoje = this.relogio.hoje();
    const refs = this.cartoes().map((cartao) =>
      proximaRefAVencer(hoje, cartao, this.faturasDe(cartao.id)),
    );
    return refs.length ? refs.reduce((a, b) => (a < b ? a : b)) : mesDe(hoje);
  });

  faturasDe(cartaoId: string): Fatura[] {
    return this.faturas().filter((fatura) => fatura.cartaoId === cartaoId);
  }

  /** Fatura gravada ou, se ainda não tem lançamentos, a calculada pelos dias do cartão. */
  faturaDe(cartao: Cartao, ref: Ref): Fatura {
    const gravada = this.faturasDe(cartao.id).find((fatura) => fatura.ref === ref);
    return gravada ?? { cartaoId: cartao.id, ...cicloDaRef(ref, cartao) };
  }

  nomeDe(pessoaId: string): string {
    if (pessoaId === EU) return 'Eu';
    const pessoa = this.pessoaPorId().get(pessoaId);
    return pessoa?.apelido || pessoa?.nome || 'Pessoa';
  }

  corDe(pessoaId: string): string {
    if (pessoaId === EU) return 'var(--saldo-accent)';
    return this.pessoaPorId().get(pessoaId)?.cor ?? 'var(--saldo-muted)';
  }

  categoria(id: string): Categoria {
    return this.categoriaPorId().get(id) ?? OUTROS;
  }

  /** Converte uma divisão em segmentos da barra, sempre comigo primeiro. */
  segmentos(partes: Partes): Segmento[] {
    return [...partes]
      .filter(([, valor]) => valor !== 0)
      .map(([id, valor]) => ({ id, valor, nome: this.nomeDe(id), cor: this.corDe(id) }))
      .sort((a, b) => Number(b.id === EU) - Number(a.id === EU) || porNome(a, b));
  }

  /** Primeira cor ainda livre; se todas já têm dono, a menos usada. */
  proximaCor(): string {
    const usos = CORES.map((cor) => this.pessoas().filter((p) => p.cor === cor).length);
    return CORES[usos.indexOf(Math.min(...usos))];
  }

  async adicionarPessoa(nome: string): Promise<Pessoa> {
    const pessoa: Pessoa = { id: novoId(), nome: nome.trim(), cor: this.proximaCor() };
    await db.pessoas.add(pessoa);
    return pessoa;
  }
}
