import { Component, computed, inject, input, model, signal } from '@angular/core';
import { formatarBRL, formatarDecimal } from '../../dominio/dinheiro';
import { calcularDivisao, CEM_PORCENTO, validarDivisao } from '../../dominio/divisao';
import { DefinicaoDivisao, EU, ModoDivisao, Participante } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { BarraDivisao, Segmento } from '../barra-divisao/barra-divisao';
import { CampoPorcentagem } from '../campo-valor/campo-porcentagem';
import { CampoValor } from '../campo-valor/campo-valor';
import { ChipPessoa } from '../chip-pessoa/chip-pessoa';
import { Icone } from '../icone/icone';

const MODOS: { modo: ModoDivisao; nome: string }[] = [
  { modo: 'minha', nome: 'Só minha' },
  { modo: 'anulada', nome: 'De outra pessoa' },
  { modo: 'igual', nome: 'Partes iguais' },
  { modo: 'porcentagem', nome: 'Porcentagem' },
  { modo: 'valor', nome: 'Valor' },
];

@Component({
  selector: 'app-divisao-editor',
  imports: [BarraDivisao, CampoPorcentagem, CampoValor, ChipPessoa, Icone],
  templateUrl: './divisao-editor.html',
  styleUrl: './divisao-editor.scss',
})
export class DivisaoEditor {
  private readonly cadastros = inject(CadastrosStore);

  /** Valor a dividir, em centavos e positivo. */
  readonly total = input.required<number>();
  readonly definicao = model.required<DefinicaoDivisao>();
  /** Numa regra não existe total: some o modo "Valor" e os centavos de cada um. */
  readonly paraRegra = input(false);

  protected readonly EU = EU;
  protected readonly modos = computed(() =>
    this.paraRegra() ? MODOS.filter(({ modo }) => modo !== 'valor') : MODOS,
  );
  protected readonly novaPessoa = signal<string | null>(null);
  protected readonly modo = computed(() => this.definicao().modo);
  protected readonly comCampos = computed(
    () => this.modo() === 'porcentagem' || this.modo() === 'valor',
  );

  /** Eu apareço em todas as divisões, menos em "De outra pessoa". */
  protected readonly opcoes = computed(() => {
    const ids = this.cadastros.pessoas().map((pessoa) => pessoa.id);
    return (this.modo() === 'anulada' ? ids : [EU, ...ids]).map((id) => ({
      id,
      nome: this.cadastros.nomeDe(id),
      cor: this.cadastros.corDe(id),
      escolhida: this.definicao().participantes.some((p) => p.pessoaId === id),
    }));
  });

  protected readonly linhas = computed(() =>
    this.definicao().participantes.map((p) => ({
      id: p.pessoaId,
      nome: this.cadastros.nomeDe(p.pessoaId),
      cor: this.cadastros.corDe(p.pessoaId),
      valor: p.valor ?? 0,
    })),
  );

  protected readonly validacao = computed(() => validarDivisao(this.total(), this.definicao()));

  /** Enquanto a porcentagem não fecha 100%, a barra usa as porcentagens digitadas. */
  protected readonly segmentos = computed<Segmento[]>(() => {
    const { modo, participantes } = this.definicao();
    if (modo === 'porcentagem' && !this.validacao().ok) {
      const digitadas = participantes.map((p) => [p.pessoaId, p.valor ?? 0] as const);
      return this.cadastros.segmentos(new Map(digitadas));
    }
    return this.cadastros.segmentos(calcularDivisao(this.total() || 100, this.definicao()));
  });
  protected readonly baseDaBarra = computed(() =>
    this.modo() === 'porcentagem' && !this.validacao().ok ? CEM_PORCENTO : this.total(),
  );

  protected readonly mensagem = computed(() => {
    const { ok, problema, diferenca } = this.validacao();
    if (ok) {
      if (!this.total() || this.modo() === 'minha' || this.paraRegra()) return '';
      return this.segmentos()
        .map((s) => `${s.nome} ${formatarBRL(s.valor)}`)
        .join(' · ');
    }
    if (problema === 'sem-pessoa') return 'Escolha quem participa.';
    const tamanho = Math.abs(diferenca);
    const texto =
      this.modo() === 'porcentagem' ? `${formatarDecimal(tamanho)}%` : formatarBRL(tamanho);
    return problema === 'falta' ? `Faltam ${texto}` : `Passou ${texto}`;
  });

  protected mudarModo(modo: ModoDivisao): void {
    const { modo: anterior, participantes: atuais } = this.definicao();
    if (modo === anterior) return;
    if (modo === 'minha') return this.definicao.set({ modo, participantes: [] });

    const outros = atuais.filter((p) => p.pessoaId !== EU).map((p) => p.pessoaId);
    const ids =
      modo === 'anulada'
        ? outros.slice(0, 1)
        : anterior === 'minha' || anterior === 'anulada'
          ? [EU, ...outros]
          : atuais.map((p) => p.pessoaId);
    this.definicao.set({ modo, participantes: this.preencher(modo, ids) });
  }

  /** Ao trocar para % ou valor, já começa com as partes iguais preenchidas. */
  private preencher(modo: ModoDivisao, ids: string[]): Participante[] {
    const participantes = ids.map((pessoaId) => ({ pessoaId }));
    if (modo !== 'porcentagem' && modo !== 'valor') return participantes;
    const base = modo === 'porcentagem' ? CEM_PORCENTO : this.total();
    const iguais = calcularDivisao(base, { modo: 'igual', participantes });
    return ids.map((pessoaId) => ({ pessoaId, valor: iguais.get(pessoaId) ?? 0 }));
  }

  protected alternar(id: string): void {
    const { modo, participantes } = this.definicao();
    if (modo === 'anulada') {
      return this.definicao.set({ modo, participantes: [{ pessoaId: id }] });
    }
    const ids = participantes.map((p) => p.pessoaId);
    const novos = ids.includes(id) ? ids.filter((outro) => outro !== id) : [...ids, id];
    this.definicao.set({ modo, participantes: this.preencher(modo, novos) });
  }

  protected mudarValor(id: string, valor: number): void {
    const { modo, participantes } = this.definicao();
    this.definicao.set({
      modo,
      participantes: participantes.map((p) => (p.pessoaId === id ? { ...p, valor } : p)),
    });
  }

  protected async criarPessoa(): Promise<void> {
    const nome = this.novaPessoa()?.trim();
    this.novaPessoa.set(null);
    if (!nome) return;
    const pessoa = await this.cadastros.adicionarPessoa(nome);
    if (this.modo() === 'minha') this.mudarModo('igual');
    this.alternar(pessoa.id);
  }
}
