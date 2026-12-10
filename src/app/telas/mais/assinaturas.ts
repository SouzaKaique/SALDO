import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  editarAssinatura,
  encerrarAssinatura,
  excluirAssinatura,
  reativarAssinatura,
} from '../../dados/assinaturas.repo';
import { Desfazer } from '../../dados/compras.repo';
import { formatarRef } from '../../dominio/datas';
import { formatarBRL, somar } from '../../dominio/dinheiro';
import { calcularDivisao, somarPartes, validarDivisao } from '../../dominio/divisao';
import { Assinatura, DefinicaoDivisao, EU } from '../../dominio/modelos';
import { CadastrosStore } from '../../estado/cadastros.store';
import { FolhasService } from '../../estado/folhas.service';
import { BarraDivisao } from '../../ui/barra-divisao/barra-divisao';
import { CampoValor } from '../../ui/campo-valor/campo-valor';
import { ChipPessoa } from '../../ui/chip-pessoa/chip-pessoa';
import { DivisaoEditor } from '../../ui/divisao-editor/divisao-editor';
import { EstadoVazio } from '../../ui/estado-vazio/estado-vazio';
import { Icone } from '../../ui/icone/icone';
import { Sheet } from '../../ui/sheet/sheet';
import { ToastService } from '../../ui/toast/toast.service';

@Component({
  selector: 'app-assinaturas',
  imports: [
    BarraDivisao,
    CampoValor,
    ChipPessoa,
    DivisaoEditor,
    EstadoVazio,
    Icone,
    RouterLink,
    Sheet,
  ],
  templateUrl: './assinaturas.html',
  styleUrl: './cadastro.scss',
})
export class Assinaturas {
  protected readonly cadastros = inject(CadastrosStore);
  protected readonly folhas = inject(FolhasService);
  private readonly toasts = inject(ToastService);
  private readonly sheet = viewChild(Sheet);

  protected readonly EU = EU;
  protected readonly formatarBRL = formatarBRL;
  protected readonly formatarRef = formatarRef;
  protected readonly dias = Array.from({ length: 31 }, (_, i) => i + 1);

  private readonly linhas = computed(() =>
    this.cadastros.assinaturas().map((assinatura) => {
      const partes = calcularDivisao(assinatura.valorCentavos, assinatura.divisao);
      const segmentos = this.cadastros.segmentos(partes);
      return {
        assinatura,
        partes,
        segmentos,
        dividida: segmentos.some((s) => s.id !== EU),
        categoria: this.cadastros.categoria(assinatura.categoriaId),
      };
    }),
  );
  protected readonly ativas = computed(() => this.linhas().filter((l) => !l.assinatura.fim));
  protected readonly encerradas = computed(() => this.linhas().filter((l) => l.assinatura.fim));
  protected readonly total = computed(() =>
    somar(this.ativas().map((linha) => linha.assinatura.valorCentavos)),
  );
  protected readonly minhaParte = computed(
    () => somarPartes(this.ativas().map((linha) => linha.partes)).get(EU) ?? 0,
  );

  protected readonly edicao = signal<Assinatura | null>(null);
  protected readonly erro = signal('');
  protected readonly valida = computed(() => {
    const a = this.edicao();
    return (
      !!a &&
      !!a.descricao.trim() &&
      a.valorCentavos > 0 &&
      validarDivisao(a.valorCentavos, a.divisao).ok
    );
  });

  protected abrir(assinatura: Assinatura): void {
    this.erro.set('');
    this.edicao.set({ ...assinatura });
  }

  protected mudar(campos: Partial<Assinatura>): void {
    this.edicao.update((assinatura) => assinatura && { ...assinatura, ...campos });
  }

  protected mudarDivisao(divisao: DefinicaoDivisao): void {
    this.mudar({ divisao });
  }

  protected salvar(): Promise<void> {
    const assinatura = this.edicao()!;
    return this.executar('Assinatura salva', () =>
      editarAssinatura({ ...assinatura, descricao: assinatura.descricao.trim() }),
    );
  }

  protected encerrar(): Promise<void> {
    return this.executar('Assinatura encerrada', () => encerrarAssinatura(this.edicao()!.id));
  }

  protected reativar(): Promise<void> {
    return this.executar('Assinatura reativada', () => reativarAssinatura(this.edicao()!.id));
  }

  protected excluir(): Promise<void> {
    return this.executar('Assinatura excluída', () => excluirAssinatura(this.edicao()!.id));
  }

  private async executar(aviso: string, acao: () => Promise<Desfazer | void>): Promise<void> {
    try {
      const desfazer = await acao();
      this.toasts.confirmar(aviso, desfazer ?? undefined);
      this.sheet()?.fechar();
    } catch (erro) {
      this.erro.set(erro instanceof Error ? erro.message : 'Não foi possível salvar.');
    }
  }
}
