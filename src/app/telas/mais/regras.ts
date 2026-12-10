import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { db } from '../../dados/banco';
import { novoId } from '../../dados/ids';
import { CEM_PORCENTO, SO_MINHA, validarDivisao } from '../../dominio/divisao';
import { DefinicaoDivisao, Regra } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { DivisaoEditor } from '../../ui/divisao-editor/divisao-editor';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

@Component({
  selector: 'app-regras',
  imports: [DivisaoEditor, Icone, RouterLink, Sheet],
  templateUrl: './regras.html',
  styleUrl: './cadastro.scss',
})
export class Regras {
  protected readonly cadastros = inject(CadastrosStore);
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild(Sheet);

  /** Qualquer total serve: numa regra só importa a proporção. */
  protected readonly TOTAL_EXEMPLO = CEM_PORCENTO;

  protected readonly regras = computed(() =>
    [...this.cadastros.regras()]
      .sort((a, b) => a.textoContem.localeCompare(b.textoContem, 'pt-BR'))
      .map((regra) => ({ regra, resumo: this.resumir(regra) })),
  );

  protected readonly edicao = signal<Regra | null>(null);
  protected readonly divisao = signal<DefinicaoDivisao>(SO_MINHA);
  protected readonly existe = computed(() =>
    this.cadastros.regras().some((regra) => regra.id === this.edicao()?.id),
  );
  protected readonly problema = computed(() => {
    const regra = this.edicao();
    if (!regra) return '';
    const divisao = this.divisao();
    if (!validarDivisao(this.TOTAL_EXEMPLO, divisao).ok) return 'Complete a divisão.';
    const fazAlgo = regra.categoriaId || regra.novaDescricao?.trim() || divisao.modo !== 'minha';
    return fazAlgo ? '' : 'Escolha o que a regra deve fazer.';
  });

  private resumir({ categoriaId, divisaoPadrao, novaDescricao }: Regra): string {
    const textos: string[] = [];
    if (novaDescricao) textos.push(`vira "${novaDescricao}"`);
    if (categoriaId) textos.push(this.cadastros.categoria(categoriaId).nome);
    if (divisaoPadrao) {
      const nomes = divisaoPadrao.participantes.map((p) => this.cadastros.nomeDe(p.pessoaId));
      textos.push(`${divisaoPadrao.modo === 'anulada' ? 'de' : 'dividida:'} ${nomes.join(', ')}`);
    }
    return textos.join(' · ');
  }

  protected abrir(regra: Regra = { id: novoId(), textoContem: '' }): void {
    this.edicao.set({ ...regra });
    this.divisao.set(regra.divisaoPadrao ?? SO_MINHA);
  }

  protected mudar(campos: Partial<Regra>): void {
    this.edicao.update((regra) => regra && { ...regra, ...campos });
  }

  protected async salvar(): Promise<void> {
    const { id, textoContem, categoriaId, novaDescricao } = this.edicao()!;
    const divisao = this.divisao();
    await db.regras.put({
      id,
      textoContem: textoContem.trim(),
      ...(categoriaId ? { categoriaId } : {}),
      ...(novaDescricao?.trim() ? { novaDescricao: novaDescricao.trim() } : {}),
      ...(divisao.modo === 'minha' ? {} : { divisaoPadrao: divisao }),
    });
    this.toasts.confirmar('Regra salva');
    this.sheet()?.fechar();
  }

  protected async excluir(): Promise<void> {
    const regra = await db.regras.get(this.edicao()!.id);
    if (!regra) return;
    await db.regras.delete(regra.id);
    this.toasts.confirmar('Regra excluída', async () => {
      await db.regras.put(regra);
    });
    this.sheet()?.fechar();
  }
}
